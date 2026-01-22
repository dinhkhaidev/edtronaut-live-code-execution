import { sessionRepository } from "../repositories/SessionRepository";
import { redisConnection } from "../config/redis";
import { TEMPLATE_CODE, SUPPORTED_LANGUAGES } from "../config/constants";
import { CreateSessionDto } from "../types";
import { NotFoundError, ValidationError } from "../types/errors";
import { logger } from "../utils/logger";

export class SessionService {
  private saveQueue = new Map<string, NodeJS.Timeout>();
  private readonly AUTOSAVE_DELAY = 5000; // 5 seconds
  private readonly CODE_CACHE_TTL = 300; // 5 minutes

  async createSession(data: CreateSessionDto) {
    if (!SUPPORTED_LANGUAGES.includes(data.language as any)) {
      throw new ValidationError(
        `Unsupported language. Supported: ${SUPPORTED_LANGUAGES.join(", ")}`,
      );
    }

    if (!data.template_code) {
      data.template_code =
        TEMPLATE_CODE[data.language as keyof typeof TEMPLATE_CODE];
    }

    logger.info("Creating new session", { language: data.language });

    const session = await sessionRepository.create(data);

    return {
      session_id: session.id,
      status: session.status,
    };
  }

  async autosaveCode(sessionId: string, sourceCode: string) {
    logger.debug("Autosaving session code", { sessionId });

    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Session");
    }

    await redisConnection.set(
      `session:${sessionId}:code`,
      sourceCode,
      "EX",
      this.CODE_CACHE_TTL,
    );

    if (this.saveQueue.has(sessionId)) {
      clearTimeout(this.saveQueue.get(sessionId)!);
    }

    const timeout = setTimeout(async () => {
      try {
        await sessionRepository.update(sessionId, sourceCode);
        this.saveQueue.delete(sessionId);
        logger.debug("Session code persisted to DB", { sessionId });
      } catch (error) {
        logger.error("Failed to persist session code", { sessionId, error });
      }
    }, this.AUTOSAVE_DELAY);

    this.saveQueue.set(sessionId, timeout);

    return {
      session_id: sessionId,
      status: session.status,
    };
  }

  async getSession(sessionId: string) {
    const session = await sessionRepository.findById(sessionId);
    if (!session) {
      throw new NotFoundError("Session");
    }

    try {
      const cachedCode = await redisConnection.get(`session:${sessionId}:code`);
      if (cachedCode) {
        session.sourceCode = cachedCode;
      }
    } catch (error) {
      logger.warn("Failed to get cached code", { sessionId, error });
    }

    return session;
  }

  async deleteSession(sessionId: string) {
    const deleted = await sessionRepository.delete(sessionId);
    if (!deleted) {
      throw new NotFoundError("Session");
    }

    if (this.saveQueue.has(sessionId)) {
      clearTimeout(this.saveQueue.get(sessionId)!);
      this.saveQueue.delete(sessionId);
    }

    //clean up Redis cache
    await redisConnection.del(`session:${sessionId}:code`);

    return { success: true };
  }

  //flush all pending saves (useful for graceful shutdown)
  async flushPendingSaves() {
    logger.info("Flushing pending session saves", {
      count: this.saveQueue.size,
    });

    const promises: Promise<void>[] = [];

    for (const [sessionId, timeout] of this.saveQueue.entries()) {
      clearTimeout(timeout);

      //get code from Redis and save to DB
      promises.push(
        (async () => {
          try {
            const code = await redisConnection.get(`session:${sessionId}:code`);
            if (code) {
              await sessionRepository.update(sessionId, code);
            }
          } catch (error) {
            logger.error("Failed to flush session save", { sessionId, error });
          }
        })(),
      );
    }

    await Promise.allSettled(promises);
    this.saveQueue.clear();
  }
}

export const sessionService = new SessionService();
