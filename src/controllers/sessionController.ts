import { Request, Response } from "express";
import { sessionService } from "../services/sessionService";
import { asyncHandler } from "../middlewares/asyncHandler";

export class SessionController {
  createSession = asyncHandler(async (req: Request, res: Response) => {
    const { language, template_code } = req.body;
    const user_id = req.headers["x-user-id"] as string;

    const result = await sessionService.createSession({
      language,
      template_code,
      user_id,
    });

    res.status(201).json(result);
  });

  updateSession = asyncHandler(async (req: Request, res: Response) => {
    const { session_id } = req.params;
    const { source_code } = req.body;

    const result = await sessionService.autosaveCode(session_id, source_code);

    res.json(result);
  });

  getSession = asyncHandler(async (req: Request, res: Response) => {
    const { session_id } = req.params;

    const session = await sessionService.getSession(session_id);

    res.json(session);
  });

  deleteSession = asyncHandler(async (req: Request, res: Response) => {
    const { session_id } = req.params;

    const result = await sessionService.deleteSession(session_id);

    res.json(result);
  });
}

export const sessionController = new SessionController();
