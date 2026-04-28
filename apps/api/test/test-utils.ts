import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Queue } from "bullmq";
import Redis from "ioredis";
import sharp from "sharp";
import {
  IMAGE_QUEUE_NAME,
  MAX_UPLOAD_BYTES,
  type ProcessImageJobData,
  type StoredImageJob,
} from "@cfactory/shared";
import { createApp } from "../src/app";
import type { ApiConfig } from "../src/config";
import {
  createQueueRedisConnection,
  createRedisConnection,
  RedisJobStore,
  type JobStore,
} from "../src/job-store";
import { BullImageJobQueue, type ImageJobQueue } from "../src/queue";

export const runRedisIntegration = Bun.env.RUN_REDIS_INTEGRATION === "1";
export const redisUrl = Bun.env.REDIS_URL ?? "redis://localhost:6379";

export class InMemoryJobStore implements JobStore {
  private readonly jobs = new Map<string, StoredImageJob>();

  async createJob(job: StoredImageJob): Promise<void> {
    this.jobs.set(job.job_id, { ...job });
  }

  async getJob(jobId: string): Promise<StoredImageJob | null> {
    const job = this.jobs.get(jobId);
    return job ? { ...job } : null;
  }

  async updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void> {
    const job = this.jobs.get(jobId);
    if (!job) return;

    this.jobs.set(jobId, { ...job, ...patch });
  }

  async deleteJob(jobId: string): Promise<void> {
    this.jobs.delete(jobId);
  }
}

export class InMemoryImageJobQueue implements ImageJobQueue {
  readonly jobs: ProcessImageJobData[] = [];

  async add(data: ProcessImageJobData): Promise<void> {
    this.jobs.push({ ...data });
  }

  async close(): Promise<void> {}
}

export interface ApiTestContext {
  app: ReturnType<typeof createApp>;
  jobStore: InMemoryJobStore;
  queue: InMemoryImageJobQueue;
  close(): Promise<void>;
}

export interface RealApiTestContext {
  app: ReturnType<typeof createApp>;
  jobStore: RedisJobStore;
  queue: BullImageJobQueue;
  queueName: string;
  close(): Promise<void>;
}

export function createTestQueueName(): string {
  return `${IMAGE_QUEUE_NAME}-test-${crypto.randomUUID()}`;
}

export async function waitForRedisReady(redis: Redis): Promise<void> {
  if (redis.status === "ready") return;

  await new Promise<void>((resolve, reject) => {
    redis.once("ready", resolve);
    redis.once("error", reject);
  });
}

export async function resetImageQueue(queueName: string): Promise<void> {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue<ProcessImageJobData>(queueName, { connection });

  try {
    await queue.obliterate({ force: true });
  } finally {
    await queue.close();
    await connection.quit();
  }
}

function createApiConfig(tempDir: string, overrides: Partial<ApiConfig> = {}): ApiConfig {
  return {
    apiPort: 4000,
    redisUrl,
    uploadDir: join(tempDir, "uploads"),
    processedDir: join(tempDir, "processed"),
    maxUploadBytes: MAX_UPLOAD_BYTES,
    ...overrides,
  };
}

export async function createApiTestContext(
  tempDir: string,
  overrides: Partial<ApiConfig> = {},
): Promise<ApiTestContext> {
  const config = createApiConfig(tempDir, overrides);
  await mkdir(config.uploadDir, { recursive: true });
  await mkdir(config.processedDir, { recursive: true });

  const jobStore = new InMemoryJobStore();
  const queue = new InMemoryImageJobQueue();
  const app = createApp({ config, jobStore, queue });

  return {
    app,
    jobStore,
    queue,
    async close() {
      await queue.close();
    },
  };
}

export async function createRealApiTestContext(
  tempDir: string,
  overrides: Partial<ApiConfig> = {},
): Promise<RealApiTestContext> {
  const config = createApiConfig(tempDir, overrides);
  const queueName = createTestQueueName();
  await mkdir(config.uploadDir, { recursive: true });
  await mkdir(config.processedDir, { recursive: true });
  await resetImageQueue(queueName);

  const redis = createRedisConnection(config.redisUrl);
  const queueRedis = createQueueRedisConnection(config.redisUrl);
  const jobStore = new RedisJobStore(redis);
  const queue = new BullImageJobQueue(queueRedis, { queueName });
  await Promise.all([waitForRedisReady(redis), waitForRedisReady(queueRedis)]);
  await queue.waitUntilReady();
  const app = createApp({ config, jobStore, queue });

  return {
    app,
    jobStore,
    queue,
    queueName,
    async close() {
      await queue.close().catch(() => undefined);
      await Promise.all([
        redis.quit().catch(() => undefined),
        queueRedis.quit().catch(() => undefined),
      ]);
      await resetImageQueue(queueName).catch(() => undefined);
    },
  };
}

export async function countQueuedImageJobs(queueName: string, jobId?: string): Promise<number> {
  const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
  const queue = new Queue<ProcessImageJobData>(queueName, { connection });

  try {
    const jobs = await queue.getJobs(["waiting", "delayed", "paused"]);
    return jobId ? jobs.filter((job) => job.data.job_id === jobId).length : jobs.length;
  } finally {
    await queue.close();
    await connection.quit();
  }
}

export async function createImageFile({
  filename,
  mimeType,
  width = 64,
  height = 64,
}: {
  filename: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  width?: number;
  height?: number;
}): Promise<File> {
  const image = sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#2563eb",
    },
  });
  const bytes =
    mimeType === "image/jpeg"
      ? await image.jpeg().toBuffer()
      : mimeType === "image/png"
        ? await image.png().toBuffer()
        : await image.webp().toBuffer();

  return new File([new Uint8Array(bytes)], filename, { type: mimeType });
}

export async function createWebpBytes(): Promise<Buffer> {
  return sharp({
    create: {
      width: 32,
      height: 32,
      channels: 3,
      background: "#16a34a",
    },
  })
    .webp()
    .toBuffer();
}
