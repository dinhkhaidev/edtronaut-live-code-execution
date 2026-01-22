import { CodeSession, CodeSessionModel } from "../models/CodeSession";
import { redisConnection } from "../config/redis";
import { CreateSessionDto } from "../types";
import { logger } from "../utils/logger";

export interface ISessionRepository {
  create(data: CreateSessionDto): Promise<CodeSession>;
  findById(id: string): Promise<CodeSession | null>;
  update(id: string, sourceCode: string): Promise<void>;
  delete(id: string): Promise<boolean>;
}

export class SessionRepository implements ISessionRepository {
  private readonly CACHE_TTL = 600; // 10 minutes
  private readonly CACHE_PREFIX = "session:";

  async create(data: CreateSessionDto): Promise<CodeSession> {
    const session = await CodeSessionModel.create(data);

    await this.cacheSession(session);

    return session;
  }

  async findById(id: string): Promise<CodeSession | null> {
    try {
      const cached = await redisConnection.get(`${this.CACHE_PREFIX}${id}`);
      if (cached) {
        logger.debug("Session cache hit", { sessionId: id });
        const data = JSON.parse(cached);
        return new CodeSession(
          data.id,
          data.language,
          data.source_code,
          data.template_code,
          data.status,
          data.user_id,
          new Date(data.created_at),
          new Date(data.updated_at),
        );
      }
    } catch (error) {
      logger.warn("Cache read error", { error });
    }

    //fallback to database
    const session = await CodeSessionModel.findById(id);

    if (session) {
      await this.cacheSession(session);
    }

    return session;
  }

  async update(id: string, sourceCode: string): Promise<void> {
    await CodeSessionModel.updateCode(id, sourceCode);

    await this.invalidateCache(id);
  }

  async delete(id: string): Promise<boolean> {
    const deleted = await CodeSessionModel.deleteById(id);

    if (deleted) {
      await this.invalidateCache(id);
    }

    return deleted;
  }

  private async cacheSession(session: CodeSession): Promise<void> {
    try {
      await redisConnection.set(
        `${this.CACHE_PREFIX}${session.id}`,
        JSON.stringify(session.toJSON()),
        "EX",
        this.CACHE_TTL,
      );
    } catch (error) {
      logger.warn("Cache write error", { error });
    }
  }

  private async invalidateCache(id: string): Promise<void> {
    try {
      await redisConnection.del(`${this.CACHE_PREFIX}${id}`);
    } catch (error) {
      logger.warn("Cache invalidation error", { error });
    }
  }
}

export const sessionRepository = new SessionRepository();
