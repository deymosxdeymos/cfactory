import { describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Queue, Worker } from "bullmq";
import type { Worker as BullWorker } from "bullmq";
import Redis from "ioredis";
import sharp from "sharp";
import { IMAGE_QUEUE_NAME, type ProcessImageJobData } from "@cfactory/shared";
import { processImage } from "../src/image-processor";

const runIntegration = Bun.env.RUN_REDIS_INTEGRATION === "1";

describe.if(runIntegration)("Redis worker smoke test", () => {
  test("enqueues and processes one generated image", async () => {
    const tempDir = await mkdtemp(join(tmpdir(), "cfactory-integration-"));
    const redisUrl = Bun.env.REDIS_URL ?? "redis://localhost:6379";
    const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
    const queueName = `${IMAGE_QUEUE_NAME}-smoke-${crypto.randomUUID()}`;
    const queue = new Queue<ProcessImageJobData>(queueName, { connection });
    let worker: BullWorker<ProcessImageJobData> | null = null;

    try {
      const input = join(tempDir, "input.png");
      const output = join(tempDir, "output.webp");
      await sharp({
        create: {
          width: 64,
          height: 64,
          channels: 3,
          background: "#f97316",
        },
      })
        .png()
        .toFile(input);

      worker = new Worker<ProcessImageJobData>(
        queueName,
        async (job) => {
          await processImage(job.data.input_path, job.data.output_path);
        },
        { connection },
      );
      const activeWorker = worker;

      const completed = new Promise<void>((resolve, reject) => {
        activeWorker.once("completed", () => resolve());
        activeWorker.once("failed", (_job, error) => reject(error));
      });

      await queue.add("process-image", {
        job_id: "integration",
        input_path: input,
        output_path: output,
      });

      await completed;
      await worker.close();

      const metadata = await sharp(output).metadata();
      expect(metadata.format).toBe("webp");
    } finally {
      await worker?.close();
      await queue.drain(true);
      await queue.obliterate({ force: true });
      await queue.close();
      await connection.quit();
      await rm(tempDir, { recursive: true, force: true });
    }
  }, 15_000);
});
