-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Create code_sessions table
CREATE TABLE IF NOT EXISTS code_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id VARCHAR(255),
    language VARCHAR(50) NOT NULL,
    source_code TEXT,
    template_code TEXT,
    status VARCHAR(20) DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_session_status ON code_sessions(status);
CREATE INDEX IF NOT EXISTS idx_session_user ON code_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_session_created ON code_sessions(created_at DESC);

-- Add comments
COMMENT ON TABLE code_sessions IS 'Stores live coding session information';
COMMENT ON COLUMN code_sessions.id IS 'Unique session identifier';
COMMENT ON COLUMN code_sessions.user_id IS 'User identifier (optional)';
COMMENT ON COLUMN code_sessions.language IS 'Programming language (python, javascript, java)';
COMMENT ON COLUMN code_sessions.source_code IS 'Current source code';
COMMENT ON COLUMN code_sessions.template_code IS 'Initial template code';
COMMENT ON COLUMN code_sessions.status IS 'Session status (ACTIVE, INACTIVE)';
