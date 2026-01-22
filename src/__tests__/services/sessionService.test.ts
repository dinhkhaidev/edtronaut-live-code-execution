import { sessionService } from "../../services/sessionService";
import { sessionRepository } from "../../repositories/SessionRepository";
import { redisConnection } from "../../config/redis";

// Mock dependencies
jest.mock("../../repositories/SessionRepository");
jest.mock("../../config/redis");

describe("SessionService", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe("createSession", () => {
    it("should throw ValidationError for invalid language", async () => {
      await expect(
        sessionService.createSession({
          language: "ruby",
          template_code: 'puts "hello"',
        }),
      ).rejects.toThrow("Unsupported language");

      await expect(
        sessionService.createSession({
          language: "ruby",
          template_code: 'puts "hello"',
        }),
      ).rejects.toThrow("Unsupported language");
    });

    it("should throw ValidationError for empty language", async () => {
      await expect(
        sessionService.createSession({
          language: "",
          template_code: "",
        }),
      ).rejects.toThrow("Unsupported language");
    });

    it("should handle database connection error", async () => {
      (sessionRepository.create as jest.Mock).mockRejectedValue(
        new Error("Connection refused"),
      );

      await expect(
        sessionService.createSession({
          language: "python",
          template_code: 'print("test")',
        }),
      ).rejects.toThrow("Connection refused");
    });

    it("should handle Redis cache failure gracefully", async () => {
      (sessionRepository.create as jest.Mock).mockResolvedValue({
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      });
      (redisConnection.set as jest.Mock).mockRejectedValue(
        new Error("Redis connection lost"),
      );

      // Should still succeed even if caching fails
      const result = await sessionService.createSession({
        language: "python",
        template_code: 'print("test")',
      });

      expect(result.session_id).toBe("session-123");
      expect(result.status).toBe("ACTIVE");
    });
  });

  describe("autosaveCode", () => {
    it("should throw NotFoundError for non-existent session", async () => {
      (sessionRepository.findById as jest.Mock).mockResolvedValue(null);

      await expect(
        sessionService.autosaveCode("non-existent-id", 'print("test")'),
      ).rejects.toThrow("Session");
    });

    it("should cache code in Redis", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.set as jest.Mock).mockResolvedValue("OK");

      const result = await sessionService.autosaveCode(
        "session-123",
        'print("test")',
      );

      expect(redisConnection.set).toHaveBeenCalledWith(
        "session:session-123:code",
        'print("test")',
        "EX",
        300,
      );
      expect(result.session_id).toBe("session-123");
    });

    it("should handle empty source code", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.set as jest.Mock).mockResolvedValue("OK");

      // Empty string is allowed for autosave (user deleting code)
      const result = await sessionService.autosaveCode("session-123", "");
      expect(result.session_id).toBe("session-123");
    });

    it("should handle closed session gracefully", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        status: "CLOSED",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.set as jest.Mock).mockResolvedValue("OK");

      // Autosave doesn't check status (allows saving before explicit close)
      const result = await sessionService.autosaveCode(
        "session-123",
        'print("test")',
      );
      expect(result.session_id).toBe("session-123");
    });

    it("should handle Redis failure gracefully", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.set as jest.Mock).mockRejectedValue(
        new Error("Redis connection lost"),
      );

      // Should throw since Redis is critical for autosave
      await expect(
        sessionService.autosaveCode("session-123", 'print("test")'),
      ).rejects.toThrow("Redis connection lost");
    });
  });

  describe("getSession", () => {
    it("should throw NotFoundError for non-existent session", async () => {
      (sessionRepository.findById as jest.Mock).mockResolvedValue(null);

      await expect(sessionService.getSession("invalid-id")).rejects.toThrow(
        "Session not found",
      );

      await expect(sessionService.getSession("invalid-id")).rejects.toThrow(
        "Session",
      );
    });

    it("should return session from repository", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        sourceCode: 'print("test")',
        status: "ACTIVE",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.get as jest.Mock).mockResolvedValue(null);

      const result = await sessionService.getSession("session-123");

      expect(result).toEqual(mockSession);
      expect(sessionRepository.findById).toHaveBeenCalledWith("session-123");
    });

    it("should get cached code from Redis if available", async () => {
      const mockSession = {
        id: "session-123",
        language: "python",
        sourceCode: "old code",
        status: "ACTIVE",
      };

      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);
      (redisConnection.get as jest.Mock).mockResolvedValue("cached code");

      const result = await sessionService.getSession("session-123");

      expect(result.sourceCode).toBe("cached code");
      expect(redisConnection.get).toHaveBeenCalledWith(
        "session:session-123:code",
      );
    });

    it("should fallback to database if Redis fails", async () => {
      const mockSession = {
        id: "session-123",
        sourceCode: "db code",
      };

      (redisConnection.get as jest.Mock).mockRejectedValue(
        new Error("Redis timeout"),
      );
      (sessionRepository.findById as jest.Mock).mockResolvedValue(mockSession);

      const result = await sessionService.getSession("session-123");

      expect(result.sourceCode).toBe("db code");
    });
  });

  describe("deleteSession", () => {
    it("should throw NotFoundError for non-existent session", async () => {
      (sessionRepository.delete as jest.Mock).mockResolvedValue(false);

      await expect(sessionService.deleteSession("invalid-id")).rejects.toThrow(
        "Session not found",
      );

      await expect(sessionService.deleteSession("invalid-id")).rejects.toThrow(
        "Session",
      );
    });

    it("should delete session and cleanup cache", async () => {
      (sessionRepository.delete as jest.Mock).mockResolvedValue(true);
      (redisConnection.del as jest.Mock).mockResolvedValue(1);

      const result = await sessionService.deleteSession("session-123");

      expect(result.success).toBe(true);
      expect(sessionRepository.delete).toHaveBeenCalledWith("session-123");
      expect(redisConnection.del).toHaveBeenCalledWith(
        "session:session-123:code",
      );
    });

    it("should handle delete errors", async () => {
      (sessionRepository.delete as jest.Mock).mockRejectedValue(
        new Error("Database error"),
      );

      await expect(sessionService.deleteSession("session-123")).rejects.toThrow(
        "Database error",
      );
    });
  });

  describe("Redis Cache Errors", () => {
    it("should handle Redis connection timeout", async () => {
      (redisConnection.set as jest.Mock).mockImplementation(
        () =>
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Connection timeout")), 5000),
          ),
      );

      (sessionRepository.create as jest.Mock).mockResolvedValue({
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      });

      // Should not throw, cache failure is non-critical
      await expect(
        sessionService.createSession({ language: "python", template_code: "" }),
      ).resolves.toBeDefined();
    });

    it("should handle Redis out of memory error", async () => {
      (redisConnection.set as jest.Mock).mockRejectedValue(
        new Error("OOM command not allowed when used memory > maxmemory"),
      );

      (sessionRepository.create as jest.Mock).mockResolvedValue({
        id: "session-123",
        language: "python",
        status: "ACTIVE",
      });

      await expect(
        sessionService.createSession({ language: "python", template_code: "" }),
      ).resolves.toBeDefined();
    });
  });
});
