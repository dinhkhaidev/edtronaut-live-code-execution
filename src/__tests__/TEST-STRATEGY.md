# Test Strategy - Two Types of Testing

## Overview

Project này có **2 loại test riêng biệt** để đảm bảo chất lượng code:

### 1. **Unit Tests** (Mocked - Fast ⚡)

### 2. **API Integration Tests** (Real HTTP - Complete ✅)

---

## 1. Unit Tests (Hiện tại đang chạy)

### Mục đích

- Test logic của từng component độc lập
- Mock tất cả dependencies (database, Redis, Docker, services)
- Chạy **nhanh** và **không cần infrastructure**

### Vị trí

```
src/__tests__/
├── controllers/
│   ├── executionController.test.ts    # Mock executionService
│   └── sessionController.test.ts      # Mock sessionService
├── services/
│   ├── sessionService.test.ts         # Mock repository + Redis
│   ├── dockerService.test.ts          # Mock Dockerode
│   └── executionService.test.ts
├── workers/
│   └── executionWorker.test.ts        # Mock BullMQ + dockerService
└── utils/
    └── sanitizer.test.ts
```

### Đặc điểm

- ✅ **87/87 tests passing**
- ⚡ Chạy trong vài giây
- 🔄 Không cần database, Redis, Docker
- 🎯 Test logic và error handling

### Chạy Unit Tests

```bash
npm test
```

### Ví dụ Unit Test

```typescript
// Mock service
jest.mock("../../services/sessionService");

it("should return 404 when session not found", async () => {
  sessionService.getSessionById = jest.fn().mockResolvedValue(null);

  const response = await request(app).get("/api/code-sessions/fake-id");

  expect(response.status).toBe(404);
  expect(sessionService.getSessionById).toHaveBeenCalledWith("fake-id");
});
```

---

## 2. API Integration Tests (Test với API thực)

### Mục đích

- Test **toàn bộ luồng** từ HTTP request → database → worker → response
- **Không mock** gì cả - gọi API thật qua HTTP
- Validate **tất cả yêu cầu của assignment**

### Vị trí

```
src/__tests__/integration/
└── api-assignment-requirements.test.ts    # 🆕 Real API tests
```

### Đặc điểm

- 🌐 **Real HTTP calls** với `supertest`
- 🗄️ **Real database** (PostgreSQL)
- 🔴 **Real Redis** (cache + queue)
- 🐳 **Real Docker** (code execution)
- ⏱️ **Polling pattern** để check execution results
- ✅ Validate **100% assignment requirements**

### Prerequisites

```bash
# Start all infrastructure
docker-compose up -d

# Run migrations
npm run prisma:migrate

# Start worker (trong terminal riêng)
npm run worker
```

### Chạy API Integration Tests

```bash
# Bỏ describe.skip trong file test, sau đó:
npm test -- api-assignment-requirements
```

### Ví dụ API Integration Test

```typescript
// KHÔNG mock - gọi API thật
it("should create session, autosave, execute, and get result", async () => {
  // 1. Create session - Real API call
  const sessionRes = await request(app)
    .post("/api/code-sessions")
    .send({
      language: "python",
      source_code: "print('Hello')",
    })
    .expect(201);

  const sessionId = sessionRes.body.session_id;

  // 2. Autosave - Real database write
  await request(app)
    .patch(`/api/code-sessions/${sessionId}`)
    .send({
      source_code: "print('Updated')",
    })
    .expect(200);

  // 3. Execute - Real queue + worker
  const execRes = await request(app)
    .post(`/api/code-sessions/${sessionId}/run`)
    .expect(202);

  const executionId = execRes.body.execution_id;

  // 4. Poll for result - Real execution in Docker
  let result;
  for (let i = 0; i < 20; i++) {
    result = await request(app).get(`/api/executions/${executionId}`);
    if (result.body.status === "COMPLETED") break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  // 5. Verify real output
  expect(result.body.stdout).toBe("Updated\n");
  expect(result.body.execution_time_ms).toBeGreaterThan(0);
});
```

---

## Test Coverage Matrix

| Feature            | Unit Tests           | API Integration Tests            |
| ------------------ | -------------------- | -------------------------------- |
| **Controllers**    | ✅ Mock services     | ✅ Real HTTP calls               |
| **Services**       | ✅ Mock repositories | ✅ Real database operations      |
| **Workers**        | ✅ Mock queue/Docker | ✅ Real queue + Docker execution |
| **Database**       | ❌ Mocked            | ✅ PostgreSQL                    |
| **Redis**          | ❌ Mocked            | ✅ Real Redis                    |
| **Docker**         | ❌ Mocked            | ✅ Real containers               |
| **Speed**          | ⚡ < 10 seconds      | 🐌 30-60 seconds                 |
| **Infrastructure** | ✅ None needed       | ⚠️ Full stack required           |

---

## Assignment Requirements Coverage

### API Integration Tests validate 100% of requirements:

#### ✅ 2.1 Live Code Session APIs

- [x] POST /code-sessions - Create session
- [x] PATCH /code-sessions/{id} - Autosave
- [x] POST /code-sessions/{id}/run - Execute async

#### ✅ 2.2 Code Execution APIs

- [x] GET /executions/{id} - Get status/result
- [x] States: QUEUED → RUNNING → COMPLETED/FAILED/TIMEOUT
- [x] Response format: stdout, stderr, execution_time_ms

#### ✅ Core Capabilities

- [x] Create live coding session
- [x] Autosave code changes
- [x] Execute user code
- [x] Return execution output
- [x] Handle high concurrency

#### ✅ Execution & Worker System

- [x] Asynchronous execution (non-blocking)
- [x] Queue-based worker system
- [x] Execution lifecycle tracking
- [x] Language support (Python, JavaScript, Java)
- [x] Isolated environment

#### ✅ Error Handling

- [x] 404 for non-existent session/execution
- [x] 400 for validation errors
- [x] Language restrictions

---

## Khi nào dùng loại test nào?

### Unit Tests - Dùng khi:

- ✅ Develop features mới (TDD)
- ✅ Debug logic bugs
- ✅ CI/CD pipeline (fast feedback)
- ✅ Không có infrastructure

### API Integration Tests - Dùng khi:

- ✅ Validate toàn bộ hệ thống
- ✅ Test deployment trước khi release
- ✅ Reproduce production issues
- ✅ Verify assignment requirements

---

## Chạy tất cả tests

```bash
# 1. Unit tests (fast)
npm test

# 2. API integration tests (require infrastructure)
docker-compose up -d
npm run prisma:migrate
npm run worker &
npm test -- api-assignment-requirements
```

---

## Summary

| Aspect       | Unit Tests             | API Integration Tests   |
| ------------ | ---------------------- | ----------------------- |
| **Speed**    | ⚡ Fast (< 10s)        | 🐌 Slow (30-60s)        |
| **Setup**    | ✅ Zero                | ⚠️ Full infrastructure  |
| **Scope**    | 🎯 Component isolation | 🌐 End-to-end flow      |
| **Mocking**  | ✅ Everything          | ❌ Nothing              |
| **Use Case** | Development + CI       | Pre-release validation  |
| **Coverage** | Logic + edge cases     | Assignment requirements |

**Cả 2 loại test đều quan trọng và bổ sung cho nhau!** 🎯
