import Redis, { type RedisOptions } from "ioredis";
import {
  JOB_RETENTION_SECONDS,
  jobKey,
  removeUndefinedJobFields,
  updatedJobFields,
  type JobStatus,
  type StoredImageJob,
  type SupportedImageMimeType,
} from "@cfactory/shared";

export interface JobStore {
  createJob(job: StoredImageJob): Promise<void>;
  getJob(jobId: string): Promise<StoredImageJob | null>;
  updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void>;
  deleteJob(jobId: string): Promise<void>;
}

const optionalFields = ["started_at", "completed_at", "error"] as const;
const apiRedisOptions = {
  commandTimeout: 5_000,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
} satisfies RedisOptions;

const queueRedisOptions = {
  maxRetriesPerRequest: null,
} satisfies RedisOptions;

function parseStoredJob(raw: Record<string, string>): StoredImageJob | null {
  if (!raw.job_id) return null;

  const job: StoredImageJob = {
    job_id: raw.job_id,
    status: raw.status as JobStatus,
    original_filename: raw.original_filename,
    input_mime_type: raw.input_mime_type as SupportedImageMimeType,
    input_path: raw.input_path,
    output_path: raw.output_path,
    created_at: raw.created_at,
    updated_at: raw.updated_at,
  };

  for (const field of optionalFields) {
    if (raw[field]) {
      job[field] = raw[field];
    }
  }

  return job;
}

export class RedisJobStore implements JobStore {
  constructor(private readonly redis: Redis) {}

  async createJob(job: StoredImageJob): Promise<void> {
    const key = jobKey(job.job_id);
    await this.redis
      .multi()
      .hset(key, removeUndefinedJobFields(job))
      .expire(key, JOB_RETENTION_SECONDS)
      .exec();
  }

  async getJob(jobId: string): Promise<StoredImageJob | null> {
    const raw = await this.redis.hgetall(jobKey(jobId));
    return parseStoredJob(raw);
  }

  async updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void> {
    await this.redis.hset(jobKey(jobId), updatedJobFields(patch));
  }

  async deleteJob(jobId: string): Promise<void> {
    await this.redis.del(jobKey(jobId));
  }
}

export function createRedisConnection(redisUrl: string): Redis {
  return new Redis(redisUrl, apiRedisOptions);
}

export function createQueueRedisConnection(redisUrl: string): Redis {
  return new Redis(redisUrl, queueRedisOptions);
}
