import { availableParallelism } from "node:os";
import { resolve } from "node:path";
import { parseIntegerEnv } from "@cfactory/shared/env";
import { ensureDirs } from "@cfactory/shared/storage";

export interface WorkerConfig {
  redisUrl: string;
  uploadDir: string;
  processedDir: string;
  concurrency: number;
}

function resolvePath(raw: string): string {
  return resolve(process.cwd(), raw);
}

export function loadWorkerConfig(): WorkerConfig {
  return {
    redisUrl: Bun.env.REDIS_URL ?? "redis://localhost:6379",
    uploadDir: resolvePath(Bun.env.UPLOAD_DIR ?? "./storage/uploads"),
    processedDir: resolvePath(Bun.env.PROCESSED_DIR ?? "./storage/processed"),
    concurrency: parseIntegerEnv(
      Bun.env,
      "WORKER_CONCURRENCY",
      Math.max(1, availableParallelism() - 1),
      { positive: true },
    ),
  };
}

export async function ensureWorkerStorageDirs(
  config: Pick<WorkerConfig, "uploadDir" | "processedDir">,
): Promise<void> {
  await ensureDirs([config.uploadDir, config.processedDir]);
}
