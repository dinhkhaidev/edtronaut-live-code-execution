export interface CodeSession {
  id: string;
  user_id?: string;
  language: string;
  source_code?: string;
  template_code?: string;
  status: string;
  created_at: Date;
  updated_at: Date;
}

export interface Execution {
  id: string;
  session_id: string;
  source_code: string;
  status: string;
  stdout?: string;
  stderr?: string;
  execution_time_ms?: number;
  error_message?: string;
  idempotency_key?: string;
  queued_at: Date;
  started_at?: Date;
  completed_at?: Date;
  retry_count: number;
}

export interface ExecutionResult {
  stdout: string;
  stderr: string;
  duration: number;
  exitCode: number;
}

export interface ExecutionJob {
  execution_id: string;
  session_id: string;
  source_code: string;
  language: string;
}

export interface CreateSessionDto {
  language: string;
  template_code?: string;
  user_id?: string;
}

export interface UpdateSessionDto {
  source_code: string;
}

export interface HealthCheckResult {
  healthy: boolean;
  message: string;
  metrics?: any;
}
