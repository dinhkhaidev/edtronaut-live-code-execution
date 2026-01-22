-- Create executions table
CREATE TABLE IF NOT EXISTS executions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES code_sessions(id) ON DELETE CASCADE,
    source_code TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMEOUT')),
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

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_execution_status ON executions(status);
CREATE INDEX IF NOT EXISTS idx_execution_session ON executions(session_id);
CREATE INDEX IF NOT EXISTS idx_execution_queued ON executions(queued_at DESC);

-- Create unique index for idempotency
CREATE UNIQUE INDEX IF NOT EXISTS idx_execution_idempotency 
    ON executions(session_id, idempotency_key) 
    WHERE idempotency_key IS NOT NULL;

-- Add comments
COMMENT ON TABLE executions IS 'Stores code execution records';
COMMENT ON COLUMN executions.id IS 'Unique execution identifier';
COMMENT ON COLUMN executions.session_id IS 'Reference to code session';
COMMENT ON COLUMN executions.source_code IS 'Code that was executed';
COMMENT ON COLUMN executions.status IS 'Execution status (QUEUED, RUNNING, COMPLETED, FAILED, TIMEOUT)';
COMMENT ON COLUMN executions.stdout IS 'Standard output from execution';
COMMENT ON COLUMN executions.stderr IS 'Standard error from execution';
COMMENT ON COLUMN executions.execution_time_ms IS 'Execution time in milliseconds';
COMMENT ON COLUMN executions.error_message IS 'Error message if execution failed';
COMMENT ON COLUMN executions.idempotency_key IS 'Key to prevent duplicate executions';
COMMENT ON COLUMN executions.retry_count IS 'Number of retry attempts';
