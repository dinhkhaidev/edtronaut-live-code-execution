import { CodeSanitizer } from "../../utils/sanitizer";

describe("CodeSanitizer", () => {
  describe("Python Code Validation", () => {
    it("should reject code with os import", () => {
      const code = 'import os\nos.system("rm -rf /")';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with subprocess import", () => {
      const code = 'import subprocess\nsubprocess.call(["ls"])';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with sys import", () => {
      const code = "import sys\nsys.exit(0)";
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with eval", () => {
      const code = 'eval("print(1)")';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with exec", () => {
      const code = 'exec("x = 1")';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with file operations", () => {
      const code = 'open("/etc/passwd", "r")';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should accept safe Python code", () => {
      const code = 'print("Hello, World!")\nx = 5 + 3\nprint(x)';
      const result = CodeSanitizer.validate(code, "python");

      expect(result.valid).toBe(true);
      expect(result.reason).toBeUndefined();
    });
  });

  describe("JavaScript Code Validation", () => {
    it("should reject code with fs require", () => {
      const code = 'const fs = require("fs");\nfs.readFileSync("/etc/passwd");';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with child_process require", () => {
      const code = 'const cp = require("child_process");\ncp.exec("ls");';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with net require", () => {
      const code = 'const net = require("net");';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with eval", () => {
      const code = 'eval("console.log(1)")';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with Function constructor", () => {
      const code = 'const fn = new Function("return 1")';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with process.exit", () => {
      const code = "process.exit(0)";
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should accept safe JavaScript code", () => {
      const code =
        'console.log("Hello");\nconst x = [1, 2, 3].map(n => n * 2);';
      const result = CodeSanitizer.validate(code, "javascript");

      expect(result.valid).toBe(true);
      expect(result.reason).toBeUndefined();
    });
  });

  describe("Java Code Validation", () => {
    it("should reject code with Runtime.getRuntime()", () => {
      const code = 'Runtime.getRuntime().exec("ls");';
      const result = CodeSanitizer.validate(code, "java");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with ProcessBuilder", () => {
      const code = 'ProcessBuilder pb = new ProcessBuilder("ls");';
      const result = CodeSanitizer.validate(code, "java");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should reject code with System.exit", () => {
      const code = "System.exit(0);";
      const result = CodeSanitizer.validate(code, "java");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Dangerous operation detected");
    });

    it("should accept safe Java code", () => {
      const code = 'System.out.println("Hello");\nint x = 5 + 3;';
      const result = CodeSanitizer.validate(code, "java");

      expect(result.valid).toBe(true);
      expect(result.reason).toBeUndefined();
    });
  });

  describe("General Validation", () => {
    it("should reject empty code", () => {
      const result = CodeSanitizer.validate("   \n  \t  ", "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toBe("Code cannot be empty");
    });

    it("should reject code exceeding max length", () => {
      const longCode = "x = 1\n".repeat(10000); // > 10KB
      const result = CodeSanitizer.validate(longCode, "python");

      expect(result.valid).toBe(false);
      expect(result.reason).toContain("Code too long");
    });

    it("should reject unsupported language", () => {
      const code = 'print("test")';
      const result = CodeSanitizer.validate(code, "ruby");

      expect(result.valid).toBe(false);
      expect(result.reason).toBe("Unsupported language");
    });
  });

  describe("Output Sanitization", () => {
    it("should truncate long output", () => {
      const longOutput = "x".repeat(2000);
      const result = CodeSanitizer.sanitizeOutput(longOutput, 1000);

      expect(result.length).toBeLessThan(longOutput.length);
      expect(result).toContain("(output truncated)");
    });

    it("should not truncate short output", () => {
      const shortOutput = "Hello, World!";
      const result = CodeSanitizer.sanitizeOutput(shortOutput, 1000);

      expect(result).toBe(shortOutput);
    });
  });
});
