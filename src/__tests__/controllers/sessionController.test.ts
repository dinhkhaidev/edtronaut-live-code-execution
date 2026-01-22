import request from "supertest";
import { app } from "../../app";
import { sessionService } from "../../services/sessionService";
import { prisma } from "../../config/prisma";

// Mock Redis before any imports
jest.mock("../../config/redis", () => {
  const mockRedis = {
    get: jest.fn(async () => null),
    set: jest.fn(async () => "OK"),
    setex: jest.fn(async () => "OK"),
    del: jest.fn(async () => 1),
    on: jest.fn(),
    quit: jest.fn(async () => undefined),
    call: jest.fn(async (...args) => {
      // Handle rate limiter commands
      const command = args[0];
      if (command === "incr" || command === "INCR") return 1;
      if (command === "pexpire" || command === "PEXPIRE") return 1;
      if (command === "get" || command === "GET") return null;
      return null;
    }),
    exists: jest.fn(async () => 0),
    expire: jest.fn(async () => 1),
    ping: jest.fn(async () => "PONG"),
  };
  return {
    redisConnection: mockRedis,
    redisConnectionOptions: {
      host: "localhost",
      port: 6379,
      maxRetriesPerRequest: null,
    },
  };
});

// Mock rate limiter to bypass in tests
jest.mock("../../middlewares/rateLimiter", () => ({
  apiRateLimiter: (_req: any, _res: any, next: any) => next(),
  executionRateLimiter: (_req: any, _res: any, next: any) => next(),
}));

// Mock dependencies
jest.mock("../../services/sessionService");
jest.mock("../../repositories/SessionRepository");

describe("SessionController", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    // Close Prisma connection
    await prisma.$disconnect();
  });

  describe("POST /api/code-sessions", () => {
    it("should return 400 for invalid input", async () => {
      const response = await request(app).post("/api/code-sessions").send({
        language: "ruby", // Unsupported
      });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("Language");
    });

    it("should create session successfully", async () => {
      const mockResult = {
        session_id: "550e8400-e29b-41d4-a716-446655440000",
        language: "python",
        status: "ACTIVE",
        template_code: "# Your code here",
      };

      (sessionService.createSession as jest.Mock).mockResolvedValue(mockResult);

      const response = await request(app).post("/api/code-sessions").send({
        language: "python",
        template_code: "# Your code here",
      });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty("session_id");
      expect(response.body).toHaveProperty("language");
      expect(response.body).toHaveProperty("status");
      expect(response.body.session_id).toBe(
        "550e8400-e29b-41d4-a716-446655440000",
      );
      expect(response.body.language).toBe("python");
      expect(response.body.status).toBe("ACTIVE");
    });
  });

  describe("PATCH /api/code-sessions/:session_id", () => {
    it("should return 400 for invalid input", async () => {
      const response = await request(app)
        .patch("/api/code-sessions/invalid-uuid")
        .send({
          source_code: 'print("test")',
        });

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("session");
    });

    it("should update session successfully", async () => {
      const mockResult = {
        session_id: "550e8400-e29b-41d4-a716-446655440000",
        status: "ACTIVE",
        source_code: 'print("Hello")',
      };

      (sessionService.autosaveCode as jest.Mock).mockResolvedValue(mockResult);

      const response = await request(app)
        .patch("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000")
        .send({
          source_code: 'print("Hello")',
        });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("session_id");
      expect(response.body).toHaveProperty("status");
      expect(response.body.status).toBe("ACTIVE");
      expect(response.body.source_code).toBe('print("Hello")');
    });
  });

  describe("GET /api/code-sessions/:session_id", () => {
    it("should return 400 for invalid session_id", async () => {
      const response = await request(app).get("/api/code-sessions/not-a-uuid");

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
    });

    it("should return 404 for non-existent session", async () => {
      const NotFoundError = require("../../types/errors").NotFoundError;
      (sessionService.getSession as jest.Mock).mockRejectedValue(
        new NotFoundError("Session"),
      );

      const response = await request(app).get(
        "/api/code-sessions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("Session not found");
    });

    it("should return session data successfully", async () => {
      const mockSession = {
        id: "550e8400-e29b-41d4-a716-446655440000",
        language: "python",
        sourceCode: 'print("Hello")',
        templateCode: "# Template",
        status: "ACTIVE",
        createdAt: new Date(),
      };

      (sessionService.getSession as jest.Mock).mockResolvedValue(mockSession);

      const response = await request(app).get(
        "/api/code-sessions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("id");
      expect(response.body).toHaveProperty("language");
      expect(response.body).toHaveProperty("sourceCode");
      expect(response.body).toHaveProperty("status");
      expect(response.body.id).toBe("550e8400-e29b-41d4-a716-446655440000");
      expect(response.body.language).toBe("python");
      expect(response.body.status).toBe("ACTIVE");
    });
  });

  describe("DELETE /api/code-sessions/:session_id", () => {
    it("should return 400 for invalid session_id", async () => {
      const response = await request(app).delete(
        "/api/code-sessions/invalid-uuid",
      );

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("session");
    });

    it("should delete session successfully", async () => {
      (sessionService.deleteSession as jest.Mock).mockResolvedValue({
        message: "Session deleted",
      });

      const response = await request(app).delete(
        "/api/code-sessions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(200);
      expect(sessionService.deleteSession).toHaveBeenCalledWith(
        "550e8400-e29b-41d4-a716-446655440000",
      );
    });

    it("should handle foreign key constraint errors", async () => {
      (sessionService.deleteSession as jest.Mock).mockRejectedValue(
        new Error("Foreign key constraint violation"),
      );

      const response = await request(app).delete(
        "/api/code-sessions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(500);
    });
  });

  describe("Rate Limiting", () => {
    it("should bypass rate limit in tests", async () => {
      // Rate limiter is mocked to always pass, so we just test that requests go through
      const mockSession = {
        session_id: "550e8400-e29b-41d4-a716-446655440000",
        status: "ACTIVE",
      };

      (sessionService.createSession as jest.Mock).mockResolvedValue(
        mockSession,
      );

      const response = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      expect(response.status).toBe(201);
    });
  });

  describe("Validation Edge Cases", () => {
    it("should reject null language", async () => {
      const response = await request(app).post("/api/code-sessions").send({
        language: null,
      });

      expect(response.status).toBe(400);
    });

    it("should reject language with special characters", async () => {
      const response = await request(app).post("/api/code-sessions").send({
        language: "python<script>",
      });

      expect(response.status).toBe(400);
    });

    it("should handle Unicode in source code", async () => {
      (sessionService.autosaveCode as jest.Mock).mockResolvedValue({
        session_id: "550e8400-e29b-41d4-a716-446655440000",
        status: "ACTIVE",
      });

      const response = await request(app)
        .patch("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000")
        .send({
          source_code: 'print("Hello 世界 🌍")',
        });

      expect([200, 400]).toContain(response.status);
    });

    it("should handle code with SQL injection attempt", async () => {
      (sessionService.autosaveCode as jest.Mock).mockResolvedValue({
        session_id: "550e8400-e29b-41d4-a716-446655440000",
        status: "ACTIVE",
      });

      const response = await request(app)
        .patch("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000")
        .send({
          source_code: "'; DROP TABLE sessions; --",
        });

      // Should be treated as normal string, not SQL
      expect(response.status).toBe(200);
    });
  });
});
