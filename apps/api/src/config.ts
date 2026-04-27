import { resolve } from "node:path";
import { MAX_UPLOAD_BYTES } from "@cfactory/shared";
import { parseIntegerEnv } from "@cfactory/shared/env";
import { ensureDirs } from "@cfactory/shared/storage";

export interface ApiConfig {
  apiPort: number;
  redisUrl: string;
  uploadDir: string;
  processedDir: string;
  maxUploadBytes: number;
}

function resolvePath(raw: string): string {
  return resolve(process.cwd(), raw);
}

export function loadApiConfig(): ApiConfig {
  return {
    apiPort: parseIntegerEnv(Bun.env, "API_PORT", 4000),
    redisUrl: Bun.env.REDIS_URL ?? "redis://localhost:6379",
    uploadDir: resolvePath(Bun.env.UPLOAD_DIR ?? "./storage/uploads"),
    processedDir: resolvePath(Bun.env.PROCESSED_DIR ?? "./storage/processed"),
    maxUploadBytes: parseIntegerEnv(Bun.env, "MAX_UPLOAD_BYTES", MAX_UPLOAD_BYTES, {
      positive: true,
    }),
  };
}

export async function ensureStorageDirs(
  config: Pick<ApiConfig, "uploadDir" | "processedDir">,
): Promise<void> {
  await ensureDirs([config.uploadDir, config.processedDir]);
}
