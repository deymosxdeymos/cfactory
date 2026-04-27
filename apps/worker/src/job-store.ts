import Redis from "ioredis";
import { jobKey, updatedJobFields, type StoredImageJob } from "@cfactory/shared";

export interface JobStore {
  updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void>;
}

export class RedisJobStore implements JobStore {
  constructor(private readonly redis: Redis) {}

  async updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void> {
    await this.redis.hset(jobKey(jobId), updatedJobFields(patch));
  }
}

export function createRedisConnection(redisUrl: string): Redis {
  return new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });
}
