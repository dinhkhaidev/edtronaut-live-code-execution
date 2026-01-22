import { prisma } from "../config/prisma";
import { EXECUTION_STATUS } from "../config/constants";
import { Execution as PrismaExecution } from "@prisma/client";

/**
 * Domain Model: Represents an execution entity with business logic
 */
export class Execution {
  constructor(
    public id: string,
    public sessionId: string,
    public sourceCode: string,
    public status: string,
    public stdout: string | null,
    public stderr: string | null,
    public executionTimeMs: number | null,
    public errorMessage: string | null,
    public idempotencyKey: string | null,
    public queuedAt: Date,
    public startedAt: Date | null,
    public completedAt: Date | null,
    public retryCount: number,
  ) {}

  /**
   * Check if execution is in terminal state (finished)
   */
  isFinished(): boolean {
    const finishedStatuses: string[] = [
      EXECUTION_STATUS.COMPLETED,
      EXECUTION_STATUS.FAILED,
      EXECUTION_STATUS.TIMEOUT,
    ];
    return finishedStatuses.includes(this.status);
  }

  /**
   * Check if execution is still running
   */
  isRunning(): boolean {
    return this.status === EXECUTION_STATUS.RUNNING;
  }

  /**
   * Check if execution is queued
   */
  isQueued(): boolean {
    return this.status === EXECUTION_STATUS.QUEUED;
  }

  /**
   * Check if execution succeeded
   */
  isSuccessful(): boolean {
    return this.status === EXECUTION_STATUS.COMPLETED;
  }

  /**
   * Check if execution failed
   */
  isFailed(): boolean {
    const failedStatuses: string[] = [
      EXECUTION_STATUS.FAILED,
      EXECUTION_STATUS.TIMEOUT,
    ];
    return failedStatuses.includes(this.status);
  }

  /**
   * Get execution duration in milliseconds
   */
  getDuration(): number | null {
    if (this.startedAt && this.completedAt) {
      return this.completedAt.getTime() - this.startedAt.getTime();
    }
    return this.executionTimeMs;
  }

  /**
   * Check if can retry
   */
  canRetry(maxRetries: number = 3): boolean {
    return this.isFailed() && this.retryCount < maxRetries;
  }

  /**
   * Convert to plain object (for API responses)
   */
  toJSON() {
    return {
      id: this.id,
      session_id: this.sessionId,
      source_code: this.sourceCode,
      status: this.status,
      stdout: this.stdout || undefined,
      stderr: this.stderr || undefined,
      execution_time_ms: this.executionTimeMs || undefined,
      error_message: this.errorMessage || undefined,
      idempotency_key: this.idempotencyKey || undefined,
      queued_at: this.queuedAt,
      started_at: this.startedAt || undefined,
      completed_at: this.completedAt || undefined,
      retry_count: this.retryCount,
    };
  }

  /**
   * Create domain model from Prisma model
   */
  static fromPrisma(prismaModel: PrismaExecution): Execution {
    return new Execution(
      prismaModel.id,
      prismaModel.sessionId,
      prismaModel.sourceCode,
      prismaModel.status,
      prismaModel.stdout,
      prismaModel.stderr,
      prismaModel.executionTimeMs,
      prismaModel.errorMessage,
      prismaModel.idempotencyKey,
      prismaModel.queuedAt,
      prismaModel.startedAt,
      prismaModel.completedAt,
      prismaModel.retryCount,
    );
  }
}

/**
 * Data Access Layer: Prisma-based database operations for Execution
 */
export class ExecutionModel {
  static async create(data: {
    session_id: string;
    source_code: string;
    idempotency_key?: string;
  }): Promise<Execution> {
    const execution = await prisma.execution.create({
      data: {
        sessionId: data.session_id,
        sourceCode: data.source_code,
        idempotencyKey: data.idempotency_key,
        status: "QUEUED",
      },
    });
    return Execution.fromPrisma(execution);
  }

  static async findById(id: string): Promise<Execution | null> {
    const execution = await prisma.execution.findUnique({
      where: { id },
    });
    return execution ? Execution.fromPrisma(execution) : null;
  }

  static async findByIdempotencyKey(
    sessionId: string,
    idempotencyKey: string,
  ): Promise<Execution | null> {
    const execution = await prisma.execution.findFirst({
      where: {
        sessionId,
        idempotencyKey,
      },
      orderBy: {
        queuedAt: "desc",
      },
    });
    return execution ? Execution.fromPrisma(execution) : null;
  }

  static async updateStatus(
    id: string,
    status: string,
    data?: {
      stdout?: string;
      stderr?: string;
      execution_time_ms?: number;
      error_message?: string;
    },
  ): Promise<void> {
    const updateData: any = { status };

    if (status === "RUNNING") {
      updateData.startedAt = new Date();
    }
    if (["COMPLETED", "FAILED", "TIMEOUT"].includes(status)) {
      updateData.completedAt = new Date();
    }

    if (data?.stdout !== undefined) updateData.stdout = data.stdout;
    if (data?.stderr !== undefined) updateData.stderr = data.stderr;
    if (data?.execution_time_ms !== undefined)
      updateData.executionTimeMs = data.execution_time_ms;
    if (data?.error_message !== undefined)
      updateData.errorMessage = data.error_message;

    await prisma.execution.update({
      where: { id },
      data: updateData,
    });
  }

  static async incrementRetryCount(id: string): Promise<void> {
    await prisma.execution.update({
      where: { id },
      data: {
        retryCount: {
          increment: 1,
        },
      },
    });
  }

  static async findBySessionId(sessionId: string): Promise<Execution[]> {
    const executions = await prisma.execution.findMany({
      where: { sessionId },
      orderBy: {
        queuedAt: "desc",
      },
    });
    return executions.map((e) => Execution.fromPrisma(e));
  }
}
