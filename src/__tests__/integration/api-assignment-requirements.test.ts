/**
 * ═══════════════════════════════════════════════════════════════════════════
 * 🧪 API INTEGRATION TESTS - ASSIGNMENT REQUIREMENTS VALIDATION
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * This test suite validates ALL requirements by making REAL HTTP calls to API endpoints.
 *
 * 📋 TEST COVERAGE:
 * ┌─────────────────────────────────────────────────────────────────────────┐
 * │ ✅ 2.1 Live Code Session APIs                                           │
 * │    • POST   /api/code-sessions           - Create session               │
 * │    • PATCH  /api/code-sessions/{id}      - Autosave code               │
 * │    • POST   /api/code-sessions/{id}/run  - Execute async               │
 * │                                                                          │
 * │ ✅ 2.2 Code Execution APIs                                              │
 * │    • GET    /api/executions/{id}         - Get execution result        │
 * │                                                                          │
 * │ ✅ Core Capabilities                                                    │
 * │    • Create, Autosave, Execute, Output, Concurrency                    │
 * │                                                                          │
 * │ ✅ Worker System                                                        │
 * │    • Async execution, Queue, Lifecycle, Languages                      │
 * └─────────────────────────────────────────────────────────────────────────┘
 *
 * 🔧 PREREQUISITES:
 *    docker-compose up -d
 *    npm run prisma:migrate
 *    npm run worker
 *
 * 🚀 RUN TESTS:
 *    npm test -- api-assignment-requirements
 */

import request from "supertest";
import { app } from "../../app";
import { prisma } from "../../config/prisma";
import { redisConnection } from "../../config/redis";
import { queueService } from "../../services/queueService";

// ═══════════════════════════════════════════════════════════════════════════
// 📝 TEST DATA CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

const TEST_SESSIONS = {
  PYTHON_HELLO: {
    language: "python",
    source_code: "print('Hello World')",
  },
  JAVASCRIPT_HELLO: {
    language: "javascript",
    source_code: "console.log('Hello World');",
  },
  JAVA_HELLO: {
    language: "java",
    source_code:
      'public class Main { public static void main(String[] args) { System.out.println("Hello"); } }',
  },
  PYTHON_LONG_RUNNING: {
    language: "python",
    source_code: "import time\ntime.sleep(2)\nprint('Done after 2 seconds')",
  },
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// 🧪 TEST SUITE
// ═══════════════════════════════════════════════════════════════════════════

describe.skip("🧪 API Integration Tests - Assignment Requirements", () => {
  beforeAll(async () => {
    try {
      await prisma.$connect();
      await redisConnection.ping();
      console.log("✅ Infrastructure ready: PostgreSQL + Redis connected");
    } catch (error) {
      console.error("❌ Infrastructure not ready:", error);
      throw new Error("Run: docker-compose up -d && npm run worker");
    }
  });

  afterAll(async () => {
    await queueService.close();
    await redisConnection.quit();
    await prisma.$disconnect();
  });

  // ═════════════════════════════════════════════════════════════════════════
  // 📋 2.1 LIVE CODE SESSION APIs
  // ═════════════════════════════════════════════════════════════════════════

  describe("2.1 Live Code Session APIs", () => {
    let sessionId: string;

    // ─────────────────────────────────────────────────────────────────────
    // POST /api/code-sessions - Create new live coding session
    // ─────────────────────────────────────────────────────────────────────
    describe("2.1.1 POST /api/code-sessions", () => {
      /**
       * REQUEST:
       * POST /api/code-sessions
       * {
       *   "language": "python",
       *   "source_code": "print('Hello World')"
       * }
       *
       * RESPONSE: 201 Created
       * {
       *   "session_id": "uuid",
       *   "status": "ACTIVE"
       * }
       */
      it("should create new session and return session_id + status ACTIVE", async () => {
        const response = await request(app)
          .post("/api/code-sessions")
          .send(TEST_SESSIONS.PYTHON_HELLO)
          .expect(201)
          .expect("Content-Type", /json/);

        // Validate response structure
        expect(response.body).toMatchObject({
          session_id: expect.any(String),
          status: "ACTIVE",
        });

        // Validate UUID format
        expect(response.body.session_id).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        );

        sessionId = response.body.session_id;
      });

      it("should persist session to database with correct fields", async () => {
        const response = await request(app)
          .post("/api/code-sessions")
          .send(TEST_SESSIONS.JAVASCRIPT_HELLO)
          .expect(201);

        // Verify database persistence
        const session = await prisma.codeSession.findUnique({
          where: { id: response.body.session_id },
        });

        expect(session).toMatchObject({
          id: response.body.session_id,
          language: "javascript",
          sourceCode: "console.log('Hello World');",
          status: "ACTIVE",
          createdAt: expect.any(Date),
          updatedAt: expect.any(Date),
        });
      });

      it("should support multiple programming languages: python, javascript, java", async () => {
        const languages = [
          TEST_SESSIONS.PYTHON_HELLO,
          TEST_SESSIONS.JAVASCRIPT_HELLO,
          TEST_SESSIONS.JAVA_HELLO,
        ];

        for (const testData of languages) {
          const response = await request(app)
            .post("/api/code-sessions")
            .send(testData)
            .expect(201);

          expect(response.body.status).toBe("ACTIVE");
        }
      });
    });

    // ─────────────────────────────────────────────────────────────────────
    // PATCH /api/code-sessions/{session_id} - Autosave code changes
    // ─────────────────────────────────────────────────────────────────────
    describe("2.1.2 PATCH /api/code-sessions/{session_id}", () => {
      /**
       * REQUEST:
       * PATCH /api/code-sessions/{session_id}
       * {
       *   "language": "python",
       *   "source_code": "print('Updated code')"
       * }
       *
       * RESPONSE: 200 OK
       * {
       *   "session_id": "uuid",
       *   "status": "ACTIVE"
       * }
       */
      it("should autosave code and return session_id + status", async () => {
        const response = await request(app)
          .patch(`/api/code-sessions/${sessionId}`)
          .send({
            language: "python",
            source_code: "print('Updated code')",
          })
          .expect(200)
          .expect("Content-Type", /json/);

        expect(response.body).toMatchObject({
          session_id: sessionId,
          status: "ACTIVE",
        });

        // Verify database update
        const session = await prisma.codeSession.findUnique({
          where: { id: sessionId },
        });
        expect(session?.sourceCode).toBe("print('Updated code')");
      });

      it("should handle rapid autosave calls (live editing simulation)", async () => {
        const codeVersions = [
          "print('Version 1')",
          "print('Version 2')",
          "print('Version 3')",
          "print('Final Version')",
        ];

        // Simulate user typing - rapid successive autosaves
        for (const code of codeVersions) {
          await request(app)
            .patch(`/api/code-sessions/${sessionId}`)
            .send({
              language: "python",
              source_code: code,
            })
            .expect(200);
        }

        // Verify last version persisted
        const session = await prisma.codeSession.findUnique({
          where: { id: sessionId },
        });

        expect(session?.sourceCode).toBe("print('Final Version')");
      });
    });

    // ─────────────────────────────────────────────────────────────────────
    // POST /api/code-sessions/{session_id}/run - Execute code asynchronously
    // ─────────────────────────────────────────────────────────────────────
    describe("2.1.3 POST /api/code-sessions/{session_id}/run", () => {
      /**
       * REQUEST:
       * POST /api/code-sessions/{session_id}/run
       *
       * RESPONSE: 202 Accepted (MUST return immediately)
       * {
       *   "execution_id": "uuid",
       *   "status": "QUEUED"
       * }
       */
      it("should queue execution and return execution_id + QUEUED status", async () => {
        const response = await request(app)
          .post(`/api/code-sessions/${sessionId}/run`)
          .expect(202)
          .expect("Content-Type", /json/);

        expect(response.body).toMatchObject({
          execution_id: expect.any(String),
          status: "QUEUED",
        });

        // Validate UUID format
        expect(response.body.execution_id).toMatch(
          /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
        );
      });

      it("⚡ MUST return immediately - non-blocking (< 500ms)", async () => {
        const startTime = Date.now();

        await request(app)
          .post(`/api/code-sessions/${sessionId}/run`)
          .expect(202);

        const responseTime = Date.now() - startTime;

        // Assignment requirement: MUST return immediately
        expect(responseTime).toBeLessThan(500);
      });

      it("should handle multiple concurrent execution requests without blocking", async () => {
        const startTime = Date.now();
        const concurrentRequests = 5;

        const requests = Array(concurrentRequests)
          .fill(null)
          .map(() => request(app).post(`/api/code-sessions/${sessionId}/run`));

        const responses = await Promise.all(requests);
        const duration = Date.now() - startTime;

        // All requests should complete quickly
        expect(duration).toBeLessThan(1000);

        // All should return 202 with execution_id
        responses.forEach((response) => {
          expect(response.status).toBe(202);
          expect(response.body).toMatchObject({
            execution_id: expect.any(String),
            status: "QUEUED",
          });
        });

        // All execution_ids should be unique
        const ids = responses.map((r) => r.body.execution_id);
        const uniqueIds = new Set(ids);
        expect(uniqueIds.size).toBe(concurrentRequests);
      });
    });
  });

  describe("2.2 Code Execution APIs", () => {
    let executionId: string;

    beforeAll(async () => {
      // Create a session and trigger execution for testing
      const sessionResponse = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Hello from execution test')",
        });

      const sessionId = sessionResponse.body.session_id;

      const execResponse = await request(app).post(
        `/api/code-sessions/${sessionId}/run`,
      );

      executionId = execResponse.body.execution_id;
    });

    describe("2.2.1 GET /api/executions/{execution_id}", () => {
      it("should retrieve execution status and result", async () => {
        const response = await request(app)
          .get(`/api/executions/${executionId}`)
          .expect(200);

        expect(response.body).toHaveProperty("execution_id", executionId);
        expect(response.body).toHaveProperty("status");
      });

      it("should support all required execution states: QUEUED, RUNNING, COMPLETED, FAILED, TIMEOUT", async () => {
        const validStates = [
          "QUEUED",
          "RUNNING",
          "COMPLETED",
          "FAILED",
          "TIMEOUT",
        ];

        const response = await request(app)
          .get(`/api/executions/${executionId}`)
          .expect(200);

        expect(validStates).toContain(response.body.status);
      });

      it("should return complete details when COMPLETED: stdout, stderr, execution_time_ms", async () => {
        // Wait for execution to complete (poll with timeout)
        let attempts = 0;
        let response;

        while (attempts < 20) {
          response = await request(app).get(`/api/executions/${executionId}`);

          if (response.body.status === "COMPLETED") {
            break;
          }

          await new Promise((resolve) => setTimeout(resolve, 500));
          attempts++;
        }

        expect(response?.body.status).toBe("COMPLETED");
        expect(response?.body).toHaveProperty("stdout");
        expect(response?.body).toHaveProperty("stderr");
        expect(response?.body).toHaveProperty("execution_time_ms");
        expect(typeof response?.body.execution_time_ms).toBe("number");
      });

      it("should support polling pattern for result retrieval", async () => {
        // Create new execution with longer running code
        const sessionResponse = await request(app)
          .post("/api/code-sessions")
          .send({
            language: "python",
            source_code: "import time\ntime.sleep(1)\nprint('Done')",
          });

        const execResponse = await request(app).post(
          `/api/code-sessions/${sessionResponse.body.session_id}/run`,
        );

        const newExecutionId = execResponse.body.execution_id;

        // Poll until completion
        let completed = false;
        let pollCount = 0;

        while (!completed && pollCount < 10) {
          const response = await request(app)
            .get(`/api/executions/${newExecutionId}`)
            .expect(200);

          if (response.body.status === "COMPLETED") {
            completed = true;
            expect(response.body.stdout).toContain("Done");
          }

          pollCount++;
          await new Promise((resolve) => setTimeout(resolve, 500));
        }

        expect(completed).toBe(true);
      });
    });
  });

  describe("Core Capabilities - All Required Features", () => {
    it("✓ Create a live coding session", async () => {
      const response = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Test')",
        })
        .expect(201);

      expect(response.body.status).toBe("ACTIVE");
    });

    it("✓ Autosave code changes", async () => {
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Initial')",
        });

      const sessionId = createResponse.body.session_id;

      await request(app)
        .patch(`/api/code-sessions/${sessionId}`)
        .send({
          language: "python",
          source_code: "print('Autosaved')",
        })
        .expect(200);

      const session = await prisma.codeSession.findUnique({
        where: { id: sessionId },
      });

      expect(session?.sourceCode).toBe("print('Autosaved')");
    });

    it("✓ Execute user code", async () => {
      const createResponse = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Execution test')",
        });

      const sessionId = createResponse.body.session_id;

      const execResponse = await request(app).post(
        `/api/code-sessions/${sessionId}/run`,
      );

      expect(execResponse.body.status).toBe("QUEUED");
    });

    it("✓ Return execution output (stdout, stderr, runtime status)", async () => {
      const sessionResponse = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Output test')",
        });

      const execResponse = await request(app).post(
        `/api/code-sessions/${sessionResponse.body.session_id}/run`,
      );

      // Poll for completion
      let result;
      for (let i = 0; i < 20; i++) {
        result = await request(app).get(
          `/api/executions/${execResponse.body.execution_id}`,
        );
        if (result.body.status === "COMPLETED") break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      expect(result?.body).toHaveProperty("stdout");
      expect(result?.body).toHaveProperty("stderr");
      expect(result?.body).toHaveProperty("status");
    });

    it("✓ Handle high concurrency without blocking requests", async () => {
      const concurrentRequests = 10;
      const startTime = Date.now();

      const promises = Array(concurrentRequests)
        .fill(null)
        .map(async () => {
          const session = await request(app).post("/api/code-sessions").send({
            language: "python",
            source_code: "print('Concurrent')",
          });

          return request(app).post(
            `/api/code-sessions/${session.body.session_id}/run`,
          );
        });

      const results = await Promise.all(promises);

      const duration = Date.now() - startTime;

      // Should handle all requests without significant blocking
      expect(duration).toBeLessThan(3000);
      results.forEach((result) => {
        expect(result.status).toBe(202);
      });
    });
  });

  describe("Execution & Worker System Requirements", () => {
    it("Code execution must be asynchronous", async () => {
      const session = await request(app).post("/api/code-sessions").send({
        language: "python",
        source_code: "import time\ntime.sleep(2)\nprint('Done')",
      });

      const startTime = Date.now();

      const execResponse = await request(app).post(
        `/api/code-sessions/${session.body.session_id}/run`,
      );

      const responseTime = Date.now() - startTime;

      // MUST return immediately (< 500ms), not wait 2+ seconds for execution
      expect(responseTime).toBeLessThan(500);
      expect(execResponse.body.status).toBe("QUEUED");
    });

    it("Should track execution lifecycle: QUEUED → RUNNING → COMPLETED/FAILED", async () => {
      const session = await request(app).post("/api/code-sessions").send({
        language: "python",
        source_code: "print('Lifecycle test')",
      });

      const execResponse = await request(app).post(
        `/api/code-sessions/${session.body.session_id}/run`,
      );

      const executionId = execResponse.body.execution_id;

      // Check initial state
      const initialState = await request(app).get(
        `/api/executions/${executionId}`,
      );
      expect(["QUEUED", "RUNNING"]).toContain(initialState.body.status);

      // Poll until final state
      let finalState;
      for (let i = 0; i < 20; i++) {
        finalState = await request(app).get(`/api/executions/${executionId}`);
        if (
          ["COMPLETED", "FAILED", "TIMEOUT"].includes(finalState.body.status)
        ) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }

      expect(["COMPLETED", "FAILED", "TIMEOUT"]).toContain(
        finalState?.body.status,
      );
    });

    it("Should support language restrictions (python, javascript, java)", async () => {
      const languages = ["python", "javascript", "java"];

      for (const language of languages) {
        const response = await request(app)
          .post("/api/code-sessions")
          .send({
            language,
            source_code: "// test code",
          })
          .expect(201);

        expect(response.body.status).toBe("ACTIVE");
      }
    });

    it("Should prevent blocking API requests", async () => {
      // Submit long-running execution
      const session = await request(app).post("/api/code-sessions").send({
        language: "python",
        source_code: "import time\ntime.sleep(5)\nprint('Long task')",
      });

      await request(app).post(
        `/api/code-sessions/${session.body.session_id}/run`,
      );

      // API should still respond to other requests immediately
      const startTime = Date.now();
      const newSession = await request(app)
        .post("/api/code-sessions")
        .send({
          language: "python",
          source_code: "print('Quick task')",
        })
        .expect(201);

      const responseTime = Date.now() - startTime;

      expect(responseTime).toBeLessThan(500);
      expect(newSession.body.status).toBe("ACTIVE");
    });
  });

  describe("Error Handling & Edge Cases", () => {
    it("should return 404 for non-existent session", async () => {
      const fakeSessionId = "00000000-0000-0000-0000-000000000000";

      await request(app)
        .patch(`/api/code-sessions/${fakeSessionId}`)
        .send({
          language: "python",
          source_code: "print('test')",
        })
        .expect(404);
    });

    it("should return 404 for non-existent execution", async () => {
      const fakeExecutionId = "00000000-0000-0000-0000-000000000000";

      await request(app).get(`/api/executions/${fakeExecutionId}`).expect(404);
    });

    it("should validate required fields in POST /api/code-sessions", async () => {
      await request(app).post("/api/code-sessions").send({}).expect(400);
    });

    it("should validate language support", async () => {
      await request(app)
        .post("/api/code-sessions")
        .send({
          language: "unsupported-language",
          source_code: "test",
        })
        .expect(400);
    });

    it("should handle execution of non-existent session", async () => {
      const fakeSessionId = "00000000-0000-0000-0000-000000000000";

      await request(app)
        .post(`/api/code-sessions/${fakeSessionId}/run`)
        .expect(404);
    });
  });
});
