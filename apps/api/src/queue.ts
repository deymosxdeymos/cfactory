import { Queue } from "bullmq";
import { IMAGE_QUEUE_NAME, type ProcessImageJobData } from "@cfactory/shared";
import type Redis from "ioredis";

export interface ImageJobQueue {
  add(data: ProcessImageJobData): Promise<void>;
  close(): Promise<void>;
}

export class BullImageJobQueue implements ImageJobQueue {
  private readonly queue: Queue<ProcessImageJobData>;

  constructor(connection: Redis) {
    this.queue = new Queue<ProcessImageJobData>(IMAGE_QUEUE_NAME, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 1000,
        },
        removeOnComplete: {
          age: 86_400,
          count: 1000,
        },
        removeOnFail: {
          age: 604_800,
          count: 5000,
        },
      },
    });
  }

  async add(data: ProcessImageJobData): Promise<void> {
    await this.queue.add("process-image", data);
  }

  async close(): Promise<void> {
    await this.queue.close();
  }
}
