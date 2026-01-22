import { Worker, Job } from "bullmq";
import { redisConnectionOptions } from "../config/redis";
import { config } from "../config";
import { executionRepository } from "../repositories/ExecutionRepository";
import { dockerService } from "../services/dockerService";
import { ExecutionJob } from "../types";
import { logger } from "../utils/logger";
import { metrics } from "../utils/metrics";

export class ExecutionWorker {
  private worker: Worker;

  constructor() {
    this.worker = new Worker<ExecutionJob>(
      "code-execution",
      async (job: Job<ExecutionJob>) => this.processJob(job),
      {
        connection: redisConnectionOptions,
        concurrency: config.worker.concurrency,
        limiter: {
          max: 10,
          duration: 1000,
        },
      },
    );

    this.setupEventHandlers();
    logger.info("Execution worker initialized", {
      concurrency: config.worker.concurrency,
    });
  }

  private async processJob(job: Job<ExecutionJob>) {
    const { execution_id, source_code, language } = job.data;

    logger.info("Processing execution job", {
      jobId: job.id,
      executionId: execution_id,
      language,
    });

    const startTime = Date.now();

    try {
      await executionRepository.updateStatus(execution_id, "RUNNING");
      await job.updateProgress(25);

      const result = await dockerService.execute(source_code, language);
      await job.updateProgress(75);

      await executionRepository.updateStatus(execution_id, "COMPLETED", {
        stdout: result.stdout,
        stderr: result.stderr,
        execution_time_ms: result.duration,
      });

      await job.updateProgress(100);

      logger.info("Execution completed", {
        executionId: execution_id,
        duration: result.duration,
        exitCode: result.exitCode,
      });

      metrics.executionsTotal.inc({
        language,
        status: "completed",
      });
      metrics.executionDuration.observe({ language }, result.duration);
      metrics.executionStatus.inc({ status: "completed" });

      return result;
    } catch (error: any) {
      const duration = Date.now() - startTime;

      logger.error("Execution failed", {
        executionId: execution_id,
        error: error.message,
        duration,
      });

      const status = error.message.includes("timeout") ? "TIMEOUT" : "FAILED";

      await executionRepository.updateStatus(execution_id, status, {
        error_message: error.message,
        execution_time_ms: duration,
      });

      metrics.executionsTotal.inc({
        language,
        status: status.toLowerCase(),
      });
      metrics.executionStatus.inc({ status: status.toLowerCase() });

      throw error;
    }
  }

  private setupEventHandlers() {
    this.worker.on("completed", (job) => {
      logger.info("Job completed successfully", {
        jobId: job.id,
        executionId: job.data.execution_id,
      });
    });

    this.worker.on("failed", (job, err) => {
      logger.error("Job failed", {
        jobId: job?.id,
        executionId: job?.data?.execution_id,
        error: err.message,
        attempts: job?.attemptsMade,
        maxAttempts: config.worker.maxRetries,
      });
    });

    this.worker.on("error", (err) => {
      logger.error("Worker error", { error: err.message });
    });

    this.worker.on("active", (job) => {
      logger.debug("Job started", {
        jobId: job.id,
        executionId: job.data.execution_id,
      });
      metrics.activeWorkers.inc();
    });

    this.worker.on("drained", () => {
      logger.debug("Queue is drained");
    });
  }

  async close() {
    logger.info("Closing execution worker");
    await this.worker.close();
  }

  getWorker(): Worker {
    return this.worker;
  }
}
