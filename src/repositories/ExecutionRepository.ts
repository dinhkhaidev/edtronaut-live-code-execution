import { Execution, ExecutionModel } from "../models/Execution";

export interface IExecutionRepository {
  create(data: {
    session_id: string;
    source_code: string;
    idempotency_key?: string;
  }): Promise<Execution>;
  findById(id: string): Promise<Execution | null>;
  findByIdempotencyKey(
    sessionId: string,
    idempotencyKey: string,
  ): Promise<Execution | null>;
  updateStatus(
    id: string,
    status: string,
    data?: {
      stdout?: string;
      stderr?: string;
      execution_time_ms?: number;
      error_message?: string;
    },
  ): Promise<void>;
  findBySessionId(sessionId: string): Promise<Execution[]>;
}

export class ExecutionRepository implements IExecutionRepository {
  async create(data: {
    session_id: string;
    source_code: string;
    idempotency_key?: string;
  }): Promise<Execution> {
    return await ExecutionModel.create(data);
  }

  async findById(id: string): Promise<Execution | null> {
    return await ExecutionModel.findById(id);
  }

  async findByIdempotencyKey(
    sessionId: string,
    idempotencyKey: string,
  ): Promise<Execution | null> {
    return await ExecutionModel.findByIdempotencyKey(sessionId, idempotencyKey);
  }

  async updateStatus(
    id: string,
    status: string,
    data?: {
      stdout?: string;
      stderr?: string;
      execution_time_ms?: number;
      error_message?: string;
    },
  ): Promise<void> {
    await ExecutionModel.updateStatus(id, status, data);
  }

  async findBySessionId(sessionId: string): Promise<Execution[]> {
    return await ExecutionModel.findBySessionId(sessionId);
  }
}

export const executionRepository = new ExecutionRepository();
