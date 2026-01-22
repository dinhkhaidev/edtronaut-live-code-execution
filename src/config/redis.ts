import Redis from "ioredis";
import { config } from "./index";
import { logger } from "../utils/logger";

export const redisConnectionOptions = {
  host: config.redis.host,
  port: config.redis.port,
  maxRetriesPerRequest: null,
};

export const redisConnection = new Redis({
  ...redisConnectionOptions,
  retryStrategy: (times: number) => {
    const delay = Math.min(times * 50, 2000);
    return delay;
  },
});

redisConnection.on("connect", () => {
  logger.info("Redis connection established");
});

redisConnection.on("error", (err) => {
  logger.error("Redis connection error", { error: err.message });
});

redisConnection.on("ready", () => {
  logger.info("Redis client ready");
});

export async function testRedisConnection(): Promise<boolean> {
  try {
    await redisConnection.ping();
    logger.info("Redis connection test successful");
    return true;
  } catch (error: any) {
    logger.error("Redis connection test failed", { error: error.message });
    return false;
  }
}
