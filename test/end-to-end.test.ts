import { afterEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Queue } from "bullmq";
import Redis from "ioredis";
import sharp from "sharp";
import {
  IMAGE_QUEUE_NAME,
  MAX_UPLOAD_BYTES,
  type JobStatusResponse,
  type ProcessImageJobData,
  type UploadResponse,
} from "../packages/shared/src/index";
import { createApp } from "../apps/api/src/app";
import {
  createQueueRedisConnection,
  createRedisConnection as createApiRedisConnection,
  RedisJobStore as ApiRedisJobStore,
} from "../apps/api/src/job-store";
import { BullImageJobQueue } from "../apps/api/src/queue";
import {
  createRedisConnection as createWorkerRedisConnection,
  RedisJobStore as WorkerRedisJobStore,
} from "../apps/worker/src/job-store";
import { createImageWorker } from "../apps/worker/src/worker";

const runIntegration = Bun.env.RUN_REDIS_INTEGRATION === "1";
const redisUrl = Bun.env.REDIS_URL ?? "redis://localhost:6379";

let tempDir = "";

afterEach(async () => {
  if (!tempDir) return;

  await rm(tempDir, { recursive: true, force: true });
  tempDir = "";
});

function createTestQueueName(): string {
  return `${IMAGE_QUEUE_NAME}-e2e-${crypto.randomUUID()}`;
}

async function resetImageQueue(queueName: string): Promise<void> {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue<ProcessImageJobData>(queueName, { connection });

  try {
    await queue.obliterate({ force: true });
  } finally {
    await queue.close();
    await connection.quit();
  }
}

async function waitForCompletedJob(
  app: ReturnType<typeof createApp>,
  jobId: string,
): Promise<JobStatusResponse> {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const response = await app.request(`/api/jobs/${jobId}`);
    expect(response.status).toBe(200);

    const status = (await response.json()) as JobStatusResponse;
    if (status.status === "completed") return status;
    if (status.status === "failed") {
      throw new Error(status.error ?? "job failed without an error message");
    }

    await Bun.sleep(100);
  }

  throw new Error(`job ${jobId} did not complete in time`);
}

describe.if(runIntegration)("image processing end-to-end flow", () => {
  test("uploads, delegates, processes, polls, and downloads a WebP image", async () => {
    tempDir = await mkdtemp(join(tmpdir(), "cfactory-e2e-"));
    const uploadDir = join(tempDir, "uploads");
    const processedDir = join(tempDir, "processed");
    const queueName = createTestQueueName();
    await mkdir(uploadDir, { recursive: true });
    await mkdir(processedDir, { recursive: true });
    await resetImageQueue(queueName);

    const apiRedis = createApiRedisConnection(redisUrl);
    const queueRedis = createQueueRedisConnection(redisUrl);
    const workerRedis = createWorkerRedisConnection(redisUrl);
    const jobStore = new ApiRedisJobStore(apiRedis);
    const queue = new BullImageJobQueue(queueRedis, { queueName });
    const worker = createImageWorker(workerRedis, new WorkerRedisJobStore(workerRedis), {
      queueName,
    });
    let jobId = "";

    try {
      const app = createApp({
        config: {
          apiPort: 4000,
          redisUrl,
          uploadDir,
          processedDir,
          maxUploadBytes: MAX_UPLOAD_BYTES,
        },
        jobStore,
        queue,
      });

      const imageBytes = await sharp({
        create: {
          width: 2000,
          height: 1000,
          channels: 3,
          background: "#2563eb",
        },
      })
        .jpeg()
        .toBuffer();
      const form = new FormData();
      form.set(
        "image",
        new File([new Uint8Array(imageBytes)], "large sample.jpg", { type: "image/jpeg" }),
      );

      const uploadResponse = await app.request("/api/jobs", { method: "POST", body: form });
      const uploadPayload = (await uploadResponse.json()) as UploadResponse;
      jobId = uploadPayload.job_id;

      expect(uploadResponse.status).toBe(202);
      expect(uploadPayload.status).toBe("pending");
      expect(typeof uploadPayload.job_id).toBe("string");

      const completed = await waitForCompletedJob(app, jobId);
      expect(completed.download_url).toBe(`/api/jobs/${jobId}/download`);

      const downloadResponse = await app.request(`/api/jobs/${jobId}/download`);
      const outputBuffer = Buffer.from(await downloadResponse.arrayBuffer());
      const metadata = await sharp(outputBuffer).metadata();

      expect(downloadResponse.status).toBe(200);
      expect(downloadResponse.headers.get("Content-Type")).toBe("image/webp");
      expect(downloadResponse.headers.get("Content-Disposition")).toBe(
        'attachment; filename="large sample-processed.webp"',
      );
      expect(metadata.format).toBe("webp");
      expect(metadata.width).toBe(1280);
      expect(metadata.height).toBe(640);
    } finally {
      await worker.close();
      await queue.close();
      if (jobId) await jobStore.deleteJob(jobId).catch(() => undefined);
      await Promise.all([apiRedis.quit(), queueRedis.quit(), workerRedis.quit()]);
      await resetImageQueue(queueName).catch(() => undefined);
    }
  }, 15_000);
});
