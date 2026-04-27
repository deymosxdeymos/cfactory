import type { ApiConfig } from "../src/config";
import type { JobStore } from "../src/job-store";
import type { ImageJobQueue } from "../src/queue";
import { MAX_UPLOAD_BYTES, type ProcessImageJobData, type StoredImageJob } from "@cfactory/shared";

export class MemoryJobStore implements JobStore {
  readonly jobs = new Map<string, StoredImageJob>();

  async createJob(job: StoredImageJob): Promise<void> {
    this.jobs.set(job.job_id, { ...job });
  }

  async getJob(jobId: string): Promise<StoredImageJob | null> {
    const job = this.jobs.get(jobId);
    return job ? { ...job } : null;
  }

  async updateJob(jobId: string, patch: Partial<StoredImageJob>): Promise<void> {
    const current = this.jobs.get(jobId);
    if (!current) return;
    this.jobs.set(jobId, { ...current, ...patch });
  }

  async deleteJob(jobId: string): Promise<void> {
    this.jobs.delete(jobId);
  }
}

export class MemoryQueue implements ImageJobQueue {
  readonly jobs: ProcessImageJobData[] = [];

  async add(data: ProcessImageJobData): Promise<void> {
    this.jobs.push(data);
  }

  async close(): Promise<void> {}
}

export function testConfig(overrides: Partial<ApiConfig> = {}): ApiConfig {
  return {
    apiPort: 4000,
    redisUrl: "redis://localhost:6379",
    uploadDir: overrides.uploadDir ?? "",
    processedDir: overrides.processedDir ?? "",
    maxUploadBytes: overrides.maxUploadBytes ?? MAX_UPLOAD_BYTES,
  };
}
