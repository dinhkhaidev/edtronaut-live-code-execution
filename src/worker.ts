import { testConnection } from "./config/database";
import { testRedisConnection } from "./config/redis";
import { ExecutionWorker } from "./workers/executionWorker";
import { dockerService } from "./services/dockerService";
import { logger } from "./utils/logger";

let worker: ExecutionWorker;

async function startWorker() {
  try {
    logger.info("Testing database connection...");
    const dbConnected = await testConnection();
    if (!dbConnected) {
      throw new Error("Failed to connect to database");
    }

    logger.info("Testing Redis connection...");
    const redisConnected = await testRedisConnection();
    if (!redisConnected) {
      throw new Error("Failed to connect to Redis");
    }

    logger.info("Preparing Docker environment...");
    try {
      await dockerService.prePullImages();
    } catch (error) {
      logger.warn("Image pre-pull completed with issues", { error });
    }

    worker = new ExecutionWorker();
    logger.info("Worker started and ready to process jobs");

    const gracefulShutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown`);

      try {
        await worker.close();
        logger.info("Worker closed");

        process.exit(0);
      } catch (error) {
        logger.error("Error during shutdown", { error });
        process.exit(1);
      }
    };

    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    process.on("uncaughtException", (error) => {
      logger.error("Uncaught exception", {
        error: error.message,
        stack: error.stack,
      });
      process.exit(1);
    });

    process.on("unhandledRejection", (reason) => {
      logger.error("Unhandled rejection", { reason });
      process.exit(1);
    });
  } catch (error: any) {
    logger.error("Failed to start worker", { error: error.message });
    process.exit(1);
  }
}

startWorker();
