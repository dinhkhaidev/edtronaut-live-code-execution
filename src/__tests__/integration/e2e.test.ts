import request from "supertest";
import { app } from "../../app";
import { prisma } from "../../config/prisma";
import { redisConnection } from "../../config/redis";

// Integration tests - require database and Redis
// Skip these tests in CI/local unless infrastructure is running
describe.skip("End-to-End Integration Tests", () => {
  let sessionId: string;
  let executionId: string;

  beforeAll(async () => {
    // Wait for database and Redis to be ready
    try {
      await prisma.$connect();
      await redisConnection.ping();
    } catch (error) {
      console.error("Failed to connect to database or Redis:", error);
      throw error;
    }
  });

  afterAll(async () => {
    // Cleanup connections
    await prisma.$disconnect();
    await redisConnection.quit();
  });

  describe("Complete Execution Flow", () => {
    it("should create session, update code, execute, and get result", async () => {
      // 1. Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          template_code: "# Write your code here",
        });

      if (createResponse.status !== 201) {
        console.error("Create session failed:");
        console.error("Status:", createResponse.status);
        console.error("Body:", createResponse.body);
      }

      expect(createResponse.status).toBe(201);
      expect(createResponse.body).toHaveProperty("session_id");
      sessionId = createResponse.body.session_id;

      // 2. Update code (autosave)
      const updateResponse = await request(app)
        .patch(`/api/code-sessions/${sessionId}`)
        .send({
          source_code: 'print("Hello, World!")',
        });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.status).toBe("ACTIVE");

      // 3. Execute code
      const runResponse = await request(app)
        .post(`/api/code-sessions/${sessionId}/run`)
        .send();

      expect(runResponse.status).toBe(202);
      expect(runResponse.body).toHaveProperty("execution_id");
      expect(runResponse.body.status).toBe("QUEUED");
      executionId = runResponse.body.execution_id;

      // 4. Poll for result (with retry)
      let resultResponse;
      let attempts = 0;
      const maxAttempts = 20;

      do {
        await new Promise((resolve) => setTimeout(resolve, 1000)); // Wait 1s
        resultResponse = await request(app).get(
          `/api/executions/${executionId}`,
        );
        attempts++;
      } while (
        resultResponse.body.status === "QUEUED" ||
        (resultResponse.body.status === "RUNNING" && attempts < maxAttempts)
      );

      expect(resultResponse.status).toBe(200);
      expect(["COMPLETED", "FAILED", "TIMEOUT"]).toContain(
        resultResponse.body.status,
      );

      if (resultResponse.body.status === "COMPLETED") {
        expect(resultResponse.body.stdout).toContain("Hello, World!");
        expect(resultResponse.body).toHaveProperty("execution_time_ms");
      }
    }, 30000);
  });

  describe("Error Scenarios", () => {
    it("should fail execution with dangerous code", async () => {
      // Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      expect(createResponse.status).toBe(201);
      const newSessionId = createResponse.body.session_id;
      expect(newSessionId).toBeDefined();

      // Update with dangerous code
      const updateResponse = await request(app)
        .patch(`/api/code-sessions/${newSessionId}`)
        .send({
          source_code: 'import os; os.system("ls")',
        });

      expect(updateResponse.status).toBe(200);

      // Try to execute
      const runResponse = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .send();

      expect(runResponse.status).toBe(400);
      expect(runResponse.body.message).toContain("Dangerous operation");
    });

    it("should timeout infinite loop", async () => {
      // Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      expect(createResponse.status).toBe(201);
      const newSessionId = createResponse.body.session_id;
      expect(newSessionId).toBeDefined();

      // Update with infinite loop
      const updateResponse = await request(app)
        .patch(`/api/code-sessions/${newSessionId}`)
        .send({
          source_code: "while True: pass",
        });

      expect(updateResponse.status).toBe(200);

      // Execute
      const runResponse = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .send();

      const newExecutionId = runResponse.body.execution_id;

      // Wait for timeout (10s + buffer)
      await new Promise((resolve) => setTimeout(resolve, 15000));

      // Check result
      const resultResponse = await request(app).get(
        `/api/executions/${newExecutionId}`,
      );

      expect(resultResponse.body.status).toBe("TIMEOUT");
    }, 20000);

    it("should handle syntax error", async () => {
      // Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      expect(createResponse.status).toBe(201);
      const newSessionId = createResponse.body.session_id;
      expect(newSessionId).toBeDefined();

      // Update with syntax error
      const updateResponse = await request(app)
        .patch(`/api/code-sessions/${newSessionId}`)
        .send({
          source_code: 'print("missing closing paren"',
        });

      expect(updateResponse.status).toBe(200);

      // Execute
      const runResponse = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .send();

      const newExecutionId = runResponse.body.execution_id;

      // Wait for execution
      await new Promise((resolve) => setTimeout(resolve, 3000));

      // Check result
      const resultResponse = await request(app).get(
        `/api/executions/${newExecutionId}`,
      );

      expect(resultResponse.body.status).toBe("FAILED");
      expect(resultResponse.body.stderr).toContain("SyntaxError");
    }, 10000);

    it("should handle runtime error", async () => {
      // Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      expect(createResponse.status).toBe(201);
      const newSessionId = createResponse.body.session_id;
      expect(newSessionId).toBeDefined();

      // Update with runtime error
      const updateResponse = await request(app)
        .patch(`/api/code-sessions/${newSessionId}`)
        .send({
          source_code: "x = 1 / 0",
        });

      expect(updateResponse.status).toBe(200);

      // Execute
      const runResponse = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .send();

      const newExecutionId = runResponse.body.execution_id;

      // Wait for execution
      await new Promise((resolve) => setTimeout(resolve, 3000));

      // Check result
      const resultResponse = await request(app).get(
        `/api/executions/${newExecutionId}`,
      );

      expect(resultResponse.body.status).toBe("FAILED");
      expect(resultResponse.body.stderr).toContain("ZeroDivisionError");
    }, 10000);
  });

  describe("Idempotency", () => {
    it("should return same result for duplicate executions with same key", async () => {
      // Create session
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({ language: "python" });

      const newSessionId = createResponse.body.session_id;

      // Update code
      await request(app).patch(`/api/code-sessions/${newSessionId}`).send({
        source_code: 'print("test")',
      });

      // Execute with idempotency key
      const run1 = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .set("Idempotency-Key", "unique-test-key-123")
        .send();

      // Execute again with same key
      const run2 = await request(app)
        .post(`/api/code-sessions/${newSessionId}/run`)
        .set("Idempotency-Key", "unique-test-key-123")
        .send();

      expect(run1.body.execution_id).toBe(run2.body.execution_id);
    });
  });
});
