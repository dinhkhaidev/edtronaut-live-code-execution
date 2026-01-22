import { Request, Response } from "express";
import { executionService } from "../services/executionService";
import { asyncHandler } from "../middlewares/asyncHandler";

export class ExecutionController {
  submitExecution = asyncHandler(async (req: Request, res: Response) => {
    const { session_id } = req.params;
    const idempotency_key = req.headers["idempotency-key"] as string;

    const result = await executionService.submitExecution(
      session_id,
      idempotency_key,
    );

    res.status(202).json(result);
  });

  getExecution = asyncHandler(async (req: Request, res: Response) => {
    const { execution_id } = req.params;

    const execution = await executionService.getExecution(execution_id);

    res.json(execution);
  });

  getExecutionsBySession = asyncHandler(async (req: Request, res: Response) => {
    const { session_id } = req.params;

    const executions =
      await executionService.getExecutionsBySession(session_id);

    res.json({ executions });
  });
}

export const executionController = new ExecutionController();
