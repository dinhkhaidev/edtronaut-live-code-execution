import Docker from "dockerode";
import { EXECUTION_LIMITS, LANGUAGE_IMAGES } from "../config/constants";
import { ExecutionResult } from "../types";
import { ExecutionError } from "../types/errors";
import { logger } from "../utils/logger";

const docker = new Docker();

export class DockerService {
  //in-memory cache: track which images are ready
  //once verified, no need to check Docker API again
  private imageCache: Set<string> = new Set();

  async execute(code: string, language: string): Promise<ExecutionResult> {
    const image = LANGUAGE_IMAGES[language as keyof typeof LANGUAGE_IMAGES];
    if (!image) {
      throw new ExecutionError(`Unsupported language: ${language}`);
    }

    const startTime = Date.now();
    logger.info("Starting Docker execution", {
      language,
      image,
      codeLength: code.length,
    });

    try {
      //ensure image exists
      const imageCheckStart = Date.now();
      await this.ensureImage(image);
      logger.debug("Image check completed", {
        image,
        duration: Date.now() - imageCheckStart,
      });

      //create container
      const containerCreateStart = Date.now();
      const cmd = this.getExecutionCommand(language, code);
      logger.debug("Creating container", { command: cmd });

      const container = await docker.createContainer({
        Image: image,
        Cmd: cmd,
        AttachStdout: true,
        AttachStderr: true,
        NetworkDisabled: true,
        HostConfig: {
          Memory: EXECUTION_LIMITS.MEMORY_MB * 1024 * 1024,
          CpuQuota: EXECUTION_LIMITS.CPU_QUOTA,
          AutoRemove: true, //auto cleanup after execution
          ReadonlyRootfs: false,
          PidsLimit: 50, //limit number of processes
        },
      });

      logger.info("Container created", {
        containerId: container.id,
        createDuration: Date.now() - containerCreateStart,
      });

      //start and wait with timeout
      const startExecTime = Date.now();
      await container.start();
      logger.debug("Container started", { containerId: container.id });

      const result = await Promise.race([
        this.collectOutput(container),
        this.timeout(EXECUTION_LIMITS.TIMEOUT_MS),
      ]);

      const execDuration = Date.now() - startExecTime;
      const duration = Date.now() - startTime;

      logger.info("Execution completed", {
        containerId: container.id,
        execDuration,
        totalDuration: duration,
        exitCode: result.exitCode,
        stdoutLength: result.stdout.length,
        stderrLength: result.stderr.length,
      });

      //cleanup (AutoRemove handles this automatically)
      try {
        const cleanupStart = Date.now();
        //try to stop gracefully, AutoRemove will handle removal
        await container.stop({ t: 1 }).catch(() => {
          //already stopped, that's fine
        });
        logger.debug("Container stopped (AutoRemove will clean up)", {
          containerId: container.id,
          cleanupDuration: Date.now() - cleanupStart,
        });
      } catch (e: any) {
        //container might already be stopped/removed by AutoRemove
        logger.debug("Container already cleaned up", {
          containerId: container.id,
        });
      }

      return {
        ...result,
        duration,
      };
    } catch (error: any) {
      const duration = Date.now() - startTime;

      if (error.message === "TIMEOUT") {
        logger.warn("Execution timeout", { language, duration });
        throw new ExecutionError("Execution timeout exceeded");
      }

      logger.error("Docker execution error", {
        language,
        error: error.message,
      });
      throw new ExecutionError(error.message);
    }
  }

  private async ensureImage(image: string): Promise<void> {
    //check in-memory cache first (fast)
    if (this.imageCache.has(image)) {
      logger.debug("Image verified from cache", { image });
      return;
    }

    try {
      //check if image exists locally (Docker API call)
      await docker.getImage(image).inspect();
      logger.debug("Image exists locally, adding to cache", { image });
      this.imageCache.add(image); //cache it
      return;
    } catch (error) {
      //image not found locally, need to pull
      logger.info("Pulling image (this may take a moment)...", { image });

      const pullPromise = new Promise<void>((resolve, reject) => {
        docker.pull(image, (err: any, stream: any) => {
          if (err) return reject(err);

          //track progress
          let lastLog = Date.now();
          stream.on("data", (_chunk: Buffer) => {
            //log progress every 5 seconds to avoid spam
            if (Date.now() - lastLog > 5000) {
              logger.debug("Pull in progress...", { image });
              lastLog = Date.now();
            }
          });

          docker.modem.followProgress(
            stream,
            (err: any) => {
              if (err) return reject(err);
              logger.info("Image pulled successfully", { image });
              this.imageCache.add(image); //cache after successful pull
              resolve();
            },
            (progress: any) => {
              //optional: log detailed progress for debugging
              if (
                progress.status &&
                progress.status.includes("Download complete")
              ) {
                logger.debug("Layer downloaded", {
                  image,
                  id: progress.id,
                });
              }
            },
          );
        });
      });

      //add timeout for pull operation (5 minutes max)
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(
          () => reject(new Error("Image pull timeout (5 minutes)")),
          5 * 60 * 1000,
        );
      });

      await Promise.race([pullPromise, timeoutPromise]);
    }
  }

  private getExecutionCommand(language: string, code: string): string[] {
    const escapedCode = code.replace(/'/g, "'\\''");

    switch (language) {
      case "python":
        return ["python", "-c", code];
      case "javascript":
        return ["node", "-e", code];
      case "java":
        return [
          "sh",
          "-c",
          `echo '${escapedCode}' > Main.java && javac Main.java && java Main`,
        ];
      default:
        throw new ExecutionError(`Unsupported language: ${language}`);
    }
  }

  private async collectOutput(
    container: Docker.Container,
  ): Promise<ExecutionResult> {
    const stream = await container.attach({
      stream: true,
      stdout: true,
      stderr: true,
    });

    let stdout = "";
    let stderr = "";
    let dataChunks = 0;

    return new Promise((resolve, reject) => {
      container.wait((err: any, data: any) => {
        if (err) return reject(err);

        logger.debug("Container finished", {
          containerId: container.id.substring(0, 12),
          exitCode: data.StatusCode,
          stdoutLength: stdout.length,
          stderrLength: stderr.length,
          chunksReceived: dataChunks,
        });

        resolve({
          stdout: this.truncateOutput(stdout),
          stderr: this.truncateOutput(stderr),
          duration: 0, // Will be set by caller
          exitCode: data.StatusCode,
        });
      });

      stream.on("data", (chunk: Buffer) => {
        dataChunks++;
        const str = chunk.toString("utf8");
        //docker multiplexes stdout/stderr
        //first byte indicates stream type (1=stdout, 2=stderr)
        if (chunk[0] === 1) {
          stdout += str.slice(8);
        } else if (chunk[0] === 2) {
          stderr += str.slice(8);
        }
      });

      stream.on("error", (err: any) => {
        reject(err);
      });
    });
  }

  private truncateOutput(output: string): string {
    if (output.length > EXECUTION_LIMITS.MAX_OUTPUT_SIZE) {
      return (
        output.slice(0, EXECUTION_LIMITS.MAX_OUTPUT_SIZE) +
        "\n... (output truncated)"
      );
    }
    return output;
  }

  private timeout(ms: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => reject(new Error("TIMEOUT")), ms);
    });
  }

  async checkDockerConnection(): Promise<boolean> {
    try {
      await docker.ping();
      return true;
    } catch (error) {
      logger.error("Docker connection check failed", { error });
      return false;
    }
  }

  /**
   * Pre-pull all language images to optimize first execution
   * Call this during worker startup
   * Non-blocking: continues even if some images fail to pull
   */
  async prePullImages(): Promise<void> {
    const images = Object.values(LANGUAGE_IMAGES);
    logger.info("Pre-pulling Docker images...", { count: images.length });

    const startTime = Date.now();
    const pullPromises = images.map(async (image) => {
      const imageStart = Date.now();
      try {
        await this.ensureImage(image);
        const duration = Date.now() - imageStart;
        logger.info("Image ready", { image, duration });
        return { image, success: true, duration };
      } catch (error: any) {
        const duration = Date.now() - imageStart;
        logger.error("Failed to pull image", {
          image,
          error: error.message,
          duration,
        });
        return { image, success: false, error: error.message, duration };
      }
    });

    //use allSettled to ensure all pulls complete independently
    const results = await Promise.allSettled(pullPromises);
    const totalDuration = Date.now() - startTime;

    //extract results
    const outcomes = results
      .map((r) => (r.status === "fulfilled" ? r.value : null))
      .filter((v) => v !== null);

    const successful = outcomes.filter((r) => r.success);
    const failed = outcomes.filter((r) => !r.success);

    //summary
    logger.info("Image pre-pull summary", {
      total: images.length,
      successful: successful.length,
      failed: failed.length,
      totalDuration,
      cachedImages: this.imageCache.size,
    });

    if (successful.length > 0) {
      logger.info("Ready images (cached in memory)", {
        images: successful.map((r) => r.image),
      });
    }

    if (failed.length > 0) {
      logger.warn("Failed images (will pull on-demand)", {
        images: failed.map((r) => r.image),
      });
    }
  }

  /**
   * Clear image cache - useful for testing or if images need to be re-verified
   */
  clearImageCache(): void {
    const size = this.imageCache.size;
    this.imageCache.clear();
    logger.info("Image cache cleared", { previousSize: size });
  }

  /**
   * Get cached images for monitoring
   */
  getCachedImages(): string[] {
    return Array.from(this.imageCache);
  }
}

export const dockerService = new DockerService();
