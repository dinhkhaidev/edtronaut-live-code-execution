import rateLimit from "express-rate-limit";
import RedisStore from "rate-limit-redis";
import { redisConnection } from "../config/redis";
import { config } from "../config";
import { logger } from "../utils/logger";

export const apiRateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn("Rate limit exceeded", {
      ip: req.ip,
      path: req.path,
      userId: req.headers["x-user-id"],
    });
    res.status(429).json({
      status: "error",
      message: "Too many requests. Please try again later.",
    });
  },
  keyGenerator: (req) => {
    return (req.headers["x-user-id"] as string) || req.ip || "unknown";
  },
});

export const executionRateLimiter = rateLimit({
  store: new RedisStore({
    // @ts-expect-error - RedisStore types not fully compatible with ioredis
    sendCommand: (...args: any[]) => redisConnection.call(...args),
    prefix: "rl:execution:",
  }),
  windowMs: 60 * 1000, // 1 minute
  max: 10, // 10 executions per minute
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn("Execution rate limit exceeded", {
      ip: req.ip,
      userId: req.headers["x-user-id"],
      sessionId: req.params.session_id,
    });
    res.status(429).json({
      status: "error",
      message: "Too many execution requests. Please try again later.",
    });
  },
  keyGenerator: (req) => {
    return (req.headers["x-user-id"] as string) || req.ip || "unknown";
  },
});
