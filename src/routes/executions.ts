import { Router } from "express";
import { executionController } from "../controllers/executionController";
import { validateRequest } from "../middlewares/validator";
import { executionRateLimiter } from "../middlewares/rateLimiter";
import { param } from "express-validator";

const router = Router();

router.post(
  "/:session_id/run",
  executionRateLimiter,
  [
    param("session_id").isUUID().withMessage("Invalid session ID"),
    validateRequest,
  ],
  executionController.submitExecution,
);

router.get(
  "/:execution_id",
  [
    param("execution_id").isUUID().withMessage("Invalid execution ID"),
    validateRequest,
  ],
  executionController.getExecution,
);

router.get(
  "/sessions/:session_id/executions",
  [
    param("session_id").isUUID().withMessage("Invalid session ID"),
    validateRequest,
  ],
  executionController.getExecutionsBySession,
);

export default router;
