import { Router } from "express";
import { sessionController } from "../controllers/sessionController";
import { validateRequest } from "../middlewares/validator";
import { body, param } from "express-validator";
import { SUPPORTED_LANGUAGES } from "../config/constants";

const router = Router();

router.post(
  "/",
  [
    body("language")
      .isString()
      .isIn(SUPPORTED_LANGUAGES)
      .withMessage(
        `Language must be one of: ${SUPPORTED_LANGUAGES.join(", ")}`,
      ),
    body("template_code")
      .optional()
      .isString()
      .withMessage("Template code must be a string"),
    validateRequest,
  ],
  sessionController.createSession,
);

router.patch(
  "/:session_id",
  [
    param("session_id").isUUID().withMessage("Invalid session ID"),
    body("source_code").isString().withMessage("Source code must be a string"),
    validateRequest,
  ],
  sessionController.updateSession,
);

router.get(
  "/:session_id",
  [
    param("session_id").isUUID().withMessage("Invalid session ID"),
    validateRequest,
  ],
  sessionController.getSession,
);

router.delete(
  "/:session_id",
  [
    param("session_id").isUUID().withMessage("Invalid session ID"),
    validateRequest,
  ],
  sessionController.deleteSession,
);

export default router;
