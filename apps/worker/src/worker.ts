import { unlink } from "node:fs/promises";
import { Worker, type Job } from "bullmq";
import { IMAGE_QUEUE_NAME, type ProcessImageJobData } from "@cfactory/shared";
import type Redis from "ioredis";
import { processImage } from "./image-processor";
import type { JobStore } from "./job-store";

export interface ImageWorkerOptions {
  concurrency?: number;
  queueName?: string;
}

export function createImageWorker(
  connection: Redis,
  jobStore: JobStore,
  options: ImageWorkerOptions = {},
): Worker<ProcessImageJobData> {
  const worker = new Worker<ProcessImageJobData>(
    options.queueName ?? IMAGE_QUEUE_NAME,
    async (job: Job<ProcessImageJobData>) => {
      const now = new Date().toISOString();
      await jobStore.updateJob(job.data.job_id, {
        status: "processing",
        started_at: now,
        updated_at: now,
      });

      await processImage(job.data.input_path, job.data.output_path);

      const completedAt = new Date().toISOString();
      await jobStore.updateJob(job.data.job_id, {
        status: "completed",
        completed_at: completedAt,
        updated_at: completedAt,
      });

      await unlink(job.data.input_path).catch(() => undefined);
    },
    { connection, concurrency: options.concurrency ?? 1 },
  );

  worker.on("failed", async (job, error) => {
    if (!job) return;

    const attempts = job.opts.attempts ?? 1;
    if (job.attemptsMade < attempts) return;

    await Promise.all([
      unlink(job.data.input_path).catch(() => undefined),
      unlink(job.data.output_path).catch(() => undefined),
    ]);

    await jobStore.updateJob(job.data.job_id, {
      status: "failed",
      error: error.message,
      updated_at: new Date().toISOString(),
    });
  });

  worker.on("error", (error) => {
    console.error("Worker error:", error);
  });

  return worker;
}
