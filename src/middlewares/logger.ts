import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import { metrics } from "../utils/metrics";

export const requestLogger = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const startTime = Date.now();

  logger.info("Incoming request", {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get("user-agent"),
  });

  res.on("finish", () => {
    const duration = Date.now() - startTime;

    logger.info("Request completed", {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
    });

    const route = req.route?.path || req.path;
    metrics.apiRequestDuration.observe(
      {
        method: req.method,
        route,
        status: res.statusCode.toString(),
      },
      duration,
    );

    metrics.apiRequestTotal.inc({
      method: req.method,
      route,
      status: res.statusCode.toString(),
    });
  });

  next();
};
