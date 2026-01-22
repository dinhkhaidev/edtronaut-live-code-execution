import { app } from "./app";
import { config } from "./config";
import { testPrismaConnection, disconnectPrisma } from "./config/prisma";
import { redisConnection, testRedisConnection } from "./config/redis";
import { sessionService } from "./services/sessionService";
import { queueService } from "./services/queueService";
import { logger } from "./utils/logger";

const PORT = config.port;

async function startServer() {
  try {
    logger.info("Testing Prisma database connection...");
    const dbConnected = await testPrismaConnection();
    if (!dbConnected) {
      throw new Error("Failed to connect to database");
    }

    logger.info("Testing Redis connection...");
    const redisConnected = await testRedisConnection();
    if (!redisConnected) {
      throw new Error("Failed to connect to Redis");
    }

    const server = app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`);
      logger.info(`Environment: ${config.env}`);
      logger.info(`Health check: http://localhost:${PORT}/api/health`);
      logger.info(`Metrics: http://localhost:${PORT}/api/metrics`);
    });

    const gracefulShutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown`);

      server.close(async () => {
        logger.info("HTTP server closed");

        try {
          await sessionService.flushPendingSaves();
          logger.info("Pending saves flushed");

          await queueService.close();
          logger.info("Queue closed");

          await disconnectPrisma();
          logger.info("Prisma disconnected");

          await redisConnection.quit();
          logger.info("Redis connection closed");

          process.exit(0);
        } catch (error) {
          logger.error("Error during shutdown", { error });
          process.exit(1);
        }
      });

      setTimeout(() => {
        logger.error("Forced shutdown after timeout");
        process.exit(1);
      }, 30000);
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
    logger.error("Failed to start server", { error: error.message });
    process.exit(1);
  }
}

startServer();
