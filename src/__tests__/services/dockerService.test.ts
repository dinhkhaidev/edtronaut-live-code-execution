import { DockerService } from "../../services/dockerService";

// Mock dockerode
jest.mock("dockerode");

describe("DockerService", () => {
  let dockerService: DockerService;

  beforeEach(() => {
    dockerService = new DockerService();
    jest.clearAllMocks();
  });

  describe("Unsupported Language Error", () => {
    it("should throw ExecutionError for unsupported language", async () => {
      await expect(
        dockerService.execute('print("test")', "ruby"),
      ).rejects.toThrow("Unsupported language");

      await expect(
        dockerService.execute('print("test")', "ruby"),
      ).rejects.toThrow("Unsupported language: ruby");
    });

    it("should throw ExecutionError for empty language", async () => {
      await expect(dockerService.execute('print("test")', "")).rejects.toThrow(
        "Unsupported language",
      );
    });

    it("should throw ExecutionError for null language", async () => {
      await expect(
        dockerService.execute('print("test")', null as any),
      ).rejects.toThrow("Unsupported language");
    });
  });

  describe("Container Creation Errors", () => {
    it.skip("should handle Docker daemon unavailable", async () => {
      const Docker = require("dockerode");
      const mockDocker = new Docker();
      mockDocker.createContainer = jest
        .fn()
        .mockRejectedValue(
          new Error("connect ECONNREFUSED /var/run/docker.sock"),
        );

      await expect(
        dockerService.execute('print("test")', "python"),
      ).rejects.toThrow();
    });

    it.skip("should handle image pull failure", async () => {
      const Docker = require("dockerode");
      const mockDocker = new Docker();
      mockDocker.pull = jest
        .fn()
        .mockRejectedValue(new Error("image not found"));

      await expect(
        dockerService.execute('print("test")', "python"),
      ).rejects.toThrow();
    });

    it.skip("should handle container creation with invalid config", async () => {
      const Docker = require("dockerode");
      const mockDocker = new Docker();
      mockDocker.createContainer = jest
        .fn()
        .mockRejectedValue(new Error("invalid container config"));

      await expect(
        dockerService.execute('print("test")', "python"),
      ).rejects.toThrow();
    });
  });

  describe("Execution Timeout", () => {
    it.skip("should timeout long-running execution", async () => {
      const Docker = require("dockerode");
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockImplementation(
          () => new Promise((resolve) => setTimeout(resolve, 15000)), // 15s > 10s timeout
        ),
        logs: jest.fn().mockResolvedValue(Buffer.from("")),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute(
        "import time; time.sleep(20)",
        "python",
      );

      expect(result.stdout).toBe("");
      expect(result.stderr).toContain("Execution timed out");
    }, 15000);
  });

  describe("Container Runtime Errors", () => {
    it.skip("should handle container start failure", async () => {
      const Docker = require("dockerode");
      const mockContainer = {
        id: "test-container-id",
        start: jest
          .fn()
          .mockRejectedValue(new Error("failed to start container")),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);

      await expect(
        dockerService.execute('print("test")', "python"),
      ).rejects.toThrow();
    });

    it.skip("should handle container crash", async () => {
      const Docker = require("dockerode");
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 137 }), // SIGKILL
        logs: jest.fn().mockResolvedValue(Buffer.from("")),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute('print("test")', "python");

      expect(result.exitCode).toBe(137);
    });

    it.skip("should handle OOM (Out of Memory) kill", async () => {
      const Docker = require("dockerode");
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 137, OOMKilled: true }),
        logs: jest.fn().mockResolvedValue(Buffer.from("")),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute("x = [0] * 10**9", "python"); // Memory bomb

      expect(result.exitCode).toBe(137);
    });
  });

  describe("Code Execution Errors", () => {
    it.skip("should capture Python syntax error", async () => {
      const Docker = require("dockerode");
      const stderrOutput = "SyntaxError: invalid syntax";
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 1 }),
        logs: jest.fn().mockResolvedValue(Buffer.from(stderrOutput)),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute('print("test"', "python"); // Missing closing paren

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("SyntaxError");
    });

    it.skip("should capture Python runtime error", async () => {
      const Docker = require("dockerode");
      const stderrOutput = "ZeroDivisionError: division by zero";
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 1 }),
        logs: jest.fn().mockResolvedValue(Buffer.from(stderrOutput)),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute("x = 1 / 0", "python");

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("ZeroDivisionError");
    });

    it.skip("should capture JavaScript ReferenceError", async () => {
      const Docker = require("dockerode");
      const stderrOutput = "ReferenceError: x is not defined";
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 1 }),
        logs: jest.fn().mockResolvedValue(Buffer.from(stderrOutput)),
        stop: jest.fn().mockResolvedValue(undefined),
        remove: jest.fn().mockResolvedValue(undefined),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      const result = await dockerService.execute(
        "console.log(x)",
        "javascript",
      );

      expect(result.exitCode).toBe(1);
      expect(result.stderr).toContain("ReferenceError");
    });
  });

  describe("Cleanup Errors", () => {
    it.skip("should handle cleanup failure gracefully", async () => {
      const Docker = require("dockerode");
      const mockContainer = {
        id: "test-container-id",
        start: jest.fn().mockResolvedValue(undefined),
        wait: jest.fn().mockResolvedValue({ StatusCode: 0 }),
        logs: jest.fn().mockResolvedValue(Buffer.from("Success")),
        stop: jest
          .fn()
          .mockRejectedValue(new Error("container already stopped")),
        remove: jest.fn().mockRejectedValue(new Error("container not found")),
      };

      const mockDocker = new Docker();
      mockDocker.createContainer = jest.fn().mockResolvedValue(mockContainer);
      mockDocker.getImage = jest.fn().mockReturnValue({
        inspect: jest.fn().mockResolvedValue({ Id: "image-id" }),
      });

      // Should not throw despite cleanup errors
      const result = await dockerService.execute('print("test")', "python");

      expect(result.stdout).toBe("Success");
      expect(result.exitCode).toBe(0);
    });
  });
});
