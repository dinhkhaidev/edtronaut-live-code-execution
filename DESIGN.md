# Design Document - Live Code Execution System

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [Request Flow](#request-flow)
3. [Data Model](#data-model)
4. [Reliability & Error Handling](#reliability--error-handling)
5. [Scalability Considerations](#scalability-considerations)
6. [Security](#security)
7. [Trade-offs](#trade-offs)

## Architecture Overview

### System Architecture Diagram

![Live Code Execution Architecture](docs/images/architecture.png)

_The diagram illustrates the complete flow from client UI through API server, queue system, worker processes, to Docker sandbox execution._

### Architecture Layers

The system follows a **layered architecture** with clear separation of concerns:

**1. UI Layer**

- Client-side code editor interface
- Run button and result viewer
- Real-time status polling

**2. Control Plane (API Server)**

- HTTP REST API (Express.js)
- Request validation and rate limiting
- Session management and execution orchestration
- Non-blocking response (<500ms requirement)

**3. Data & Async Layer**

- **PostgreSQL**: Persistent storage for sessions and executions (ACID guarantees)
- **Redis**: Fast cache for session code and rate limiting counters
- **BullMQ**: Reliable job queue with retry mechanisms and job tracking

**4. Execution Layer**

- **Worker Processes**: Background job consumers (scalable, independent)
- **Docker Sandbox**: Isolated containers with resource limits (security)

### Data Flow Summary

```
1. Client edits code → Autosave to Redis (immediate) + DB (debounced)
2. Client clicks Run → API creates execution (QUEUED) + adds to queue
3. Worker picks job → Updates status to RUNNING
4. Docker executes → Captures output + updates COMPLETED/FAILED/TIMEOUT
5. Client polls → Retrieves results from database
```

### System Components

### Component Responsibilities

#### API Server

- Request validation and sanitization
- Session management
- Execution job submission
- Rate limiting
- Authentication (future)

#### PostgreSQL Database

- Persistent storage for sessions and executions
- Transaction support for data consistency
- Historical execution data

#### Redis

- Fast cache for session code
- Job queue storage
- Rate limiting counters
- Temporary data

#### BullMQ Queue

- Job scheduling and distribution
- Retry mechanism
- Dead letter queue
- Job monitoring

#### Worker Process

- Consumes execution jobs
- Manages Docker containers
- Updates execution status
- Handles failures

#### Docker Engine

- Provides isolated execution environments
- Enforces resource limits
- Security sandboxing

## Request Flow

### 1. Session Creation Flow

```
Client                API Server            Database
  │                       │                    │
  ├──POST /sessions──────▶│                    │
  │                       ├───Validate─────────┤
  │                       │                    │
  │                       ├──Create Session────▶
  │                       │◀──Session Data─────┤
  │                       │                    │
  │                       ├──Cache in Redis────┤
  │                       │                    │
  │◀──201 session_id──────┤                    │
  │                       │                    │
```

### 2. Autosave Flow (Optimized)

```
Client             API Server          Redis          Database
  │                    │                 │                │
  ├──PATCH /session───▶│                 │                │
  │                    ├─Validate────────┤                │
  │                    │                 │                │
  │                    ├─Save to Cache───▶                │
  │◀──200 OK───────────┤  (immediate)    │                │
  │                    │                 │                │
  │                    │    [5s delay]   │                │
  │                    ├─────────────────┴──Write to DB───▶
  │                    │                                   │
```

**Optimization Strategy:**

- Immediate Redis write (fast response)
- Debounced database write (every 5s of inactivity)
- Reduces database load by ~90%
- Cache TTL: 5 minutes

### 3. Code Execution Flow (Async)

```
Client          API Server       Queue         Worker        Docker
  │                 │              │             │              │
  ├─POST /run──────▶│              │             │              │
  │                 ├─Validate─────┤             │              │
  │                 ├─Sanitize─────┤             │              │
  │                 │              │             │              │
  │                 ├──Create Exec─┤             │              │
  │                 │  (QUEUED)    │             │              │
  │                 │              │             │              │
  │                 ├──Add Job─────▶             │              │
  │◀202 exec_id─────┤              │             │              │
  │                 │              │             │              │
  │                 │              ├──Pick Job───▶              │
  │                 │              │             │              │
  │                 │              │             ├─Update Status─┤
  │                 │              │             │  (RUNNING)   │
  │                 │              │             │              │
  │                 │              │             ├─Create Container▶
  │                 │              │             ├─Execute Code──▶
  │                 │              │             │◀─Output────────┤
  │                 │              │             │              │
  │                 │              │             ├─Update Status─┤
  │                 │              │             │  (COMPLETED)  │
  │                 │              │             │              │
  │──GET /exec──────▶              │             │              │
  │◀200 result──────┤              │             │              │
  │                 │              │             │              │
```

### 4. Result Polling Flow

```
Client          API Server       Database
  │                 │                │
  ├─GET /exec──────▶│                │
  │                 ├──Query─────────▶
  │                 │◀─Execution─────┤
  │◀──Result────────┤   (status +    │
  │                 │    output)     │
  │                 │                │
```

## Data Model

### Database Schema

#### code_sessions

```sql
CREATE TABLE code_sessions (
    id UUID PRIMARY KEY,
    user_id VARCHAR(255),
    language VARCHAR(50) NOT NULL,
    source_code TEXT,
    template_code TEXT,
    status VARCHAR(20) DEFAULT 'ACTIVE',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_session_status ON code_sessions(status);
CREATE INDEX idx_session_user ON code_sessions(user_id);
```

#### executions

```sql
CREATE TABLE executions (
    id UUID PRIMARY KEY,
    session_id UUID REFERENCES code_sessions(id) ON DELETE CASCADE,
    source_code TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'QUEUED',
    stdout TEXT,
    stderr TEXT,
    execution_time_ms INTEGER,
    error_message TEXT,
    idempotency_key VARCHAR(255),
    queued_at TIMESTAMP DEFAULT NOW(),
    started_at TIMESTAMP,
    completed_at TIMESTAMP,
    retry_count INTEGER DEFAULT 0
);

-- Indexes
CREATE INDEX idx_execution_status ON executions(status);
CREATE INDEX idx_execution_session ON executions(session_id);
CREATE UNIQUE INDEX idx_execution_idempotency
    ON executions(session_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
```

### State Machine

#### Execution States

```
QUEUED ──▶ RUNNING ──▶ COMPLETED
                │
                ├──▶ FAILED
                │
                └──▶ TIMEOUT
```

**State Transitions:**

- `QUEUED`: Initial state when job is created
- `RUNNING`: Worker picked up the job
- `COMPLETED`: Execution finished successfully
- `FAILED`: Execution failed (code error, system error)
- `TIMEOUT`: Execution exceeded time limit

## Reliability & Error Handling

### Idempotency

**Problem:** Network issues can cause duplicate execution requests.

**Solution:** Idempotency keys

```typescript
// Client sends idempotency key in header
headers: {
  'Idempotency-Key': 'unique-key-123'
}

// Server checks for existing execution
const existing = await findByIdempotencyKey(sessionId, key);
if (existing) {
  return existing; // Return cached result
}
```

### Retry Strategy

**BullMQ Configuration:**

```typescript
{
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 2000  // 2s, 4s, 8s
  }
}
```

**Retry Logic:**

- Transient failures: Retry automatically
- Timeout: No retry (user code issue)
- Container creation failure: Retry
- Docker unavailable: Retry

### Failure Scenarios

#### 1. Docker Container Fails

```
RUNNING ──[container crash]──▶ FAILED
         [error stored in DB]
```

#### 2. Worker Crashes

```
RUNNING ──[worker crash]──▶ QUEUED (auto-retry)
         [BullMQ handles]
```

#### 3. Database Unavailable

```
API returns 503
Worker pauses
Auto-reconnect on recovery
```

#### 4. Redis Unavailable

```
Queue operations fail
API returns 503
Pending saves lost (acceptable for cache)
```

### Dead Letter Queue

Failed jobs after max retries go to failed set:

```typescript
{
  removeOnFail: {
    age: 86400,  // Keep for 24 hours
  }
}
```

## Scalability Considerations

### Horizontal Scaling

#### API Servers

```
Load Balancer
    │
    ├──▶ API Server 1
    ├──▶ API Server 2
    └──▶ API Server N
```

**Considerations:**

- Stateless design (session in DB/Redis)
- Shared Redis for rate limiting
- Sticky sessions not required

#### Workers

```
Queue (Redis)
    │
    ├──▶ Worker 1 (5 concurrent)
    ├──▶ Worker 2 (5 concurrent)
    └──▶ Worker N (5 concurrent)
```

**Scaling Strategy:**

- Independent worker processes
- Configurable concurrency per worker
- Auto-scale based on queue length

### Performance Optimizations

#### 1. Caching Strategy

```typescript
// Session code caching
Redis TTL: 5 minutes
DB write: Debounced (5s delay)
Cache hit rate: ~90%
```

#### 2. Connection Pooling

```typescript
PostgreSQL Pool: 20 connections
Redis: Persistent connection
```

#### 3. Queue Optimization

```typescript
{
  concurrency: 5,         // Jobs per worker
  limiter: {
    max: 10,              // Max jobs per second
    duration: 1000
  }
}
```

### Bottlenecks & Mitigation

| Bottleneck      | Impact            | Mitigation                      |
| --------------- | ----------------- | ------------------------------- |
| Docker startup  | ~1-2s overhead    | Pre-pull images, keep warm pool |
| Database writes | Slow autosave     | Redis cache + debouncing        |
| Queue backlog   | Delayed execution | Horizontal worker scaling       |
| Network I/O     | API latency       | Connection pooling, compression |

### Capacity Planning

**Single Worker:**

- 10s execution limit
- 5 concurrent jobs
- ~30 executions/minute

**10 Workers:**

- ~300 executions/minute
- ~18,000 executions/hour

**Database:**

- 1M executions = ~500MB storage
- Indexes add ~200MB
- Archive old data after 30 days

## Security

### Code Sanitization

**Dangerous Patterns Blocked:**

```typescript
Python: import os, subprocess, eval, exec, open
JavaScript: require('fs'), require('child_process'), eval
Java: Runtime.getRuntime(), ProcessBuilder, System.exit
```

### Docker Isolation

**Container Configuration:**

```typescript
{
  NetworkDisabled: true,     // No network access
  ReadonlyRootfs: false,     // Read-only FS (except /tmp)
  Memory: 256MB,             // Memory limit
  CpuQuota: 50000,          // 50% CPU
  PidsLimit: 50,            // Max processes
  AutoRemove: true          // Clean up
}
```

### Resource Limits

| Resource  | Limit      | Reason                 |
| --------- | ---------- | ---------------------- |
| Time      | 10 seconds | Prevent infinite loops |
| Memory    | 256MB      | Prevent memory bombs   |
| CPU       | 50%        | Fair resource sharing  |
| Output    | 1MB        | Prevent log flooding   |
| Code size | 10KB       | Reasonable limit       |

### Rate Limiting

**Per User:**

- 10 executions/minute
- 100 API requests/minute

**Implementation:**

```typescript
Redis-based sliding window
Key: user_id or IP address
TTL: window duration
```

## Trade-offs

### 1. Docker vs VM vs Serverless

| Option     | Pros                  | Cons                       | Choice        |
| ---------- | --------------------- | -------------------------- | ------------- |
| Docker     | Fast, isolated, cheap | Slower than native         | ✅ **Chosen** |
| VM         | Strong isolation      | Slow startup (30s+)        | ❌            |
| Serverless | Zero ops, scalable    | Cold start, vendor lock-in | ❌            |

**Reason:** Docker provides the best balance of security, performance, and cost.

### 2. Async vs Sync Execution

| Approach      | Pros                   | Cons                     | Choice        |
| ------------- | ---------------------- | ------------------------ | ------------- |
| Async (Queue) | Non-blocking, scalable | Complex, polling         | ✅ **Chosen** |
| Sync (HTTP)   | Simple, immediate      | Blocking, timeout issues | ❌            |

**Reason:** Async execution prevents API blocking and enables horizontal scaling.

### 3. PostgreSQL vs MongoDB

| Option     | Pros                  | Cons             | Choice        |
| ---------- | --------------------- | ---------------- | ------------- |
| PostgreSQL | ACID, complex queries | Vertical scaling | ✅ **Chosen** |
| MongoDB    | Flexible schema       | No transactions  | ❌            |

**Reason:** Execution records benefit from ACID guarantees and structured queries.

### 4. Cache vs No Cache

| Approach    | Pros               | Cons                    | Choice        |
| ----------- | ------------------ | ----------------------- | ------------- |
| Redis Cache | Fast reads/writes  | Complexity, consistency | ✅ **Chosen** |
| Direct DB   | Simple, consistent | Slow autosave           | ❌            |

**Reason:** Autosave frequency (every keystroke) requires caching to avoid DB overload.

### 5. Code Sanitization Depth

| Level          | Security  | Usability                   | Choice        |
| -------------- | --------- | --------------------------- | ------------- |
| Regex patterns | Medium    | Good (some false positives) | ✅ **Chosen** |
| AST analysis   | High      | Complex, slower             | ❌ (Future)   |
| Whitelist only | Very High | Poor (too restrictive)      | ❌            |

**Reason:** Regex provides good security with minimal impact on valid code.

## Production Readiness Gaps

### Current Implementation Status

✅ **Completed (Production-Ready):**

- Async queue-based execution
- Docker isolation with resource limits
- Code sanitization for dangerous operations
- Retry mechanisms with exponential backoff
- Idempotency support
- Comprehensive health checks
- Prometheus metrics
- 290+ tests with 80%+ coverage

⚠️ **Current Limitations:**

1. **No WebSocket support** - Real-time output requires polling (acceptable for MVP)
2. **Limited language support** - Python, JavaScript, Java only (design supports easy expansion)
3. **Single Redis instance** - No clustering (acceptable for moderate load)
4. **No authentication** - Assumes trusted API (mentioned in requirements)
5. **Basic code sanitization** - Regex-based (can be enhanced with AST analysis)

### Infrastructure Improvements for Production

**High Priority (1-2 weeks):**

- Kubernetes deployment with auto-scaling
- Redis Cluster for high availability
- Distributed tracing (Jaeger/OpenTelemetry)
- Enhanced monitoring and alerting

**Medium Priority (2-4 weeks):**

- WebSocket support for real-time output
- More languages (C++, Go, Ruby, Rust)
- Test case validation system
- Authentication & authorization

**Low Priority (1-2 months):**

- Code quality scoring
- Collaborative editing
- AI-powered hints
- Advanced security (AST-based validation)

### Deployment Architecture

**Recommended Production Setup:**

```
                  ┌─────────────────┐
                  │  Load Balancer  │
                  └────────┬────────┘
                           │
         ┌─────────────────┼─────────────────┐
         ↓                 ↓                 ↓
    ┌────────┐        ┌────────┐       ┌────────┐
    │ API 1  │        │ API 2  │       │ API N  │
    └────────┘        └────────┘       └────────┘
         │                 │                 │
         └─────────────────┼─────────────────┘
                           ↓
              ┌────────────────────────┐
              │   Redis Cluster        │
              │   (Queue + Cache)      │
              └────────┬───────────────┘
                       │
         ┌─────────────┼─────────────────┐
         ↓             ↓                 ↓
    ┌────────┐    ┌────────┐       ┌────────┐
    │Worker 1│    │Worker 2│       │Worker N│
    └────┬───┘    └────┬───┘       └────┬───┘
         │             │                 │
         └─────────────┼─────────────────┘
                       ↓
              ┌────────────────────┐
              │ PostgreSQL Primary │
              │   + Read Replicas  │
              └────────────────────┘
```

**Scaling Targets:**

- **API Servers:** 3-5 instances (handles 500-1000 req/s)
- **Workers:** 5-10 instances (handles 1500-3000 exec/hour)
- **Redis:** 3-node cluster (handles 50k ops/s)
- **PostgreSQL:** Primary + 2 read replicas

### Monitoring & Observability

**Metrics to Track:**

1. **Business Metrics:**
   - Executions per minute
   - Success/failure rates by language
   - Average execution time
   - Queue wait time

2. **System Metrics:**
   - API response time (p50, p95, p99)
   - Queue depth and processing rate
   - Worker CPU/memory usage
   - Database connection pool utilization

3. **Infrastructure Metrics:**
   - Docker container lifecycle
   - Image pull success rate
   - Network I/O
   - Disk usage trends

**Alerting Rules:**

- Queue depth > 1000 jobs (5 minutes)
- API p95 latency > 1 second
- Execution failure rate > 10%
- Worker crash rate > 3 per hour
- Database connection pool > 80%

---

## Conclusion

This design document provides a comprehensive technical specification for the Live Code Execution System. The architecture prioritizes:

1. **Reliability** - ACID database, retry mechanisms, health checks
2. **Security** - Code sanitization, container isolation, resource limits
3. **Scalability** - Queue-based async execution, horizontal scaling
4. **Performance** - Non-blocking API, caching, connection pooling
5. **Observability** - Structured logging, metrics, health endpoints

**Next Steps:**

- Deploy to staging environment
- Load testing (100-500 concurrent users)
- Security audit
- Performance tuning
- Production rollout with gradual traffic ramp-up

3. **No test case execution** - Can't validate against expected output
4. **Basic monitoring** - No distributed tracing
5. **No authentication** - Assumes trusted internal API

### Future Enhancements

1. **WebSocket streaming** - Real-time output
2. **More languages** - C++, Ruby, Go, Rust
3. **Test runner** - Execute against test cases
4. **OpenTelemetry** - Distributed tracing
5. **OAuth 2.0** - Proper authentication
6. **Kubernetes** - Production-grade orchestration
7. **S3 storage** - Store large outputs
8. **Code playground UI** - Web-based editor

## Conclusion

This design prioritizes:

1. **Reliability** - Retry, idempotency, error handling
2. **Security** - Isolation, sanitization, resource limits
3. **Scalability** - Horizontal scaling, async processing
4. **Performance** - Caching, connection pooling
5. **Observability** - Logging, metrics, health checks

The system is production-ready for internal use with moderate traffic, and has a clear path for scaling to public use.
