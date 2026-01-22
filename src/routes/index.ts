import { Router } from "express";
import sessionRoutes from "./sessions";
import executionRoutes from "./executions";
import healthRoutes from "./health";
import { metrics } from "../utils/metrics";

const router = Router();

router.use("/", healthRoutes);
router.use("/code-sessions", sessionRoutes);
router.use("/executions", executionRoutes);
router.use("/code-sessions", executionRoutes);

router.get("/metrics", async (_req, res) => {
  res.set("Content-Type", metrics.getRegistry().contentType);
  res.end(await metrics.getRegistry().metrics());
});

export default router;
