#!/usr/bin/env node

/**
 * 🌐 Live Code Execution API - Automated Test Script
 *
 * Quick test script để validate toàn bộ API flow tự động.
 *
 * Usage:
 *   node api-testing/test-api.js
 *
 * Options:
 *   --language python|javascript|java    (default: python)
 *   --code "your code here"              (default: Hello World)
 *   --verbose                            (show detailed logs)
 */

const BASE_URL = process.env.API_URL || "http://localhost:3000";

// 🎨 Colors for terminal output
const colors = {
  reset: "\x1b[0m",
  green: "\x1b[32m",
  blue: "\x1b[34m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
};

const log = {
  info: (msg) => console.log(`${colors.blue}ℹ${colors.reset} ${msg}`),
  success: (msg) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
  error: (msg) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
  step: (msg) => console.log(`${colors.cyan}→${colors.reset} ${msg}`),
  result: (msg) => console.log(`${colors.yellow}◉${colors.reset} ${msg}`),
};

// 🔧 Parse command line arguments
const args = process.argv.slice(2);
const getArg = (name, defaultValue) => {
  const index = args.indexOf(`--${name}`);
  return index !== -1 && args[index + 1] ? args[index + 1] : defaultValue;
};

const verbose = args.includes("--verbose");
const language = getArg("language", "python");
const customCode = getArg("code", null);

// 📝 Default code samples
const CODE_SAMPLES = {
  python: `print('Hello from Python!')
for i in range(5):
    print(f'Count: {i}')`,

  javascript: `console.log('Hello from JavaScript!');
for (let i = 0; i < 5; i++) {
    console.log(\`Count: \${i}\`);
}`,

  java: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
        for (int i = 0; i < 5; i++) {
            System.out.println("Count: " + i);
        }
    }
}`,
};

const sourceCode = customCode || CODE_SAMPLES[language] || CODE_SAMPLES.python;

// 🌐 HTTP Request helper
async function request(method, path, body = null) {
  const url = `${BASE_URL}${path}`;

  if (verbose) {
    log.info(`${method} ${url}`);
    if (body) console.log(JSON.stringify(body, null, 2));
  }

  const options = {
    method,
    headers: {
      "Content-Type": "application/json",
    },
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${JSON.stringify(data)}`);
  }

  if (verbose) {
    console.log(
      `Response (${response.status}):`,
      JSON.stringify(data, null, 2),
    );
  }

  return data;
}

// ⏱️ Sleep helper
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 🎯 Main test flow
async function runTest() {
  console.log("\n" + "=".repeat(60));
  console.log("🧪 Live Code Execution API - Automated Test");
  console.log("=".repeat(60) + "\n");

  log.info(`Base URL: ${BASE_URL}`);
  log.info(`Language: ${language}`);
  log.info(`Code length: ${sourceCode.length} characters\n`);

  try {
    // ══════════════════════════════════════════════════════════════
    // Step 1: Health Check
    // ══════════════════════════════════════════════════════════════
    log.step("Step 1: Checking API health...");
    const health = await request("GET", "/api/health");

    if (health.status !== "ok") {
      throw new Error("API is not healthy");
    }

    log.success("API is healthy\n");

    // ══════════════════════════════════════════════════════════════
    // Step 2: Create Session
    // ══════════════════════════════════════════════════════════════
    log.step("Step 2: Creating code session...");
    const createStart = Date.now();

    const session = await request("POST", "/api/code-sessions", {
      language,
      source_code: sourceCode,
    });

    const createTime = Date.now() - createStart;

    log.success(`Session created in ${createTime}ms`);
    log.result(`Session ID: ${session.session_id}`);
    log.result(`Status: ${session.status}\n`);

    const sessionId = session.session_id;

    // ══════════════════════════════════════════════════════════════
    // Step 3: Autosave Code (Update)
    // ══════════════════════════════════════════════════════════════
    log.step("Step 3: Autosaving code changes...");

    const updatedCode =
      sourceCode +
      '\nprint("Updated!")'.replace(
        'print("Updated!")',
        language === "javascript"
          ? 'console.log("Updated!");'
          : language === "java"
            ? 'System.out.println("Updated!");'
            : 'print("Updated!")',
      );

    const autosave = await request("PATCH", `/api/code-sessions/${sessionId}`, {
      language,
      source_code: updatedCode,
    });

    log.success("Code autosaved");
    log.result(`Session ID: ${autosave.session_id}`);
    log.result(`Status: ${autosave.status}\n`);

    // ══════════════════════════════════════════════════════════════
    // Step 4: Execute Code (Async)
    // ══════════════════════════════════════════════════════════════
    log.step("Step 4: Executing code (async)...");
    const execStart = Date.now();

    const execution = await request(
      "POST",
      `/api/code-sessions/${sessionId}/run`,
    );

    const execResponseTime = Date.now() - execStart;

    log.success(`Execution queued in ${execResponseTime}ms`);
    log.result(`Execution ID: ${execution.execution_id}`);
    log.result(`Status: ${execution.status}`);

    if (execResponseTime >= 500) {
      log.error(
        `⚠️  Warning: Response took ${execResponseTime}ms (should be < 500ms)`,
      );
    } else {
      log.success(`✓ Non-blocking confirmed (< 500ms)\n`);
    }

    const executionId = execution.execution_id;

    // ══════════════════════════════════════════════════════════════
    // Step 5: Poll for Result
    // ══════════════════════════════════════════════════════════════
    log.step("Step 5: Polling for execution result...");

    let result;
    let attempts = 0;
    const maxAttempts = 30;
    const pollInterval = 1000; // 1 second

    while (attempts < maxAttempts) {
      attempts++;
      result = await request("GET", `/api/executions/${executionId}`);

      process.stdout.write(
        `\r   ${colors.yellow}→${colors.reset} Polling... (attempt ${attempts}/${maxAttempts}) Status: ${result.status}   `,
      );

      if (["COMPLETED", "FAILED", "TIMEOUT"].includes(result.status)) {
        console.log(""); // New line
        break;
      }

      await sleep(pollInterval);
    }

    if (attempts >= maxAttempts) {
      throw new Error("Polling timeout - execution did not complete");
    }

    // ══════════════════════════════════════════════════════════════
    // Step 6: Display Results
    // ══════════════════════════════════════════════════════════════
    console.log("\n" + "=".repeat(60));
    console.log("📊 EXECUTION RESULTS");
    console.log("=".repeat(60) + "\n");

    log.result(`Execution ID: ${result.execution_id}`);
    log.result(`Status: ${result.status}`);
    log.result(`Execution Time: ${result.execution_time_ms}ms`);
    log.result(`Total Polling Time: ${attempts}s\n`);

    if (result.status === "COMPLETED") {
      console.log(`${colors.green}STDOUT:${colors.reset}`);
      console.log("─".repeat(60));
      console.log(result.stdout || "(empty)");
      console.log("─".repeat(60) + "\n");

      if (result.stderr) {
        console.log(`${colors.red}STDERR:${colors.reset}`);
        console.log("─".repeat(60));
        console.log(result.stderr);
        console.log("─".repeat(60) + "\n");
      }

      log.success("✓ Test completed successfully!\n");
    } else {
      log.error(`✗ Execution failed with status: ${result.status}\n`);

      if (result.error) {
        console.log(`${colors.red}ERROR:${colors.reset}`);
        console.log("─".repeat(60));
        console.log(result.error);
        console.log("─".repeat(60) + "\n");
      }

      process.exit(1);
    }

    // ══════════════════════════════════════════════════════════════
    // Summary
    // ══════════════════════════════════════════════════════════════
    console.log("=".repeat(60));
    console.log("📝 TEST SUMMARY");
    console.log("=".repeat(60));
    console.log(`Language:        ${language}`);
    console.log(`Session ID:      ${sessionId}`);
    console.log(`Execution ID:    ${executionId}`);
    console.log(`Create Time:     ${createTime}ms`);
    console.log(`Queue Time:      ${execResponseTime}ms`);
    console.log(`Execution Time:  ${result.execution_time_ms}ms`);
    console.log(
      `Total Time:      ${createTime + execResponseTime + attempts * 1000 + result.execution_time_ms}ms`,
    );
    console.log("=".repeat(60) + "\n");
  } catch (error) {
    console.log("\n");
    log.error("Test failed!");
    console.error(`${colors.red}Error:${colors.reset}`, error.message);

    if (verbose && error.stack) {
      console.error(error.stack);
    }

    console.log("\n💡 Troubleshooting:");
    console.log("  1. Check if API is running: npm run dev");
    console.log("  2. Check if worker is running: npm run worker");
    console.log("  3. Check infrastructure: docker-compose ps");
    console.log("  4. Check API health: curl http://localhost:3000/health\n");

    process.exit(1);
  }
}

// 🚀 Run the test
console.log("\n🚀 Starting API test...\n");
runTest().catch((error) => {
  console.error("Unhandled error:", error);
  process.exit(1);
});
