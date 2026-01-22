import { Pool } from "pg";
import { config } from "./index";
import { logger } from "../utils/logger";

export const pool = new Pool({
  host: config.database.host,
  port: config.database.port,
  database: config.database.name,
  user: config.database.user,
  password: config.database.password,
  max: config.database.poolSize,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});

pool.on("connect", () => {
  logger.debug("Database connection established");
});

pool.on("error", (err) => {
  logger.error("Unexpected database error", { error: err.message });
  process.exit(-1);
});

export async function testConnection(): Promise<boolean> {
  try {
    const client = await pool.connect();
    await client.query("SELECT 1");
    client.release();
    logger.info("Database connection test successful");
    return true;
  } catch (error: any) {
    logger.error("Database connection test failed", { error: error.message });
    return false;
  }
}
