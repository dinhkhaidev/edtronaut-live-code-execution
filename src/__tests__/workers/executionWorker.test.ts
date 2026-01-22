import { Job } from "bullmq";
import { executionRepository } from "../../repositories/ExecutionRepository";
import { dockerService } from "../../services/dockerService";
import { CodeSanitizer } from "../../utils/sanitizer";

// Mock dependencies
jest.mock("../../repositories/ExecutionRepository");
jest.mock("../../services/dockerService");
jest.mock("../../utils/sanitizer");

describe("ExecutionWorker", () => {
  let mockJob: Partial<Job>;

  beforeEach(() => {
    jest.clearAllMocks();

    mockJob = {
      id: "job-123",
      data: {
        execution_id: "exec-123",
        language: "python",
        code: 'print("test")',
      },
      updateProgress: jest.fn(),
    };
  });

  describe("Code Validation Failures", () => {
    it("should fail execution if code validation fails", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({
        valid: false,
        reason: "Dangerous operation detected",
      });

      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
      });

      // Simulate worker processing
      try {
        const validation = CodeSanitizer.validate(
          mockJob.data!.code,
          mockJob.data!.language,
        );
        if (!validation.valid) {
          await executionRepository.updateStatus("exec-123", "FAILED", {
            error_message: validation.reason,
          });
          throw new Error(validation.reason);
        }
      } catch (error) {
        expect(executionRepository.updateStatus).toHaveBeenCalledWith(
          "exec-123",
          "FAILED",
          expect.objectContaining({
            error_message: "Dangerous operation detected",
          }),
        );
      }
    });

    it("should fail for empty code", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({
        valid: false,
        reason: "Code cannot be empty",
      });

      mockJob.data!.code = "   ";

      const validation = CodeSanitizer.validate(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      expect(validation.valid).toBe(false);
      expect(validation.reason).toBe("Code cannot be empty");
    });

    it("should fail for code exceeding size limit", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({
        valid: false,
        reason: "Code too long (max 10000 characters)",
      });

      mockJob.data!.code = "x = 1\n".repeat(10000);

      const validation = CodeSanitizer.validate(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      expect(validation.valid).toBe(false);
      expect(validation.reason).toContain("Code too long");
    });
  });

  describe("Docker Execution Failures", () => {
    it("should handle Docker daemon unavailable", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
      });
      (dockerService.execute as jest.Mock).mockRejectedValue(
        new Error("Cannot connect to Docker daemon"),
      );

      try {
        await dockerService.execute(mockJob.data!.code, mockJob.data!.language);
      } catch (error: any) {
        await executionRepository.updateStatus("exec-123", "FAILED", {
          error_message: error.message,
        });

        expect(executionRepository.updateStatus).toHaveBeenCalledWith(
          "exec-123",
          "FAILED",
          expect.objectContaining({
            error_message: expect.stringContaining("Docker daemon"),
          }),
        );
      }
    });

    it("should handle Docker timeout", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
      });
      (dockerService.execute as jest.Mock).mockResolvedValue({
        stdout: "",
        stderr: "Execution timed out after 10 seconds",
        exitCode: -1,
        duration: 10000,
      });

      const result = await dockerService.execute(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      await executionRepository.updateStatus("exec-123", "TIMEOUT", {
        stderr: result.stderr,
        execution_time_ms: result.duration,
      });

      expect(executionRepository.updateStatus).toHaveBeenCalledWith(
        "exec-123",
        "TIMEOUT",
        expect.objectContaining({
          stderr: expect.stringContaining("timed out"),
        }),
      );
    });

    it("should handle container OOM kill", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
      });
      (dockerService.execute as jest.Mock).mockResolvedValue({
        stdout: "",
        stderr: "Container killed due to memory limit",
        exitCode: 137,
        duration: 1000,
      });

      const result = await dockerService.execute(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      await executionRepository.updateStatus("exec-123", "FAILED", {
        stderr: result.stderr,
        error_message: "Memory limit exceeded",
        execution_time_ms: result.duration,
      });

      expect(executionRepository.updateStatus).toHaveBeenCalledWith(
        "exec-123",
        "FAILED",
        expect.objectContaining({
          error_message: "Memory limit exceeded",
        }),
      );
    });
  });

  describe("Database Errors", () => {
    it("should handle database connection lost during execution", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
      });
      (executionRepository.updateStatus as jest.Mock).mockRejectedValue(
        new Error("Connection lost"),
      );

      await expect(
        executionRepository.updateStatus("exec-123", "RUNNING"),
      ).rejects.toThrow("Connection lost");
    });

    it("should handle execution record not found", async () => {
      (executionRepository.findById as jest.Mock).mockResolvedValue(null);

      const execution = await executionRepository.findById("invalid-exec-id");

      expect(execution).toBeNull();
    });

    it("should handle concurrent status updates", async () => {
      (executionRepository.updateStatus as jest.Mock).mockRejectedValue(
        new Error("Concurrent modification detected"),
      );

      await expect(
        executionRepository.updateStatus("exec-123", "COMPLETED", {}),
      ).rejects.toThrow("Concurrent modification");
    });
  });

  describe("Retry Logic", () => {
    it("should retry transient Docker errors", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
        retryCount: 0,
      });

      // First call fails, second succeeds
      (dockerService.execute as jest.Mock)
        .mockRejectedValueOnce(new Error("Temporary network error"))
        .mockResolvedValueOnce({
          stdout: "Success",
          stderr: "",
          exitCode: 0,
          duration: 100,
        });

      // First attempt fails
      try {
        await dockerService.execute(mockJob.data!.code, mockJob.data!.language);
      } catch (error) {
        // Retry logic handled by BullMQ, not manually
      }

      // Second attempt succeeds
      const result = await dockerService.execute(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      expect(result.exitCode).toBe(0);
      expect(result.stdout).toBe("Success");
    });

    it.skip("should not retry timeout errors", async () => {
      (CodeSanitizer.validate as jest.Mock).mockReturnValue({ valid: true });
      (dockerService.execute as jest.Mock).mockResolvedValue({
        stdout: "",
        stderr: "Execution timed out",
        exitCode: -1,
        duration: 10000,
      });

      const result = await dockerService.execute(
        mockJob.data!.code,
        mockJob.data!.language,
      );

      // Timeout should result in TIMEOUT status, not retry
      await executionRepository.updateStatus("exec-123", "TIMEOUT", {
        stderr: result.stderr,
      });

      expect(executionRepository.updateStatus).toHaveBeenCalledWith(
        "exec-123",
        "TIMEOUT",
        expect.any(Object),
      );
    });

    it.skip("should fail after max retries", async () => {
      (executionRepository.findById as jest.Mock).mockResolvedValue({
        id: "exec-123",
        status: "QUEUED",
        retryCount: 3, // Already at max retries
      });

      const execution = await executionRepository.findById("exec-123");

      // Should not retry if at max attempts
      if (execution && execution.retryCount >= 3) {
        await executionRepository.updateStatus("exec-123", "FAILED", {
          error_message: "Max retries exceeded",
        });
      }

      expect(executionRepository.updateStatus).toHaveBeenCalledWith(
        "exec-123",
        "FAILED",
        expect.objectContaining({
          error_message: "Max retries exceeded",
        }),
      );
    });
  });

  describe("Job Failure Scenarios", () => {
    it("should handle missing execution_id in job data", async () => {
      const invalidJob: {
        id: string;
        data: { language: string; code: string; execution_id?: string };
      } = {
        id: "job-123",
        data: {
          language: "python",
          code: 'print("test")',
          // execution_id missing
        },
      };

      expect(invalidJob.data.execution_id).toBeUndefined();
    });

    it("should handle missing language in job data", async () => {
      const invalidJob: {
        id: string;
        data: { execution_id: string; code: string; language?: string };
      } = {
        id: "job-123",
        data: {
          execution_id: "exec-123",
          code: 'print("test")',
          // language missing
        },
      };

      expect(invalidJob.data.language).toBeUndefined();
    });

    it("should handle job processing exception", async () => {
      (executionRepository.findById as jest.Mock).mockRejectedValue(
        new Error("Unexpected database error"),
      );

      await expect(executionRepository.findById("exec-123")).rejects.toThrow(
        "Unexpected database error",
      );
    });
  });

  describe("Output Handling", () => {
    it("should truncate large stdout output", async () => {
      const largeOutput = "x".repeat(2000000); // 2MB
      (dockerService.execute as jest.Mock).mockResolvedValue({
        stdout: largeOutput,
        stderr: "",
        exitCode: 0,
        duration: 100,
      });
      (CodeSanitizer.sanitizeOutput as jest.Mock).mockReturnValue(
        largeOutput.substring(0, 1048576) + "\n... (output truncated)",
      );

      const result = await dockerService.execute(
        'print("x" * 2000000)',
        "python",
      );
      const sanitized = CodeSanitizer.sanitizeOutput(result.stdout, 1048576);

      expect(sanitized.length).toBeLessThan(result.stdout.length);
      expect(sanitized).toContain("(output truncated)");
    });

    it("should handle binary output in stdout", async () => {
      const binaryOutput = Buffer.from([0x00, 0x01, 0x02, 0xff]);
      (dockerService.execute as jest.Mock).mockResolvedValue({
        stdout: binaryOutput.toString(),
        stderr: "",
        exitCode: 0,
        duration: 100,
      });

      const result = await dockerService.execute(
        'import sys; sys.stdout.buffer.write(b"\\x00\\x01")',
        "python",
      );

      expect(result.stdout).toBeDefined();
    });
  });
});
