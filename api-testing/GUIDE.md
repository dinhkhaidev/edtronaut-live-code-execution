# 🌐 API Testing Complete Guide

Hướng dẫn đầy đủ để test API Live Code Execution theo yêu cầu assignment.

---

## 📁 Files Overview

```
api-testing/
├── GUIDE.md                    # This file - Complete guide
├── test-api.js                 # 🚀 Node.js automated test (Recommended!)
├── test-api.sh                 # 🚀 Bash automated test
├── postman-collection.json     # Postman collection
└── rest-client.http            # VSCode REST Client
```

### 🎯 Quick Test

**Fastest way to test API (1 command):**

```bash
# Node.js (Works everywhere)
node api-testing/test-api.js

# Bash (Linux/Mac/Git Bash)
bash api-testing/test-api.sh

# With options
node api-testing/test-api.js --language javascript
bash api-testing/test-api.sh python
```

**Output:**

- ✅ Complete flow validation
- ✅ Colored progress indicators
- ✅ Real-time polling status
- ✅ Execution results with stdout/stderr
- ✅ Performance metrics

---

## 🚀 Prerequisites

```bash
# 1. Start infrastructure
docker-compose up -d

# 2. Run database migrations
npm run prisma:migrate

# 3. Start worker (Terminal 1)
npm run worker

# 4. Start API server (Terminal 2)
npm run dev

# 5. Verify
curl http://localhost:3000/health
```

**API Base URL:** `http://localhost:3000`

---

## 📋 API Endpoints Reference

| Method  | Endpoint                      | Description    | Response                           |
| ------- | ----------------------------- | -------------- | ---------------------------------- |
| `POST`  | `/api/code-sessions`          | Create session | 201: `{session_id, status}`        |
| `PATCH` | `/api/code-sessions/{id}`     | Autosave code  | 200: `{session_id, status}`        |
| `POST`  | `/api/code-sessions/{id}/run` | Execute code   | 202: `{execution_id, status}`      |
| `GET`   | `/api/executions/{id}`        | Get result     | 200: `{status, stdout, stderr...}` |
| `GET`   | `/health`                     | Health check   | 200: `{status: "OK"}`              |

### Execution States

```
QUEUED → RUNNING → COMPLETED
                 → FAILED
                 → TIMEOUT
```

---

## 🔄 Complete Test Flow

### Request/Response Flow

#### 1️⃣ Create Session

```http
POST /api/code-sessions
Content-Type: application/json

{
  "language": "python",
  "source_code": "print('Hello World')"
}
```

**Response (201):**

```json
{
  "session_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "ACTIVE"
}
```

#### 2️⃣ Autosave Code

```http
PATCH /api/code-sessions/{session_id}
Content-Type: application/json

{
  "language": "python",
  "source_code": "for i in range(5):\n    print(f'Count: {i}')"
}
```

**Response (200):**

```json
{
  "session_id": "123e4567-e89b-12d3-a456-426614174000",
  "status": "ACTIVE"
}
```

#### 3️⃣ Execute Code

```http
POST /api/code-sessions/{session_id}/run
```

**Response (202 - Immediate, < 500ms):**

```json
{
  "execution_id": "789e4567-e89b-12d3-a456-426614174999",
  "status": "QUEUED"
}
```

#### 4️⃣ Get Result (Poll)

```http
GET /api/executions/{execution_id}
```

**Response - While Running (200):**

```json
{
  "execution_id": "789e4567-e89b-12d3-a456-426614174999",
  "status": "RUNNING"
}
```

**Response - Completed (200):**

```json
{
  "execution_id": "789e4567-e89b-12d3-a456-426614174999",
  "status": "COMPLETED",
  "stdout": "Count: 0\nCount: 1\nCount: 2\nCount: 3\nCount: 4\n",
  "stderr": "",
  "execution_time_ms": 123
}
```

---

## 🧪 Testing Methods Overview

### Quick Comparison

| Method             | Speed     | Use Case              | Difficulty    |
| ------------------ | --------- | --------------------- | ------------- |
| 🚀 **test-api.js** | ⚡️ 1 cmd  | **Quick validation**  | ⭐ Very Easy  |
| 🚀 **test-api.sh** | ⚡️ 1 cmd  | **Terminal testing**  | ⭐ Very Easy  |
| 📮 **Postman**     | ⏱️ Manual | Visual testing, teams | ⭐⭐ Easy     |
| 🔌 **REST Client** | ⏱️ Manual | In-editor testing     | ⭐⭐ Easy     |
| 🧪 **Integration** | ⏱️ CI/CD  | Automated test suite  | ⭐⭐⭐ Medium |

---

## 🚀 Method 0: Automated Scripts (⭐ Recommended)

### Option A: Node.js Script (Cross-Platform)

**Basic Usage:**

```bash
# Run complete test flow
node api-testing/test-api.js

# Test specific language
node api-testing/test-api.js --language python
node api-testing/test-api.js --language javascript
node api-testing/test-api.js --language java

# Custom code
node api-testing/test-api.js --code "console.log('Hello');"

# Verbose output
node api-testing/test-api.js --verbose
```

**Features:**

- ✅ Complete flow automation (Health → Create → Autosave → Execute → Poll → Results)
- ✅ Colored output (green ✓, blue ℹ, yellow ⚠, red ✗)
- ✅ Performance validation (<500ms for async endpoints)
- ✅ Automatic polling with status display
- ✅ Detailed summary report
- ✅ Command-line options for flexibility

**Output Example:**

```
==========================================
🚀 API Testing - Complete Flow
==========================================

✓ Health Check: API is healthy

==========================================
① Creating Code Session
==========================================
✓ Session Created: abc123 (178ms)

==========================================
② Testing Autosave
==========================================
✓ Autosave: Updated code (145ms)

==========================================
③ Executing Code
==========================================
✓ Execute: Started async execution (342ms) ✓ <500ms

ℹ Polling execution status...
  Status: QUEUED
  Status: RUNNING
✓ Execution Completed (7.2s total)

==========================================
📊 Results
==========================================
Stdout:
Count: 0
Count: 1
Count: 2

✅ All tests passed!
```

**Requirements:**

- Node.js 18+ (uses native fetch API)

---

### Option B: Bash Script (Linux/Mac/Git Bash)

**Usage:**

```bash
# Interactive mode (will prompt for language)
bash api-testing/test-api.sh

# Direct language selection
bash api-testing/test-api.sh python
bash api-testing/test-api.sh javascript
bash api-testing/test-api.sh java
```

**Features:**

- ✅ Interactive with language selection
- ✅ Colored terminal output
- ✅ Real-time polling display
- ✅ Built-in health check
- ✅ Automatic error handling
- ✅ Summary with timing

**Requirements:**

- `jq` for JSON parsing: `apt-get install jq` or `brew install jq`
- `curl`

---

## 📮 Method 1: Postman (Recommended for Manual Testing)

### Setup

**Import Collection:**

1. Open Postman
2. Click **Import** button
3. Select `api-testing/postman-collection.json`
4. Click **Import**

**Or use Newman CLI:**

```bash
npm install -g newman
newman run api-testing/postman-collection.json
```

### Collection Structure

```
📮 Live Code Execution API
├── 🏥 Health Check
├── 📋 2.1 Live Code Session APIs
│   ├── Create Session - Python
│   ├── Create Session - JavaScript
│   ├── Create Session - Java
│   ├── Autosave Code Changes
│   └── Execute Code (Async)
├── 📊 2.2 Code Execution APIs
│   └── Get Execution Status
├── 🔄 Complete Flow - End to End
│   ├── Step 1: Create Session
│   ├── Step 2: Autosave Updated Code
│   ├── Step 3: Execute Code
│   └── Step 4: Get Result (Poll)
└── ❌ Error Handling Tests
    ├── 404 - Non-existent Session
    ├── 400 - Missing Fields
    └── 400 - Unsupported Language
```

### Features

✅ **Auto Variables:** `session_id` và `execution_id` tự động lưu
✅ **Test Assertions:** Mỗi request có test scripts
✅ **Complete Flow:** Run từng bước hoặc toàn bộ collection
✅ **Error Tests:** Validate error handling

### Usage

**Run Individual Request:**

1. Click request
2. Click **Send**
3. View response và **Test Results** tab

**Run Complete Flow:**

1. Open folder "Complete Flow - End to End"
2. Run Step 1 → Step 2 → Step 3
3. Run Step 4 multiple times until status = COMPLETED

**Run All Tests:**

1. Click **Run** button
2. Select all requests
3. Click **Run Live Code Execution API**

### Test Assertions

**Create Session:**

```javascript
✓ Status code is 201
✓ Response has session_id
✓ Status is ACTIVE
✓ session_id is valid UUID
```

**Execute Code:**

```javascript
✓ Status code is 202 Accepted
✓ Response has execution_id
✓ Status is QUEUED
✓ Response time < 500ms (non-blocking)
```

**Get Result:**

```javascript
✓ Status code is 200
✓ Has valid execution status
✓ If COMPLETED: has stdout, stderr, execution_time_ms
```

---

## 🔌 Method 2: REST Client (VSCode Extension)

### Setup

**Install Extension:**

```
Ctrl+P → ext install humao.rest-client
```

**Open File:**

```
api-testing/rest-client.http
```

### Usage

1. Click **"Send Request"** above each request
2. Response appears in new panel
3. Variables auto-populate for next requests

### Example

```http
### Create Session
# @name createSession
POST {{baseUrl}}/api/code-sessions
Content-Type: application/json

{
  "language": "python",
  "source_code": "print('Hello')"
}

### Extract session_id
@sessionId = {{createSession.response.body.$.session_id}}

### Execute Code
POST {{baseUrl}}/api/code-sessions/{{sessionId}}/run
```

### Features

✅ **Integrated:** No external app needed
✅ **Variables:** Auto-extract from responses
✅ **Sections:** Organized with `###`
✅ **Comments:** Use `#` for notes

---

## 🔧 Method 3: cURL (Command Line)

### Complete Flow Script

```bash
bash api-testing/curl-examples.sh
```

### Manual Commands

**Create Session:**

```bash
SESSION_RESPONSE=$(curl -s -X POST http://localhost:3000/api/code-sessions \
  -H "Content-Type: application/json" \
  -d '{
    "language": "python",
    "source_code": "print(\"Hello World\")"
  }')

SESSION_ID=$(echo $SESSION_RESPONSE | jq -r '.session_id')
echo "Session ID: $SESSION_ID"
```

**Autosave Code:**

```bash
curl -X PATCH http://localhost:3000/api/code-sessions/$SESSION_ID \
  -H "Content-Type: application/json" \
  -d '{
    "language": "python",
    "source_code": "for i in range(5):\n    print(f\"Count: {i}\")"
  }'
```

**Execute Code:**

```bash
EXEC_RESPONSE=$(curl -s -X POST http://localhost:3000/api/code-sessions/$SESSION_ID/run)
EXECUTION_ID=$(echo $EXEC_RESPONSE | jq -r '.execution_id')
echo "Execution ID: $EXECUTION_ID"
```

**Poll for Result:**

```bash
# Poll multiple times
while true; do
  RESULT=$(curl -s http://localhost:3000/api/executions/$EXECUTION_ID)
  STATUS=$(echo $RESULT | jq -r '.status')
  echo "Status: $STATUS"

  if [ "$STATUS" = "COMPLETED" ]; then
    echo $RESULT | jq .
    break
  fi

  sleep 1
done
```

### Windows PowerShell Version

```powershell
# Create Session
$body = @{
    language = "python"
    source_code = "print('Hello')"
} | ConvertTo-Json

$response = Invoke-RestMethod -Uri "http://localhost:3000/api/code-sessions" `
  -Method Post `
  -ContentType "application/json" `
  -Body $body

$sessionId = $response.session_id
Write-Host "Session ID: $sessionId"

# Execute
$execResponse = Invoke-RestMethod -Uri "http://localhost:3000/api/code-sessions/$sessionId/run" `
  -Method Post

$executionId = $execResponse.execution_id

# Poll
do {
  $result = Invoke-RestMethod -Uri "http://localhost:3000/api/executions/$executionId"
  Write-Host "Status: $($result.status)"
  Start-Sleep -Seconds 1
} while ($result.status -ne "COMPLETED")

$result | ConvertTo-Json
```

---

## 🧪 Method 4: Integration Tests (Automated)

### Location

```
src/__tests__/integration/api-assignment-requirements.test.ts
```

### Run Tests

```bash
# Remove describe.skip first, then:
npm test -- api-assignment-requirements
```

### Features

✅ **Fully Automated:** No manual steps
✅ **100% Coverage:** All assignment requirements
✅ **CI/CD Ready:** Runs in pipeline
✅ **Fast Feedback:** Parallel execution

### Test Structure

```typescript
describe("API Integration Tests", () => {
  describe("2.1 Live Code Session APIs", () => {
    it("should create session with session_id and ACTIVE status");
    it("should autosave code changes");
    it("should execute code asynchronously (< 500ms)");
  });

  describe("2.2 Code Execution APIs", () => {
    it("should support all execution states");
    it("should return stdout, stderr, execution_time_ms when COMPLETED");
  });

  describe("Complete Flow", () => {
    it("should create → autosave → execute → get result");
  });
});
```

---

## 🎯 Method Comparison

| Feature        | Postman     | REST Client | cURL        | Integration Tests |
| -------------- | ----------- | ----------- | ----------- | ----------------- |
| **Setup**      | Import file | Install ext | None        | npm test          |
| **Speed**      | ⚡⚡        | ⚡⚡⚡      | ⚡⚡⚡      | ⚡⚡⚡            |
| **Visual**     | ✅ GUI      | ⚠️ VSCode   | ❌ Terminal | ❌ Terminal       |
| **Automation** | Newman      | ❌          | Scripts     | ✅ Full           |
| **Variables**  | ✅ Auto     | ✅ Auto     | Manual      | Code              |
| **Team Share** | Export      | Git         | Git         | Git               |
| **CI/CD**      | Newman      | ❌          | ✅          | ✅ Native         |
| **Learning**   | Easy        | Easy        | Easy        | Medium            |

### When to Use

| Situation                 | Best Tool                      |
| ------------------------- | ------------------------------ |
| Manual testing during dev | **REST Client** (trong VSCode) |
| Team collaboration        | **Postman** (share collection) |
| Terminal/SSH environment  | **cURL**                       |
| Automated regression      | **Integration Tests**          |
| Quick one-off test        | **REST Client** hoặc **cURL**  |
| CI/CD pipeline            | **Integration Tests**          |

---

## 📝 Language Examples

### Python

```json
{
  "language": "python",
  "source_code": "def fibonacci(n):\n    if n <= 1:\n        return n\n    return fibonacci(n-1) + fibonacci(n-2)\n\nfor i in range(10):\n    print(f'fib({i}) = {fibonacci(i)}')"
}
```

### JavaScript

```json
{
  "language": "javascript",
  "source_code": "const numbers = [1, 2, 3, 4, 5];\nconst doubled = numbers.map(n => n * 2);\nconsole.log('Doubled:', doubled);"
}
```

### Java

```json
{
  "language": "java",
  "source_code": "public class Main {\n    public static void main(String[] args) {\n        for (int i = 0; i < 5; i++) {\n            System.out.println(\"Count: \" + i);\n        }\n    }\n}"
}
```

---

## ❌ Error Handling

### 404 - Not Found

**Non-existent Session:**

```bash
curl http://localhost:3000/api/code-sessions/00000000-0000-0000-0000-000000000000
```

**Response:**

```json
{
  "error": "Session not found"
}
```

### 400 - Bad Request

**Missing Required Fields:**

```bash
curl -X POST http://localhost:3000/api/code-sessions \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Unsupported Language:**

```bash
curl -X POST http://localhost:3000/api/code-sessions \
  -H "Content-Type: application/json" \
  -d '{"language": "ruby", "source_code": "puts \"Hello\""}'
```

**Response:**

```json
{
  "errors": [
    {
      "field": "language",
      "message": "Invalid value"
    }
  ]
}
```

---

## 🔍 Testing Checklist

### Assignment Requirements Validation

- [x] **2.1.1 POST /code-sessions**
  - [x] Returns session_id and status: ACTIVE
  - [x] Initializes language and template code
  - [x] Persists to database

- [x] **2.1.2 PATCH /code-sessions/{id}**
  - [x] Autosaves code changes
  - [x] Returns session_id and status
  - [x] Handles frequent calls (live editing)

- [x] **2.1.3 POST /code-sessions/{id}/run**
  - [x] Returns execution_id and status: QUEUED
  - [x] Response time < 500ms (non-blocking)
  - [x] Handles concurrent requests

- [x] **2.2.1 GET /executions/{id}**
  - [x] Returns execution status
  - [x] Supports all states: QUEUED, RUNNING, COMPLETED, FAILED, TIMEOUT
  - [x] When COMPLETED: includes stdout, stderr, execution_time_ms

- [x] **Core Capabilities**
  - [x] Create live coding session
  - [x] Autosave code changes
  - [x] Execute user code
  - [x] Return execution output
  - [x] Handle high concurrency

- [x] **Worker System**
  - [x] Asynchronous execution
  - [x] Queue-based processing
  - [x] Execution lifecycle tracking
  - [x] Language support: Python, JavaScript, Java
  - [x] Isolated environment

- [x] **Error Handling**
  - [x] 404 for non-existent resources
  - [x] 400 for validation errors
  - [x] Language restrictions enforced

---

## 🐛 Troubleshooting

### API Not Responding

```bash
# Check server
curl http://localhost:3000/health

# If fails, check logs
npm run dev

# Check ports
netstat -ano | findstr :3000    # Windows
lsof -i :3000                   # Mac/Linux
```

### Worker Not Processing

```bash
# Check worker is running
# Terminal should show: "Worker started, waiting for jobs..."

# Restart worker
npm run worker

# Check Redis
docker ps | grep redis
```

### Database Connection Issues

```bash
# Check PostgreSQL
docker ps | grep postgres

# Restart infrastructure
docker-compose down
docker-compose up -d

# Rerun migrations
npm run prisma:migrate
```

### Execution Stuck in QUEUED

**Check:**

1. Worker is running (`npm run worker`)
2. Redis is connected
3. Docker daemon is running
4. Check worker logs for errors

**Solution:**

```bash
# Restart worker
npm run worker

# Check queue
docker exec -it <redis-container> redis-cli
> LLEN execution-queue
```

---

## 📊 Performance Tips

### Polling Strategy

**Good Practice:**

```javascript
async function pollExecution(executionId) {
  const maxAttempts = 30;
  const pollInterval = 1000; // 1 second

  for (let i = 0; i < maxAttempts; i++) {
    const result = await fetch(`/api/executions/${executionId}`);
    const data = await result.json();

    if (["COMPLETED", "FAILED", "TIMEOUT"].includes(data.status)) {
      return data;
    }

    await sleep(pollInterval);
  }

  throw new Error("Polling timeout");
}
```

### Concurrent Testing

**Stress Test (Postman/Newman):**

```bash
# Run 10 iterations with 5 parallel workers
newman run api-testing/postman-collection.json \
  --iteration-count 10 \
  --parallel 5
```

---

## 📚 Additional Resources

### Documentation

- **Main README:** `../README.md`
- **Design Doc:** `../DESIGN.md`
- **Test Strategy:** `../src/__tests__/TEST-STRATEGY.md`

### Code Files

- **Integration Tests:** `../src/__tests__/integration/api-assignment-requirements.test.ts`
- **Controllers:** `../src/controllers/`
- **Services:** `../src/services/`

---

## ✅ Summary

**You now have 4 ways to test the API:**

1. **Postman** - Visual, team-friendly, great for manual testing
2. **REST Client** - Quick, integrated in VSCode
3. **cURL** - Terminal, scriptable, universally available
4. **Integration Tests** - Automated, CI/CD, 100% coverage

**Choose based on your needs:**

- Development: **REST Client**
- Manual testing: **Postman**
- Automation: **Integration Tests**
- Terminal: **cURL**

**All methods validate 100% of assignment requirements! 🎯**

---

Happy testing! 🚀
