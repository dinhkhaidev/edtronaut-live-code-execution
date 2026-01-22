import { config } from "./index";

export const EXECUTION_LIMITS = {
  TIMEOUT_MS: config.execution.timeoutMs,
  MEMORY_MB: config.execution.memoryMb,
  CPU_QUOTA: config.execution.cpuQuota,
  MAX_OUTPUT_SIZE: config.execution.maxOutputSize,
};

export const LANGUAGE_IMAGES = {
  python: "python:3.11-slim",
  javascript: "node:18-alpine",
  java: "openjdk:17.0.1-jdk-slim",
} as const;

export const SUPPORTED_LANGUAGES = Object.keys(LANGUAGE_IMAGES) as Array<
  keyof typeof LANGUAGE_IMAGES
>;

export const EXECUTION_STATUS = {
  QUEUED: "QUEUED",
  RUNNING: "RUNNING",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  TIMEOUT: "TIMEOUT",
} as const;

export const SESSION_STATUS = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
} as const;

export const TEMPLATE_CODE = {
  python: '# Write your Python code here\nprint("Hello, World!")',
  javascript:
    '// Write your JavaScript code here\nconsole.log("Hello, World!");',
  java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, World!");\n  }\n}',
} as const;
