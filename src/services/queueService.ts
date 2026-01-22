import { Queue, QueueEvents } from "bullmq";
import { redisConnectionOptions } from "../config/redis";
import { config } from "../config";
import { ExecutionJob } from "../types";
import { logger } from "../utils/logger";
import { metrics } from "../utils/metrics";

export class QueueService {
  public queue: Queue<ExecutionJob>;
  private queueEvents: QueueEvents;

  constructor() {
    this.queue = new Queue<ExecutionJob>("code-execution", {
      connection: redisConnectionOptions,
      defaultJobOptions: {
        attempts: config.worker.maxRetries,
        backoff: {
          type: "exponential",
          delay: 2000,
        },
        removeOnComplete: {
          age: 3600, // Keep for 1 hour
          count: 1000,
        },
        removeOnFail: {
          age: 86400, // Keep for 24 hours
        },
      },
    });

    this.queueEvents = new QueueEvents("code-execution", {
      connection: redisConnectionOptions,
    });

    this.setupEventHandlers();
  }

  async addExecutionJob(job: ExecutionJob): Promise<string> {
    const addedJob = await this.queue.add("execute", job, {
      jobId: job.execution_id,
    });

    logger.info("Job added to queue", {
      jobId: addedJob.id,
      executionId: job.execution_id,
    });

    const counts = await this.queue.getJobCounts();
    metrics.queueSize.set(counts.waiting + counts.active);

    return addedJob.id!;
  }

  async getJobStatus(jobId: string) {
    const job = await this.queue.getJob(jobId);
    if (!job) return null;

    const state = await job.getState();
    return {
      id: job.id,
      state,
      progress: job.progress,
      attemptsMade: job.attemptsMade,
      data: job.data,
    };
  }

  async getQueueMetrics() {
    const counts = await this.queue.getJobCounts();
    return {
      waiting: counts.waiting,
      active: counts.active,
      completed: counts.completed,
      failed: counts.failed,
      delayed: counts.delayed,
    };
  }

  private setupEventHandlers() {
    this.queueEvents.on("added", ({ jobId }) => {
      logger.debug("Job added", { jobId });
    });

    this.queueEvents.on("completed", ({ jobId }) => {
      logger.debug("Job completed", { jobId });
    });

    this.queueEvents.on("failed", ({ jobId, failedReason }) => {
      logger.warn("Job failed", { jobId, reason: failedReason });
    });
  }

  async close() {
    await this.queue.close();
    await this.queueEvents.close();
  }
}

export const queueService = new QueueService();
