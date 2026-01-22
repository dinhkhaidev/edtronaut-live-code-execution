import { prisma } from "../config/prisma";
import { CreateSessionDto } from "../types";
import { SUPPORTED_LANGUAGES, SESSION_STATUS } from "../config/constants";
import { ValidationError } from "../types/errors";
import { CodeSession as PrismaCodeSession } from "@prisma/client";

/**
 * Domain Model: Represents a code session entity with business logic
 */
export class CodeSession {
  constructor(
    public id: string,
    public language: string,
    public sourceCode: string | null,
    public templateCode: string | null,
    public status: string,
    public userId: string | null,
    public createdAt: Date,
    public updatedAt: Date,
  ) {}

  /**
   * Check if session is active
   */
  isActive(): boolean {
    return this.status === SESSION_STATUS.ACTIVE;
  }

  /**
   * Check if session has code to execute
   */
  hasCode(): boolean {
    return !!this.sourceCode && this.sourceCode.trim().length > 0;
  }

  /**
   * Get code to execute (prioritize source_code, fallback to template)
   */
  getExecutableCode(): string {
    return this.sourceCode || this.templateCode || "";
  }

  /**
   * Validate session data
   */
  validate(): void {
    if (!SUPPORTED_LANGUAGES.includes(this.language as any)) {
      throw new ValidationError(`Unsupported language: ${this.language}`);
    }
  }

  /**
   * Convert to plain object (for API responses)
   */
  toJSON() {
    return {
      id: this.id,
      language: this.language,
      source_code: this.sourceCode || undefined,
      template_code: this.templateCode || undefined,
      status: this.status,
      user_id: this.userId || undefined,
      created_at: this.createdAt,
      updated_at: this.updatedAt,
    };
  }

  /**
   * Create domain model from Prisma model
   */
  static fromPrisma(prismaModel: PrismaCodeSession): CodeSession {
    return new CodeSession(
      prismaModel.id,
      prismaModel.language,
      prismaModel.sourceCode,
      prismaModel.templateCode,
      prismaModel.status,
      prismaModel.userId,
      prismaModel.createdAt,
      prismaModel.updatedAt,
    );
  }
}

/**
 * Data Access Layer: Prisma-based database operations for CodeSession
 */
export class CodeSessionModel {
  static async create(data: CreateSessionDto): Promise<CodeSession> {
    const session = await prisma.codeSession.create({
      data: {
        language: data.language,
        templateCode: data.template_code || "",
        sourceCode: data.template_code || "",
        userId: data.user_id,
      },
    });
    return CodeSession.fromPrisma(session);
  }

  static async findById(id: string): Promise<CodeSession | null> {
    const session = await prisma.codeSession.findUnique({
      where: { id },
    });
    return session ? CodeSession.fromPrisma(session) : null;
  }

  static async updateCode(id: string, sourceCode: string): Promise<void> {
    await prisma.codeSession.update({
      where: { id },
      data: { sourceCode },
    });
  }

  static async updateStatus(id: string, status: string): Promise<void> {
    await prisma.codeSession.update({
      where: { id },
      data: { status },
    });
  }

  static async deleteById(id: string): Promise<boolean> {
    try {
      await prisma.codeSession.delete({
        where: { id },
      });
      return true;
    } catch (error) {
      return false;
    }
  }
}
