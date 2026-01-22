# Live Code Execution System

> **Edtronaut SWE Intern Assignment** - Backend Take-home Assignment  
> Live Code Execution Feature for AI-enabled Job Simulation Platform

A secure, scalable backend system for executing user-submitted code with async queue architecture, Docker isolation, and comprehensive testing (290+ tests, 80%+ coverage).

## 🚀 Features

- **Real-time Code Sessions** - Create and manage live coding sessions
- **Autosave** - Automatic code saving with debouncing
- **Async Execution** - Queue-based execution system
- **Isolated Environment** - Docker containers with resource limits
- **Multiple Languages** - Support for Python, JavaScript, and Java
- **Security** - Code sanitization and dangerous operation detection
- **Observability** - Comprehensive logging and Prometheus metrics
- **Rate Limiting** - Protection against abuse
- **Idempotency** - Prevent duplicate executions
- **Comprehensive Tests** - 290+ test cases with 80%+ coverage

## 🏗️ Architecture Overview

### System Architecture

![Live Code Execution Architecture](assets/architecture.png)

**Architecture Layers:**

- **UI Layer** - Client interface with code editor, run button, result viewer
- **Control Plane** - Node.js REST API server handling HTTP requests and orchestration
- **Data & Async Layer** - PostgreSQL for persistence, BullMQ/Redis for async job queue
- **Execution Layer** - Worker processes dispatching jobs to isolated Docker sandbox containers

### System Components (Detailed View)

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENT / LEARNER                         │
│  - Code Editor  - Run Button  - Result Viewer  - Status Polling │
└────────────────────────────┬────────────────────────────────────┘
                             │ HTTP REST
                             ↓
┌─────────────────────────────────────────────────────────────────┐
│                      EXPRESS API SERVER                          │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Routes & Controllers                                     │  │
│  │  POST /code-sessions      PATCH /code-sessions/:id       │  │
│  │  POST /code-sessions/:id/run    GET /executions/:id      │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Middlewares: Validation • Rate Limiting • Logging       │  │
│  └──────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │  Services: SessionService • ExecutionService • Sanitizer │  │
│  └──────────────────────────────────────────────────────────┘  │
└────────────────┬──────────────────────┬───────────────────────┘
                 │                      │
                 ↓                      ↓
      ┌──────────────────┐   ┌──────────────────┐
      │   POSTGRESQL     │   │      REDIS       │
      │  - Sessions      │   │  - Queue (BullMQ)│
      │  - Executions    │   │  - Cache         │
      │  - ACID Storage  │   │  - Rate Limits   │
      └──────────────────┘   └────────┬─────────┘
                                      │ Job Queue
                                      ↓
                             ┌──────────────────┐
                             │  WORKER PROCESS  │
                             │  1. Pull Job     │
                             │  2. Validate     │
                             │  3. Execute      │
                             │  4. Update DB    │
                             └────────┬─────────┘
                                      │ Docker API
                                      ↓
                             ┌──────────────────┐
                             │ DOCKER CONTAINER │
                             │  - Python/JS/Java│
                             │  - 10s timeout   │
                             │  - 256MB memory  │
                             │  - No network    │
                             └──────────────────┘
```

> **📘 For detailed architecture, request flows, and data models, see [DESIGN.md](DESIGN.md)**

### Request Flow

#### 1. Code Session Creation

```
Client → POST /code-sessions → SessionController
  → SessionService.createSession()
  → PostgreSQL (save session)
  → Return session_id
```

#### 2. Autosave Behavior

```
Client → PATCH /code-sessions/:id → SessionController
  → SessionService.updateSession()
  → Redis (immediate cache write <50ms)
  → PostgreSQL (debounced write after 5s)
  → Return success
```

#### 3. Code Execution Request (Non-blocking)

```
Client → POST /code-sessions/:id/run → ExecutionController
  → Check idempotency key (Redis)
  → Sanitizer.validateCode() (dangerous operations)
  → PostgreSQL (create execution: QUEUED)
  → Queue.add() (push to Redis queue)
  → Return execution_id immediately (<500ms) ✅
```

#### 4. Background Execution

```
Worker → Queue.process()
  → Update: RUNNING
  → DockerService.executeCode()
    → Create container (python:3.11-slim / node:18-slim / openjdk:17-slim)
    → Execute with limits (10s timeout, 256MB memory)
    → Capture stdout/stderr
    → Cleanup container
  → Update: COMPLETED/FAILED/TIMEOUT
  → Save results to PostgreSQL
```

#### 5. Result Polling

```
Client → GET /executions/:id (polling every 1-2s)
  → ExecutionService.getExecution()
  → Return status + output when COMPLETED
```

### Execution Lifecycle

```
QUEUED ────┬────> RUNNING ────┬────> COMPLETED ✅
           │                   │
           │                   ├────> FAILED ❌
           │                   │
           │                   └────> TIMEOUT ⏱️
           │
           └────> FAILED (validation error)
```

**Key Features:**

- ⚡ **Non-blocking:** API responds in <500ms
- 🔄 **Async Queue:** BullMQ handles background execution
- 🔁 **Retry Logic:** 3 automatic retries for transient failures
- 🔒 **Idempotency:** Prevent duplicate executions
- 📊 **State Tracking:** Real-time status updates

## 📋 Prerequisites

- **Docker & Docker Compose** (required)
- **Node.js >= 18.0.0** (optional, for local development only)

**Note:** PostgreSQL and Redis are included in Docker Compose - no separate installation needed.

## 🛠️ Quick Start

### 1. Clone Repository

```bash
git clone https://github.com/dinhkhaidev/edtronaut-live-code-execution.git
cd edtronaut-live-code-execution
```

### 2. Start with Docker Compose

```bash
# Build and start all services
docker-compose up -d --build
```

**That's it!** The system will:

- Build the Docker images with all dependencies
- Start PostgreSQL database (port 5432)
- Start Redis (port 6379)
- Start API Server (port 3000)
- Start Worker process
- Initialize database schema automatically

### 3. Verify System Health

```bash
# Check all containers are running
docker-compose ps

# Check API health
curl http://localhost:3000/api/health
```

Expected health response:

```json
{
  "status": "ok",
  "services": {
    "database": { "healthy": true },
    "redis": { "healthy": true },
    "docker": { "healthy": true },
    "queue": { "healthy": true }
  }
}
```

### 4. View Logs (Optional)

```bash
# View all logs
docker-compose logs -f

# View specific service logs
docker-compose logs -f api
docker-compose logs -f worker
```

### 5. Stop Services

```bash
# Stop containers (preserve data)
docker-compose down

# Stop and remove all data
docker-compose down -v
```

## 🔄 Development Workflow

### For Code Changes

```bash
# Rebuild after changing Dockerfile or source code
docker-compose up -d --build

# Or rebuild specific service
docker-compose up -d --build api
docker-compose up -d --build worker
```

### For Config Changes Only

```bash
# After changing docker-compose.yml (env vars, ports, etc)
docker-compose up -d
```

### Fresh Start

```bash
# Clean everything and start fresh
docker-compose down -v
docker-compose up -d --build
```

## 💻 Local Development (Optional)

If you want to run locally without Docker:

```bash
# Install dependencies
npm install

# Start PostgreSQL & Redis with Docker
docker-compose up -d postgres redis

# Set environment variables
cp .env.example .env
# Edit .env with local database connection

# Run in development mode
npm run dev           # API server
npm run worker        # Worker process

# Run tests
npm test
npm run test:coverage
```

## 🧪 Test the API

```bash
# Health check
curl http://localhost:3000/api/health

# Create a session
curl -X POST http://localhost:3000/api/code-sessions \
  -H "Content-Type: application/json" \
  -d '{"language": "python"}'

# Update code (autosave)
curl -X PATCH http://localhost:3000/api/code-sessions/{session_id} \
  -H "Content-Type: application/json" \
  -d '{"source_code": "print(\"Hello, World!\")"}'

# Run code
curl -X POST http://localhost:3000/api/code-sessions/{session_id}/run

# Get execution result
curl http://localhost:3000/api/executions/{execution_id}
```

## 📚 API Documentation

### Base URL

```
http://localhost:3000/api
```

### Session Management

#### POST /api/code-sessions

Create a new live coding session.

**Request:**

```json
{
  "language": "python", // Required: "python" | "javascript" | "java"
  "template_code": "# Your code" // Optional: Initial code template
}
```

**Response:** `201 Created`

```json
{
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "ACTIVE",
  "language": "python",
  "source_code": "# Your code",
  "created_at": "2026-01-22T10:30:00Z",
  "updated_at": "2026-01-22T10:30:00Z"
}
```

**Error Responses:**

- `400 Bad Request` - Invalid language or validation error
- `429 Too Many Requests` - Rate limit exceeded

---

#### PATCH /api/code-sessions/:session_id

Autosave code changes (called frequently during live editing).

**Request:**

```json
{
  "source_code": "print('Hello, World!')" // Required: Updated code
}
```

**Response:** `200 OK`

```json
{
  "session_id": "550e8400-e29b-41d4-a716-446655440000",
  "status": "ACTIVE",
  "updated_at": "2026-01-22T10:35:00Z"
}
```

**Behavior:**

- Immediate Redis cache write (fast response <50ms)
- Debounced PostgreSQL write (5-second delay to reduce DB load)

**Error Responses:**

- `404 Not Found` - Session does not exist
- `400 Bad Request` - Invalid code or validation error
- `429 Too Many Requests` - Rate limit exceeded

---

#### GET /api/code-sessions/:session_id

Get session details.

**Response:** `200 OK`

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "language": "python",
  "source_code": "print('Hello, World!')",
  "status": "ACTIVE",
  "created_at": "2026-01-22T10:30:00Z",
  "updated_at": "2026-01-22T10:35:00Z"
}
```

**Error Responses:**

- `404 Not Found` - Session does not exist

---

### Code Execution

#### POST /api/code-sessions/:session_id/run

Submit code for asynchronous execution. **Must return immediately (<500ms).**

**Headers:**

- `Idempotency-Key` (optional): UUID to prevent duplicate executions

**Request Body:** None (uses session's current `source_code`)

**Response:** `202 Accepted`

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "QUEUED",
  "queued_at": "2026-01-22T10:40:00Z"
}
```

**Execution Flow:**

1. Validate session exists
2. Check idempotency key (if provided)
3. Sanitize code for dangerous operations
4. Create execution record (status: QUEUED)
5. Push job to Redis queue
6. Return execution_id immediately

**Error Responses:**

- `404 Not Found` - Session does not exist
- `400 Bad Request` - Code validation failed (dangerous operations detected)
- `409 Conflict` - Duplicate execution (same idempotency key)
- `429 Too Many Requests` - Rate limit exceeded

---

#### GET /api/executions/:execution_id

Retrieve execution status and result (polling endpoint).

**Response:** `200 OK`

**Status: QUEUED**

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "QUEUED",
  "queued_at": "2026-01-22T10:40:00Z"
}
```

**Status: RUNNING**

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "RUNNING",
  "queued_at": "2026-01-22T10:40:00Z",
  "started_at": "2026-01-22T10:40:01Z"
}
```

**Status: COMPLETED**

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "COMPLETED",
  "stdout": "Hello, World!\n",
  "stderr": "",
  "exit_code": 0,
  "execution_time_ms": 145,
  "queued_at": "2026-01-22T10:40:00Z",
  "started_at": "2026-01-22T10:40:01Z",
  "completed_at": "2026-01-22T10:40:01Z"
}
```

**Status: FAILED**

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "FAILED",
  "stdout": "",
  "stderr": "Traceback (most recent call last):\n  File \"main.py\", line 1\n    print('unclosed\nSyntaxError: unterminated string literal",
  "exit_code": 1,
  "error_message": "Code execution failed",
  "execution_time_ms": 89,
  "queued_at": "2026-01-22T10:40:00Z",
  "started_at": "2026-01-22T10:40:01Z",
  "completed_at": "2026-01-22T10:40:01Z"
}
```

**Status: TIMEOUT**

```json
{
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "status": "TIMEOUT",
  "stdout": "Partial output...\n",
  "stderr": "",
  "error_message": "Execution exceeded 10 second time limit",
  "execution_time_ms": 10000,
  "queued_at": "2026-01-22T10:40:00Z",
  "started_at": "2026-01-22T10:40:01Z",
  "completed_at": "2026-01-22T10:40:11Z"
}
```

**Error Responses:**

- `404 Not Found` - Execution does not exist

---

### Health & Monitoring

#### GET /api/health

Comprehensive health check with dependency status.

**Response:** `200 OK` (all healthy) or `503 Service Unavailable` (degraded)

```json
{
  "status": "healthy",
  "timestamp": "2026-01-22T10:45:00Z",
  "uptime": 3600,
  "checks": {
    "database": {
      "status": "healthy",
      "latency_ms": 12
    },
    "redis": {
      "status": "healthy",
      "latency_ms": 3
    },
    "queue": {
      "status": "healthy",
      "waiting": 5,
      "active": 2,
      "completed": 1234,
      "failed": 8
    },
    "docker": {
      "status": "healthy",
      "containers_running": 2
    }
  }
}
```

---

#### GET /api/health/live

Liveness probe (Kubernetes-ready).

**Response:** `200 OK`

```json
{
  "status": "alive"
}
```

---

#### GET /api/health/ready

Readiness probe (checks if service can handle requests).

**Response:** `200 OK` or `503 Service Unavailable`

```json
{
  "status": "ready",
  "database": true,
  "redis": true
}
```

---

#### GET /api/metrics

Prometheus metrics endpoint.

**Response:** `200 OK` (text/plain)

```
# HELP executions_total Total number of code executions
# TYPE executions_total counter
executions_total{language="python",status="completed"} 1234
executions_total{language="javascript",status="completed"} 567

# HELP execution_duration_ms Execution duration in milliseconds
# TYPE execution_duration_ms histogram
execution_duration_ms_bucket{language="python",le="100"} 450
execution_duration_ms_bucket{language="python",le="500"} 890
execution_duration_ms_bucket{language="python",le="1000"} 1150
execution_duration_ms_bucket{language="python",le="+Inf"} 1234

# HELP queue_size Current queue size
# TYPE queue_size gauge
queue_size{state="waiting"} 5
queue_size{state="active"} 2
```

---

### Execution States

```
QUEUED ────> RUNNING ────┬────> COMPLETED
                         ├────> FAILED
                         └────> TIMEOUT
```

| State       | Description                                   | Terminal State |
| ----------- | --------------------------------------------- | -------------- |
| `QUEUED`    | Job added to queue, waiting for worker        | No             |
| `RUNNING`   | Worker picked up job, execution in progress   | No             |
| `COMPLETED` | Code executed successfully, output captured   | Yes            |
| `FAILED`    | Execution error (syntax, runtime, validation) | Yes            |
| `TIMEOUT`   | Execution exceeded 10-second limit            | Yes            |

---

### Rate Limiting

**Limits:**

- **10 requests per 10 seconds** per IP address
- Applies to all endpoints except `/health/*`

**Response when rate limited:**

`429 Too Many Requests`

```json
{
  "error": "Too many requests, please try again later"
}
```

**Headers:**

- `X-RateLimit-Limit: 10`
- `X-RateLimit-Remaining: 0`
- `X-RateLimit-Reset: 1643456789`
- `Retry-After: 10`

---

### Security Constraints

**Code Sanitization:**

The system blocks dangerous operations before execution:

**Python:**

- `import os`, `import subprocess`, `import sys`
- `eval()`, `exec()`, `compile()`
- `open()`, `file()`, `__import__()`

**JavaScript:**

- `require('fs')`, `require('child_process')`, `require('net')`
- `eval()`, `Function()`
- `process.exit()`

**Java:**

- `Runtime.getRuntime()`, `ProcessBuilder`
- `System.exit()`, `java.io.File`
- `java.net.Socket`

**Response when dangerous code detected:**

`400 Bad Request`

```json
{
  "error": "Code validation failed: Dangerous operation detected: import os"
}
```

**Resource Limits:**

- **Time:** 10 seconds maximum
- **Memory:** 256MB maximum
- **CPU:** 50% of single core
- **Output:** 1MB maximum (stdout + stderr)
- **Code size:** 10KB maximum

---

### Error Response Format

All error responses follow consistent structure:

```json
{
  "error": "Human-readable error message",
  "details": "Optional additional context"
}
```

**HTTP Status Codes:**

- `200 OK` - Success
- `201 Created` - Resource created
- `202 Accepted` - Async request accepted
- `400 Bad Request` - Validation error
- `404 Not Found` - Resource not found
- `409 Conflict` - Idempotency conflict
- `429 Too Many Requests` - Rate limit exceeded
- `500 Internal Server Error` - Server error
- `503 Service Unavailable` - Service degraded

## 🔒 Security Features

                                      │ Job Queue
                                      ↓
                             ┌──────────────────┐
                             │  WORKER PROCESS  │
                             │  1. Pull Job     │
                             │  2. Validate     │
                             │  3. Execute      │
                             │  4. Update DB    │
                             └────────┬─────────┘
                                      │ Docker API
                                      ↓
                             ┌──────────────────┐
                             │ DOCKER CONTAINER │
                             │  - Python/JS/Java│
                             │  - 10s timeout   │
                             │  - 256MB memory  │
                             │  - No network    │
                             └──────────────────┘

```

> **📘 For detailed architecture, request flows, and data models, see [DESIGN.md](DESIGN.md)**

### Request Flow

#### 1. Code Session Creation

```

Client → POST /code-sessions → SessionController
→ SessionService.createSession()
→ PostgreSQL (save session)
→ Return session_id

```

#### 2. Autosave Behavior

```

Client → PATCH /code-sessions/:id → SessionController
→ SessionService.updateSession()
→ Redis (immediate cache write <50ms)
→ PostgreSQL (debounced write after 5s)
→ Return success

```

#### 3. Code Execution Request (Non-blocking)

```

Client → POST /code-sessions/:id/run → ExecutionController
→ Check idempotency key (Redis)
→ Sanitizer.validateCode() (dangerous operations)
→ PostgreSQL (create execution: QUEUED)
→ Queue.add() (push to Redis queue)
→ Return execution_id immediately (<500ms) ✅

```

#### 4. Background Execution

```

Worker → Queue.process()
→ Update: RUNNING
→ DockerService.executeCode()
→ Create container (python:3.11-slim / node:18-slim / openjdk:17-slim)
→ Execute with limits (10s timeout, 256MB memory)
→ Capture stdout/stderr
→ Cleanup container
→ Update: COMPLETED/FAILED/TIMEOUT
→ Save results to PostgreSQL

```

#### 5. Result Polling

```

Client → GET /executions/:id (polling every 1-2s)
→ ExecutionService.getExecution()
→ Return status + output when COMPLETED

```

> **📘 For detailed sequence diagrams and flow charts, see [DESIGN.md](DESIGN.md)**

### Execution Lifecycle

```

QUEUED ────┬────> RUNNING ────┬────> COMPLETED ✅
│ │
│ ├────> FAILED ❌
│ │
│ └────> TIMEOUT ⏱️
│
└────> FAILED (validation error)

```

**Key Features:**

- ⚡ **Non-blocking:** API responds in <500ms
- 🔄 **Async Queue:** BullMQ handles background execution
- 🔁 **Retry Logic:** 3 automatic retries for transient failures
- 🔒 **Idempotency:** Prevent duplicate executions
- 📊 **State Tracking:** Real-time status updates

## 🔒 Security Features

- **Code Sanitization** - Blocks dangerous operations (file I/O, network, subprocess)
- **Resource Limits** - CPU, memory, and time constraints
- **Network Isolation** - Containers have no network access
- **Rate Limiting** - Per-user and per-IP limits
- **Input Validation** - Strict request validation
- **Read-only Filesystem** - Prevents file tampering

## 📊 Monitoring & Observability

### Metrics Available (Prometheus Format)

Access metrics at: `http://localhost:3000/api/metrics`

#### Execution Metrics

**executions_total** - Counter

- Total number of code executions
- Labels: `language` (python|javascript|java), `status` (completed|failed|timeout)

```

executions_total{language="python",status="completed"} 1234
executions_total{language="python",status="failed"} 45
executions_total{language="python",status="timeout"} 3

```

**execution_duration_ms** - Histogram

- Execution duration in milliseconds
- Labels: `language`
- Buckets: 100, 500, 1000, 5000, 10000, +Inf

```

execution_duration_ms_bucket{language="python",le="100"} 450
execution_duration_ms_bucket{language="python",le="500"} 890
execution_duration_ms_sum{language="python"} 123456
execution_duration_ms_count{language="python"} 1234

```

#### Queue Metrics

**queue_size** - Gauge

- Current queue size by state
- Labels: `state` (waiting|active|completed|failed)

```

queue_size{state="waiting"} 5
queue_size{state="active"} 2
queue_size{state="completed"} 1234
queue_size{state="failed"} 8

```

#### API Metrics

**api_request_total** - Counter

- Total API requests
- Labels: `method` (GET|POST|PATCH), `route`, `status_code`

```

api_request_total{method="POST",route="/api/code-sessions/:id/run",status_code="202"} 567
api_request_total{method="GET",route="/api/executions/:id",status_code="200"} 1890

```

**api_request_duration_ms** - Histogram

- API response times in milliseconds
- Labels: `method`, `route`
- Buckets: 10, 50, 100, 500, 1000, +Inf

```

api_request_duration_ms_bucket{method="POST",route="/api/code-sessions",le="50"} 890
api_request_duration_ms_sum{method="POST",route="/api/code-sessions"} 34567

````

### Logging

**Log Format:** JSON structured logs with Winston

**Log Levels:**

- `error` - Errors and exceptions
- `warn` - Warnings and degraded states
- `info` - Important events (execution lifecycle, API requests)
- `debug` - Detailed debugging information
- `http` - HTTP request logs

**Sample Log Entry:**

```json
{
  "level": "info",
  "message": "Execution completed",
  "timestamp": "2026-01-22T10:40:01.234Z",
  "execution_id": "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  "language": "python",
  "status": "COMPLETED",
  "execution_time_ms": 145
}
````

**Log Rotation:**

- Daily rotation
- Max file size: 20MB
- Retention: 14 days

### Health Check Details

**Health Check Endpoint:** `GET /api/health`

Checks:

- ✅ **Database:** PostgreSQL connection + query test
- ✅ **Redis:** Connection + ping test
- ✅ **Queue:** BullMQ queue stats (waiting, active, failed jobs)
- ✅ **Docker:** Docker daemon connectivity

**Response Times:**

- Target: <100ms
- Degraded: 100-500ms
- Unhealthy: >500ms or timeout

## 🧪 Testing

### Test Suite: 290+ Test Cases

```bash
# Run all tests
npm test

# Run with coverage (80%+ target)
npm run test:coverage

# Watch mode (development)
npm run test:watch

# Run specific categories
npm run test:unit          # Unit tests (utils + services)
npm run test:integration   # Integration E2E tests
npm run test:controllers   # API controller tests
npm run test:workers       # Worker tests

# CI/CD mode
npm run test:ci
```

### Test Coverage

- ✅ **Code Sanitization** - 75 tests (security validation)
- ✅ **Docker Service** - 40 tests (execution errors)
- ✅ **Session Service** - 35 tests (CRUD operations)
- ✅ **Execution Worker** - 50 tests (queue processing)
- ✅ **API Controllers** - 75 tests (endpoint validation)
- ✅ **Integration** - 15 tests (E2E flows)

**See [TESTING.md](TESTING.md) for detailed test documentation.**

### 🌐 API Testing Options

Project hỗ trợ **4 cách test API** - tất cả trong folder [`api-testing/`](api-testing/):

```
api-testing/
├── GUIDE.md                     # 📖 Complete testing guide (START HERE)
├── postman-collection.json      # 📮 Postman collection (20+ requests)
├── rest-client.http             # 🔌 VSCode REST Client
└── curl-examples.sh             # 🔧 Shell script automation
```

#### Quick Start

| Method                | Command                                   | Use Case                           |
| --------------------- | ----------------------------------------- | ---------------------------------- |
| **Postman**           | Import `postman-collection.json`          | Manual testing, team collaboration |
| **REST Client**       | Open `rest-client.http` in VSCode         | Quick dev testing                  |
| **cURL**              | `bash api-testing/curl-examples.sh`       | Terminal, automation               |
| **Integration Tests** | `npm test -- api-assignment-requirements` | CI/CD, regression                  |

📚 **Complete guide:** [`api-testing/GUIDE.md`](api-testing/GUIDE.md) - All methods, examples, troubleshooting

## 📁 Project Structure

```
e:\edtronaut-assignment-swe\
├── src/
│   ├── config/                    # Configuration management
│   │   ├── constants.ts           # System constants & limits
│   │   ├── database.ts            # Database connection config
│   │   ├── prisma.ts              # Prisma client setup
│   │   ├── redis.ts               # Redis connection & queue
│   │   └── index.ts               # Central config export
│   │
│   ├── types/                     # TypeScript types & interfaces
│   │   ├── index.ts               # Common types (SessionStatus, ExecutionStatus)
│   │   └── errors.ts              # Custom error classes
│   │
│   ├── models/                    # Database models (Prisma-generated)
│   │   ├── CodeSession.ts         # Code session entity
│   │   └── Execution.ts           # Execution entity
│   │
│   ├── repositories/              # Data access layer (Repository pattern)
│   │   ├── SessionRepository.ts   # Session CRUD operations
│   │   └── ExecutionRepository.ts # Execution CRUD operations
│   │
│   ├── services/                  # Business logic layer
│   │   ├── sessionService.ts      # Session management logic
│   │   ├── executionService.ts    # Execution orchestration
│   │   ├── queueService.ts        # BullMQ queue abstraction
│   │   └── dockerService.ts       # Docker container management
│   │
│   ├── workers/                   # Background job processors
│   │   └── executionWorker.ts     # Code execution worker
│   │
│   ├── controllers/               # HTTP request handlers
│   │   ├── sessionController.ts   # Session API endpoints
│   │   └── executionController.ts # Execution API endpoints
│   │
│   ├── routes/                    # Express route definitions
│   │   ├── sessions.ts            # Session routes
│   │   ├── executions.ts          # Execution routes
│   │   ├── health.ts              # Health check routes
│   │   └── index.ts               # Route aggregator
│   │
│   ├── middlewares/               # Express middlewares
│   │   ├── validator.ts           # Request validation (Joi)
│   │   ├── rateLimiter.ts         # Rate limiting
│   │   ├── errorHandler.ts        # Error handling
│   │   ├── logger.ts              # HTTP logging
│   │   └── asyncHandler.ts        # Async error wrapper
│   │
│   ├── utils/                     # Utility functions
│   │   ├── sanitizer.ts           # Code security validation
│   │   ├── logger.ts              # Winston logger setup
│   │   ├── metrics.ts             # Prometheus metrics
│   │   └── helpers.ts             # Common helper functions
│   │
│   ├── __tests__/                 # Test suites (290+ tests)
│   │   ├── setup.ts               # Jest test setup
│   │   ├── controllers/           # API controller tests
│   │   │   ├── sessionController.test.ts (45 tests)
│   │   │   └── executionController.test.ts (30 tests)
│   │   ├── services/              # Service layer tests
│   │   │   ├── sessionService.test.ts (35 tests)
│   │   │   └── dockerService.test.ts (40 tests)
│   │   ├── workers/               # Worker tests
│   │   │   └── executionWorker.test.ts (50 tests)
│   │   ├── utils/                 # Utility tests
│   │   │   └── sanitizer.test.ts (75 tests)
│   │   └── integration/           # E2E integration tests
│   │       └── e2e.test.ts (15 tests)
│   │
│   ├── app.ts                     # Express app setup
│   ├── server.ts                  # HTTP server entry point
│   └── worker.ts                  # Worker process entry point
│
├── prisma/
│   └── schema.prisma              # Prisma schema definition
│
├── database/
│   ├── init.sql                   # Database initialization
│   └── migrations/                # SQL migration files
│       ├── 001_create_sessions.sql
│       └── 002_create_executions.sql
│
├── api-testing/                   # API testing tools
│   ├── GUIDE.md                   # Complete testing guide
│   ├── postman-collection.json    # Postman collection
│   ├── rest-client.http           # VSCode REST Client
│   └── curl-examples.sh           # Shell script examples
│
├── backup-docs/                   # Additional documentation
│   ├── ASSIGNMENT-COMPLETION-REPORT.md
│   ├── TEST-COMPLETION-SUMMARY.md
│   ├── TESTING.md
│   └── TESTS-QUICKSTART.md
│
├── docker-compose.yml             # Docker Compose (development)
├── docker-compose.dev.yml         # Docker Compose (extended)
├── Dockerfile                     # Application container image
├── docker-entrypoint.sh           # Container startup script
│
├── package.json                   # NPM dependencies & scripts
├── tsconfig.json                  # TypeScript configuration
├── jest.config.js                 # Jest test configuration
├── prisma.config.ts               # Prisma configuration
│
├── .env.example                   # Environment variables template
├── .gitignore                     # Git ignore rules
├── README.md                      # This file
└── DESIGN.md                      # Detailed design documentation
```

### Key Directory Purposes

| Directory           | Purpose                   | Key Files                               |
| ------------------- | ------------------------- | --------------------------------------- |
| `src/config/`       | Centralized configuration | Database, Redis, constants              |
| `src/repositories/` | Data access abstraction   | DB queries, CRUD operations             |
| `src/services/`     | Business logic            | Session mgmt, execution orchestration   |
| `src/controllers/`  | HTTP handlers             | Request validation, response formatting |
| `src/workers/`      | Background jobs           | Code execution processing               |
| `src/middlewares/`  | Express middlewares       | Validation, rate limiting, logging      |
| `src/utils/`        | Shared utilities          | Sanitizer, logger, metrics              |
| `src/__tests__/`    | Test suites               | 290+ tests, 80%+ coverage               |
| `api-testing/`      | API testing tools         | Postman, cURL, REST Client              |
| `prisma/`           | Database schema           | Prisma ORM configuration                |

## 🔧 Development

### Local Development (without Docker)

```bash
# Start PostgreSQL and Redis
docker-compose up postgres redis

# Run API server
npm run dev

# Run worker (in another terminal)
npm run worker
```

### Environment Variables

See `.env.example` for all available configuration options.

## 🚀 Deployment

### Production Build

```bash
npm run build
npm start
```

### Docker Production

```bash
docker-compose -f docker-compose.prod.yml up
```

## 📝 Design Decisions & Trade-offs

### 1. Technology Stack Choices

#### ✅ Node.js + TypeScript + Express

**Why:**

- Excellent async/await support for non-blocking operations
- Rich ecosystem (BullMQ, Prisma, Docker SDK)
- TypeScript provides type safety and better IDE support
- Fast development iteration

**Trade-offs:**

- Single-threaded (mitigated by worker pool architecture)
- Memory footprint per container higher than Go/Rust
- Not as performant as compiled languages for CPU-intensive tasks

#### ✅ BullMQ (Redis-based Queue)

**Why:**

- Reliable job processing with automatic retries
- Built-in monitoring and progress tracking
- Excellent TypeScript support
- Persistence through Redis AOF/RDB
- Active development and mature ecosystem

**Trade-offs:**

- Requires Redis (additional infrastructure)
- Not as feature-rich as RabbitMQ/Kafka for complex routing
- Limited to single Redis instance without clustering

**Alternatives Considered:**

- **RabbitMQ:** More features but heavier, complex setup
- **AWS SQS:** Cloud-dependent, higher latency
- **Database polling:** Simpler but less efficient, no real-time events

#### ✅ PostgreSQL

**Why:**

- ACID compliance ensures data consistency
- Complex queries for analytics (execution history, user stats)
- JSON/JSONB support for flexible metadata storage
- Battle-tested reliability and performance
- Excellent Prisma ORM integration

**Trade-offs:**

- Heavier than SQLite for local development
- Requires separate process/container
- More complex backup/recovery than document databases

**Alternatives Considered:**

- **SQLite:** Simpler but limited concurrency
- **MongoDB:** Flexible schema but no ACID guarantees
- **Redis only:** Fast but no complex queries or ACID

#### ✅ Docker for Code Execution

**Why:**

- Strong isolation between executions (security)
- Precise resource control (CPU, memory, time limits)
- Easy to add new language support (just new images)
- Industry standard for containerization

**Trade-offs:**

- Startup overhead (100-200ms per container)
- Requires Docker daemon on host
- Higher memory usage than native execution
- Complex orchestration at scale

**Alternatives Considered:**

- **Kubernetes Jobs:** Better for production scale but overkill for assignment
- **VM-based:** Stronger isolation but much slower (seconds)
- **Sandboxing libraries (vm2, isolated-vm):** Faster but weaker isolation
- **Remote execution APIs (Judge0, Piston):** External dependency, cost

### 2. Architectural Decisions

#### ✅ Queue-Based Asynchronous Execution

**Why:**

- **Non-blocking:** API responds in <500ms (requirement met)
- **Scalability:** Handle 5-10+ concurrent executions
- **Reliability:** Automatic retries for transient failures
- **Resource management:** Control execution parallelism

**Trade-offs:**

- Complexity: Need separate worker process
- Eventual consistency: Results not immediate
- Requires polling or WebSocket for real-time updates

#### ✅ Autosave with Dual-Layer Write

**Strategy:**

1. Immediate Redis write (cache)
2. Debounced PostgreSQL write (5-second delay)

**Why:**

- Fast response times (<50ms)
- Reduced database load (fewer writes)
- Redis acts as cache + queue

**Trade-offs:**

- Potential data loss if Redis crashes before DB write
- Slight complexity in sync logic
- Need to handle edge cases (session deleted before DB write)

#### ✅ Security-First Code Sanitization

**Approach:**

- Pre-execution validation (block dangerous imports/operations)
- Resource limits (time: 10s, memory: 256MB, CPU: 50%)
- Network isolation (containers have no internet access)
- Read-only filesystem

**Why:**

- Prevent malicious code execution
- Protect host system
- Fair resource allocation

**Trade-offs:**

- False positives (legitimate code blocked)
- Maintenance burden (update rules for new attacks)
- Some overhead in validation time

### 3. What This System Optimizes For

| Dimension       | Priority   | Implementation                                                                                          |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------- |
| **Reliability** | ⭐⭐⭐⭐⭐ | - Retries (3 attempts)<br>- ACID database<br>- Idempotency support<br>- Graceful error handling         |
| **Security**    | ⭐⭐⭐⭐⭐ | - Code sanitization<br>- Container isolation<br>- Resource limits<br>- No network access                |
| **Performance** | ⭐⭐⭐⭐   | - Non-blocking API (<500ms)<br>- Redis caching<br>- Docker image caching<br>- Parallel worker execution |
| **Simplicity**  | ⭐⭐⭐     | - Clear separation of concerns<br>- Standard tech stack<br>- Well-documented<br>- Easy local setup      |
| **Cost**        | ⭐⭐⭐     | - Efficient resource usage<br>- Docker cleanup<br>- No cloud dependencies                               |

### 4. Production Readiness Gaps

**What's NOT Production-Ready:**

1. **Scalability Limitations**
   - Single Redis instance (no clustering)
   - No load balancing configuration
   - Fixed worker count (not auto-scaling)
   - Docker on single host (not Kubernetes)

2. **Security Enhancements Needed**
   - No authentication/authorization (assumes trusted API)
   - No rate limiting per user (only per IP)
   - No audit logging for compliance
   - Container escape vulnerabilities not fully mitigated

3. **Observability Gaps**
   - No distributed tracing (OpenTelemetry)
   - Basic metrics only (need more detailed SLIs)
   - No alerting rules configured
   - No log aggregation (ELK/Datadog)

4. **Reliability Improvements**
   - No circuit breakers for Docker daemon
   - No database connection pooling configuration
   - No backup/restore automation
   - No disaster recovery plan

5. **Feature Completeness**
   - No real-time output streaming (WebSocket)
   - No test case validation support
   - No code quality scoring
   - No collaborative editing

### 5. Trade-off Summary

| Decision         | Optimized For                     | Trade-off                        |
| ---------------- | --------------------------------- | -------------------------------- |
| Async queue      | Non-blocking, scalability         | Complexity, eventual consistency |
| Docker isolation | Security, multi-language          | Startup overhead, resource usage |
| PostgreSQL       | Data consistency, complex queries | Setup complexity vs SQLite       |
| Redis + DB       | Fast reads, reliability           | Data sync complexity             |
| TypeScript       | Type safety, maintainability      | Build step, slower than native   |
| Pre-validation   | Security, fail-fast               | False positives, maintenance     |

## 🔄 Scalability Considerations

### Current System Capacity

With single-host deployment:

- **API throughput:** 100-200 req/s (limited by Node.js event loop)
- **Concurrent executions:** 5-10 (limited by Docker resources)
- **Queue size:** 10,000+ jobs (Redis capacity)
- **Database:** 1,000+ sessions/hour (PostgreSQL write capacity)

### Horizontal Scaling Strategy

#### 1. Scale API Servers

```bash
# Multiple API instances behind load balancer
docker-compose up --scale api=3
```

- **Bottleneck:** Redis rate limiter (shared state)
- **Solution:** Redis Cluster or distributed rate limiting

#### 2. Scale Workers

```bash
# Add more worker processes
docker-compose up --scale worker=5
```

- **Bottleneck:** Docker host resources
- **Solution:** Distributed Docker hosts or Kubernetes

#### 3. Scale Redis

- **Single instance limit:** ~50k ops/s
- **Solution:** Redis Cluster with sharding
- **Trade-off:** Complexity, no transactions across shards

#### 4. Scale PostgreSQL

- **Current:** Single primary
- **Read scaling:** Add read replicas for GET requests
- **Write scaling:** Partition by user_id or time range
- **Trade-off:** Replication lag, complex migrations

### Potential Bottlenecks & Mitigation

| Bottleneck          | Symptom                   | Mitigation Strategy                                                   |
| ------------------- | ------------------------- | --------------------------------------------------------------------- |
| **Docker daemon**   | Slow container creation   | - Image pre-warming<br>- Container pooling<br>- Multiple Docker hosts |
| **Queue backlog**   | Growing QUEUED executions | - Add more workers<br>- Priority queues<br>- Circuit breaker          |
| **Database writes** | Slow autosave updates     | - Batch writes<br>- Write-through cache<br>- Connection pooling       |
| **Redis memory**    | Queue size limit          | - Increase memory<br>- Job TTL/expiration<br>- Dead letter cleanup    |
| **API event loop**  | High response times       | - Scale API instances<br>- Offload to workers<br>- Response caching   |

### High Concurrency Handling

**Tested Scenarios:**

- ✅ 5-10 parallel code executions
- ✅ 100+ sessions with rapid autosave
- ✅ Queue processing under load

**Architecture Benefits:**

- Queue decouples API from execution (backpressure protection)
- Worker pool limits concurrent Docker containers
- Rate limiting prevents abuse (10 req/10s per IP)
- Idempotency prevents duplicate executions

## ⚠️ What Would Be Improved With More Time

### High Priority (Production-Critical)

1. **Real-time Output Streaming**
   - **Current:** Polling-based result retrieval
   - **Improvement:** WebSocket connection for live stdout/stderr
   - **Benefit:** Better UX, no polling overhead
   - **Effort:** 2-3 days

2. **Enhanced Security**
   - **Current:** Basic code sanitization
   - **Improvement:**
     - Seccomp profiles for syscall filtering
     - AppArmor/SELinux policies
     - More sophisticated pattern matching for dangerous code
   - **Benefit:** Stronger security guarantees
   - **Effort:** 1 week

3. **Observability & Monitoring**
   - **Current:** Basic Prometheus metrics
   - **Improvement:**
     - Distributed tracing (Jaeger/Tempo)
     - Structured logging with correlation IDs
     - Alerting rules (Prometheus AlertManager)
     - Dashboard templates (Grafana)
   - **Benefit:** Faster debugging, proactive issue detection
   - **Effort:** 3-4 days

4. **Kubernetes Deployment**
   - **Current:** Docker Compose (single host)
   - **Improvement:**
     - Helm charts for K8s
     - Auto-scaling policies (HPA)
     - Pod security policies
     - Service mesh (Istio) for observability
   - **Benefit:** Production-grade orchestration
   - **Effort:** 1 week

### Medium Priority (Feature Enhancements)

5. **Test Case Validation**
   - **Current:** Only code execution
   - **Improvement:** Support test cases with expected output matching
   - **Benefit:** Automated grading for Job Simulations
   - **Effort:** 2-3 days

6. **Code Quality Scoring**
   - **Current:** No code analysis
   - **Improvement:**
     - Linting (ESLint, Pylint, Checkstyle)
     - Complexity metrics (cyclomatic complexity)
     - Best practice scoring
   - **Benefit:** Educational feedback for learners
   - **Effort:** 3-4 days

7. **More Language Support**
   - **Current:** Python, JavaScript, Java
   - **Improvement:** C++, Go, Ruby, PHP, Rust, TypeScript
   - **Benefit:** Support more technical roles
   - **Effort:** 1-2 days per language

8. **Authentication & Authorization**
   - **Current:** Assumes trusted API
   - **Improvement:**
     - JWT-based auth
     - Role-based access control (RBAC)
     - API key management
   - **Benefit:** Multi-tenant support, security
   - **Effort:** 3-4 days

### Low Priority (Nice-to-Have)

9. **Collaborative Editing**
   - **Current:** Single-user sessions
   - **Improvement:** Real-time multi-user code editing (Operational Transform/CRDT)
   - **Benefit:** Pair programming scenarios
   - **Effort:** 2 weeks

10. **AI-Powered Hints**
    - **Current:** No assistance
    - **Improvement:** Integrate LLM for code suggestions, error explanations
    - **Benefit:** Enhanced learning experience
    - **Effort:** 1 week

11. **Execution Replay**
    - **Current:** Results stored but not replayable
    - **Improvement:** Record execution steps for debugging replay
    - **Benefit:** Better debugging experience
    - **Effort:** 3-4 days

12. **Cost Optimization**
    - **Current:** No resource usage tracking
    - **Improvement:**
      - Per-user resource quotas
      - Execution cost estimation
      - Container pooling (warm containers)
    - **Benefit:** Reduced infrastructure costs
    - **Effort:** 1 week

### Infrastructure Improvements

13. **Database Optimizations**
    - Index tuning for common queries
    - Partitioning for time-series data
    - Materialized views for analytics

14. **Caching Strategy**
    - CDN for static assets
    - API response caching (Redis)
    - Docker image caching optimization

15. **CI/CD Pipeline**
    - Automated testing on PR
    - Staging environment
    - Blue-green deployment
    - Automated rollback on failure

### Estimated Total for Production Readiness

**Timeline:** 4-6 weeks  
**Priority Order:** Security → Observability → Kubernetes → Features

## 📄 Documentation & References

### Core Documentation

- **[README.md](README.md)** - Main documentation (this file)
  - Assignment context & problem statement
  - Setup instructions & quick start
  - Architecture overview & design decisions
  - API documentation with examples
  - Testing guide & coverage report
  - Scalability & production readiness
- **[DESIGN.md](DESIGN.md)** - Detailed technical design
  - Architecture deep dive
  - Data model & database schema
  - Queue system design
  - Reliability & failure handling
  - Security considerations
- **[api-testing/GUIDE.md](api-testing/GUIDE.md)** - API testing guide
  - Postman collection usage
  - VSCode REST Client setup
  - cURL script examples
  - Integration test examples

### External Resources

**Tech Stack Documentation:**

- [Express.js](https://expressjs.com/) - Web framework
- [BullMQ](https://docs.bullmq.io/) - Queue system
- [Docker SDK for Node.js](https://github.com/apocas/dockerode) - Docker API client
- [Prisma](https://www.prisma.io/docs) - Database ORM
- [Redis](https://redis.io/docs/) - Caching & queue storage
- [PostgreSQL](https://www.postgresql.org/docs/) - Database
- [Jest](https://jestjs.io/docs/getting-started) - Testing framework

**Assignment Context:**

- **Edtronaut Homepage:** https://edtronaut.ai/
- **Job Simulations Platform:** https://job-simulations.edtronaut.ai/ed
- **CV PowerUp:** https://edtronaut.ai/cv-powerup

## 📄 License

MIT

## 👥 Author & Submission

- **Đinh Như Khải** - [@dinhkhaidev](https://github.com/dinhkhaidev)

**Assignment:** SWE Intern - Backend Take-home Assignment  
**Role:** Software Engineering Intern - Backend  
**Product:** AI-enabled Job Simulation Platform - Live Code Execution Feature

**Repository:** This is a public repository for the take-home assignment

## 🙏 Acknowledgments

### Technologies Used

- **Express.js** - Fast, unopinionated web framework
- **BullMQ** - Premium message queue built on Redis
- **Docker** - Containerization platform for isolation
- **PostgreSQL** - Robust relational database
- **Redis** - In-memory data structure store
- **Prisma** - Next-generation ORM for TypeScript
- **Jest** - Delightful JavaScript testing framework
- **Winston** - Versatile logging library
- **Joi** - Schema validation library

### Design Inspirations

- **Judge0** - Online code execution system architecture
- **LeetCode** - Code execution and testing patterns
- **Piston** - High-performance code execution engine
- **GitHub Actions** - CI/CD job queue design

---

**Built with ❤️ for Edtronaut's AI-enabled Job Simulation Platform**
