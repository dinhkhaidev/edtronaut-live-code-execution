import { Router } from "express";
import { testPrismaConnection } from "../config/prisma";
import { testRedisConnection } from "../config/redis";
import { dockerService } from "../services/dockerService";
import { queueService } from "../services/queueService";
import { asyncHandler } from "../middlewares/asyncHandler";

const router = Router();

router.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const checks = {
      status: "ok",
      timestamp: new Date().toISOString(),
      services: {
        database: await checkDatabase(),
        redis: await checkRedis(),
        docker: await checkDocker(),
        queue: await checkQueue(),
      },
    };

    const allHealthy = Object.values(checks.services).every((s) => s.healthy);
    const statusCode = allHealthy ? 200 : 503;

    res.status(statusCode).json(checks);
  }),
);

router.get("/health/live", (_req, res) => {
  res.json({ status: "ok" });
});

router.get(
  "/health/ready",
  asyncHandler(async (_req, res) => {
    const dbHealthy = await testPrismaConnection();
    const redisHealthy = await testRedisConnection();

    if (dbHealthy && redisHealthy) {
      res.json({ status: "ready" });
    } else {
      res.status(503).json({ status: "not ready" });
    }
  }),
);

async function checkDatabase() {
  try {
    const healthy = await testPrismaConnection();
    return { healthy, message: healthy ? "Connected" : "Disconnected" };
  } catch (error: any) {
    return { healthy: false, message: error.message };
  }
}

async function checkRedis() {
  try {
    const healthy = await testRedisConnection();
    return { healthy, message: healthy ? "Connected" : "Disconnected" };
  } catch (error: any) {
    return { healthy: false, message: error.message };
  }
}

async function checkDocker() {
  try {
    const healthy = await dockerService.checkDockerConnection();
    return { healthy, message: healthy ? "Connected" : "Disconnected" };
  } catch (error: any) {
    return { healthy: false, message: error.message };
  }
}

async function checkQueue() {
  try {
    const metrics = await queueService.getQueueMetrics();
    return {
      healthy: true,
      message: "Connected",
      metrics,
    };
  } catch (error: any) {
    return { healthy: false, message: error.message };
  }
}

export default router;
