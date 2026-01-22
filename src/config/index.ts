import dotenv from "dotenv";

dotenv.config();

export const config = {
  env: process.env.NODE_ENV || "development",
  port: parseInt(process.env.PORT || "3000", 10),

  database: {
    host: process.env.DB_HOST || "localhost",
    port: parseInt(process.env.DB_PORT || "5432", 10),
    name: process.env.DB_NAME || "code_execution",
    user: process.env.DB_USER || "dev",
    password: process.env.DB_PASSWORD || "dev123",
    poolSize: parseInt(process.env.DB_POOL_SIZE || "20", 10),
  },

  redis: {
    host: process.env.REDIS_HOST || "localhost",
    port: parseInt(process.env.REDIS_PORT || "6379", 10),
  },

  execution: {
    timeoutMs: parseInt(process.env.EXECUTION_TIMEOUT_MS || "10000", 10),
    memoryMb: parseInt(process.env.EXECUTION_MEMORY_MB || "256", 10),
    cpuQuota: parseInt(process.env.EXECUTION_CPU_QUOTA || "50000", 10),
    maxOutputSize: parseInt(process.env.MAX_OUTPUT_SIZE || "1048576", 10),
  },

  worker: {
    concurrency: parseInt(process.env.WORKER_CONCURRENCY || "5", 10),
    maxRetries: parseInt(process.env.WORKER_MAX_RETRIES || "3", 10),
  },

  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || "60000", 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX || "10", 10),
  },

  log: {
    level: process.env.LOG_LEVEL || "info",
  },
} as const;

if (config.env === "production") {
  const requiredEnvVars = ["DB_PASSWORD", "REDIS_HOST"];
  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      throw new Error(`Missing required environment variable: ${envVar}`);
    }
  }
}
