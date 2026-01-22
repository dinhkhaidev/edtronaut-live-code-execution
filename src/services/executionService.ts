import { executionRepository } from "../repositories/ExecutionRepository";
import { sessionRepository } from "../repositories/SessionRepository";
import { queueService } from "./queueService";
import { CodeSanitizer } from "../utils/sanitizer";
import { NotFoundError, ValidationError } from "../types/errors";
import { logger } from "../utils/logger";
import { metrics } from "../utils/metrics";

export class ExecutionService {
  async submitExecution(sessionId: string, idempotencyKey?: string) {
    logger.info("Submitting execution", { sessionId, idempotencyKey });

    //check for existing execution with idempotency key
    if (idempotencyKey) {
      const existing = await executionRepository.findByIdempotencyKey(
        sessionId,
        idempotencyKey,
      );
      if (existing) {
        logger.info("Returning existing execution (idempotency)", {
          executionId: existing.id,
        });
        return {
          execution_id: existing.id,
          status: existing.status,
        };
      }
    }

    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Session");
    }

    if (!session.sourceCode || !session.sourceCode.trim()) {
      throw new ValidationError("No code to execute");
    }

    const validation = CodeSanitizer.validate(
      session.sourceCode,
      session.language,
    );

    if (!validation.valid) {
      throw new ValidationError(validation.reason!);
    }

    const execution = await executionRepository.create({
      session_id: sessionId,
      source_code: session.sourceCode,
      idempotency_key: idempotencyKey,
    });

    await queueService.addExecutionJob({
      execution_id: execution.id,
      session_id: sessionId,
      source_code: session.sourceCode,
      language: session.language,
    });

    logger.info("Execution queued", { executionId: execution.id });

    metrics.executionsTotal.inc({
      language: session.language,
      status: "queued",
    });

    return {
      execution_id: execution.id,
      status: "QUEUED",
    };
  }

  async getExecution(executionId: string) {
    const execution = await executionRepository.findById(executionId);
    if (!execution) {
      throw new NotFoundError("Execution");
    }

    return {
      execution_id: execution.id,
      status: execution.status,
      stdout: execution.stdout,
      stderr: execution.stderr,
      execution_time_ms: execution.executionTimeMs,
      error_message: execution.errorMessage,
      queued_at: execution.queuedAt,
      started_at: execution.startedAt,
      completed_at: execution.completedAt,
    };
  }

  async getExecutionsBySession(sessionId: string) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Session");
    }

    const executions = await executionRepository.findBySessionId(sessionId);

    return executions.map((exec) => ({
      execution_id: exec.id,
      status: exec.status,
      execution_time_ms: exec.executionTimeMs,
      queued_at: exec.queuedAt,
      completed_at: exec.completedAt,
    }));
  }
}

export const executionService = new ExecutionService();
