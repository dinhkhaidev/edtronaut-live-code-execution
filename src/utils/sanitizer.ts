export class CodeSanitizer {
  private static readonly DANGEROUS_PATTERNS = {
    python: [
      /import\s+os/gi,
      /import\s+subprocess/gi,
      /import\s+sys/gi,
      /from\s+os\s+import/gi,
      /from\s+subprocess\s+import/gi,
      /__import__/gi,
      /eval\s*\(/gi,
      /exec\s*\(/gi,
      /compile\s*\(/gi,
      /open\s*\(/gi,
      /file\s*\(/gi,
    ],
    javascript: [
      /require\s*\(\s*['"]child_process['"]\s*\)/gi,
      /require\s*\(\s*['"]fs['"]\s*\)/gi,
      /require\s*\(\s*['"]net['"]\s*\)/gi,
      /require\s*\(\s*['"]http['"]\s*\)/gi,
      /import\s+.*\s+from\s+['"]fs['"]/gi,
      /import\s+.*\s+from\s+['"]child_process['"]/gi,
      /eval\s*\(/gi,
      /Function\s*\(/gi,
      /process\.exit/gi,
    ],
    java: [
      /Runtime\.getRuntime\(\)/gi,
      /ProcessBuilder/gi,
      /System\.exit/gi,
      /java\.io\.File/gi,
      /java\.net\./gi,
    ],
  };

  private static readonly MAX_CODE_LENGTH = 10000; // 10KB

  static validate(
    code: string,
    language: string,
  ): { valid: boolean; reason?: string } {
    if (code.length > this.MAX_CODE_LENGTH) {
      return {
        valid: false,
        reason: `Code too long (max ${this.MAX_CODE_LENGTH} characters)`,
      };
    }

    if (!code.trim()) {
      return {
        valid: false,
        reason: "Code cannot be empty",
      };
    }

    //get patterns for language
    const patterns =
      this.DANGEROUS_PATTERNS[language as keyof typeof this.DANGEROUS_PATTERNS];

    if (!patterns) {
      return { valid: false, reason: "Unsupported language" };
    }

    for (const pattern of patterns) {
      if (pattern.test(code)) {
        return {
          valid: false,
          reason: `Dangerous operation detected. Code contains restricted operations.`,
        };
      }
    }

    return { valid: true };
  }

  static sanitizeOutput(output: string, maxLength: number): string {
    if (output.length > maxLength) {
      return output.slice(0, maxLength) + "\n... (output truncated)";
    }
    return output;
  }
}
