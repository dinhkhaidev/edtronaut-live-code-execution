import request from "supertest";
import { app } from "../../app";
import { executionService } from "../../services/executionService";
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
    incr: jest.fn(async () => 1),
    pexpire: jest.fn(async () => 1),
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
    pipeline: jest.fn(() => ({
      incr: jest.fn().mockReturnThis(),
      pexpire: jest.fn().mockReturnThis(),
      exec: jest.fn(async () => [
        [null, 1],
        [null, 1],
      ]),
    })),
    multi: jest.fn(() => ({
      incr: jest.fn().mockReturnThis(),
      pexpire: jest.fn().mockReturnThis(),
      exec: jest.fn(async () => [
        [null, 1],
        [null, 1],
      ]),
    })),
    duplicate: jest.fn(function () {
      return this;
    }),
    connect: jest.fn(async () => undefined),
    disconnect: jest.fn(async () => undefined),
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
jest.mock("../../services/executionService");

describe("ExecutionController", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    // Close Prisma connection
    await prisma.$disconnect();
  });

  describe("POST /api/code-sessions/:session_id/run", () => {
    it("should return 400 for invalid session ID", async () => {
      const response = await request(app)
        .post("/api/code-sessions/invalid-uuid/run")
        .send();

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
    });

    it("should return 404 for non-existent session", async () => {
      const { NotFoundError } = require("../../types/errors");
      (executionService.submitExecution as jest.Mock).mockRejectedValueOnce(
        new NotFoundError("Session"),
      );

      const response = await request(app)
        .post("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000/run")
        .send();

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("Session not found");
    });

    it("should execute code successfully", async () => {
      (executionService.submitExecution as jest.Mock).mockResolvedValueOnce({
        execution_id: "exec-123",
        status: "QUEUED",
      });

      const response = await request(app)
        .post("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000/run")
        .send();

      expect(response.status).toBe(202);
      expect(response.body).toHaveProperty("execution_id");
      expect(response.body).toHaveProperty("status");
      expect(response.body.execution_id).toBe("exec-123");
      expect(response.body.status).toBe("QUEUED");
    });
  });

  describe("GET /api/executions/:execution_id", () => {
    it("should return 400 for invalid execution ID", async () => {
      const response = await request(app).get("/api/executions/invalid-uuid");

      expect(response.status).toBe(400);
      expect(response.body).toHaveProperty("status", "error");
    });

    it("should return 404 for non-existent execution", async () => {
      const { NotFoundError } = require("../../types/errors");
      (executionService.getExecution as jest.Mock).mockRejectedValueOnce(
        new NotFoundError("Execution"),
      );

      const response = await request(app).get(
        "/api/executions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(404);
      expect(response.body).toHaveProperty("status", "error");
      expect(response.body).toHaveProperty("message");
      expect(response.body.message).toContain("Execution not found");
    });

    it("should return execution status successfully", async () => {
      (executionService.getExecution as jest.Mock).mockResolvedValueOnce({
        execution_id: "550e8400-e29b-41d4-a716-446655440000",
        status: "COMPLETED",
        stdout: "test\n",
        stderr: null,
        execution_time_ms: 150,
        error_message: null,
      });

      const response = await request(app).get(
        "/api/executions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty("execution_id");
      expect(response.body).toHaveProperty("status");
      expect(response.body).toHaveProperty("stdout");
      expect(response.body).toHaveProperty("stderr");
      expect(response.body).toHaveProperty("execution_time_ms");
      expect(response.body.status).toBe("COMPLETED");
      expect(response.body.stdout).toBe("test\n");
      expect(response.body.execution_time_ms).toBe(150);
    });

    it("should return execution with TIMEOUT status", async () => {
      (executionService.getExecution as jest.Mock).mockResolvedValue({
        id: "550e8400-e29b-41d4-a716-446655440000",
        status: "TIMEOUT",
        stdout: "",
        stderr: "Execution timed out after 10 seconds",
        executionTimeMs: 10000,
      });

      const response = await request(app).get(
        "/api/executions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("TIMEOUT");
      expect(response.body.stderr).toContain("timed out");
    });

    it("should return execution with FAILED status", async () => {
      (executionService.getExecution as jest.Mock).mockResolvedValue({
        id: "550e8400-e29b-41d4-a716-446655440000",
        status: "FAILED",
        stdout: "",
        stderr: "ZeroDivisionError: division by zero",
        errorMessage: "Runtime error",
        executionTimeMs: 100,
      });

      const response = await request(app).get(
        "/api/executions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(200);
      expect(response.body.status).toBe("FAILED");
      expect(response.body.errorMessage).toBe("Runtime error");
    });

    it("should handle database timeout", async () => {
      (executionService.getExecution as jest.Mock).mockImplementation(
        () =>
          new Promise((_, reject) =>
            setTimeout(() => reject(new Error("Query timeout")), 5000),
          ),
      );

      const response = await request(app).get(
        "/api/executions/550e8400-e29b-41d4-a716-446655440000",
      );

      expect(response.status).toBe(500);
    }, 10000);
  });

  describe("Error Handling Middleware", () => {
    it("should handle unhandled promise rejection", async () => {
      (executionService.submitExecution as jest.Mock).mockRejectedValueOnce(
        new Error("Unhandled rejection"),
      );

      const response = await request(app)
        .post("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000/run")
        .send();

      expect(response.status).toBe(500);
      expect(response.body).toHaveProperty("message");
    });

    it("should handle synchronous errors", async () => {
      (executionService.submitExecution as jest.Mock).mockImplementationOnce(
        () => {
          throw new Error("Synchronous error");
        },
      );

      const response = await request(app)
        .post("/api/code-sessions/550e8400-e29b-41d4-a716-446655440000/run")
        .send();

      expect(response.status).toBe(500);
    });

    it("should return 404 for non-existent routes", async () => {
      const response = await request(app).get("/api/non-existent-route");

      expect(response.status).toBe(404);
    });

    it("should handle malformed JSON in request body", async () => {
      const response = await request(app)
        .post("/api/code-sessions")
        .set("Content-Type", "application/json")
        .send('{"language": "python",}'); // Invalid JSON

      expect(response.status).toBe(500); // Express body-parser returns 500 for malformed JSON
    });
  });
});
