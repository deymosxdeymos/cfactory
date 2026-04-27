import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  IMAGE_EXTENSION_BY_MIME_TYPE,
  cleanFilename,
  formatBytes,
  isSupportedImageMimeType,
  type StoredImageJob,
  type UploadResponse,
} from "@cfactory/shared";
import type { ApiConfig } from "../config";
import type { JobStore } from "../job-store";
import type { ImageJobQueue } from "../queue";

export interface UploadRouteDeps {
  config: Pick<ApiConfig, "uploadDir" | "processedDir" | "maxUploadBytes">;
  jobStore: JobStore;
  queue: ImageJobQueue;
}

const MULTIPART_UPLOAD_OVERHEAD_BYTES = 1024 * 1024;

function formatUploadLimit(bytes: number): string {
  return formatBytes(bytes).replace(" ", "");
}

export function createUploadRoute({ config, jobStore, queue }: UploadRouteDeps): Hono {
  const route = new Hono();

  route.use(
    "*",
    bodyLimit({
      maxSize: config.maxUploadBytes + MULTIPART_UPLOAD_OVERHEAD_BYTES,
      onError: (c) =>
        c.json(
          { error: `Image must be ${formatUploadLimit(config.maxUploadBytes)} or smaller.` },
          413,
        ),
    }),
  );

  route.post("/", async (c) => {
    const body = await c.req.parseBody();
    const image = body.image;

    if (!(image instanceof File)) {
      return c.json({ error: "Multipart field 'image' is required." }, 400);
    }

    if (image.size === 0) {
      return c.json({ error: "Uploaded image must not be empty." }, 400);
    }

    if (image.size > config.maxUploadBytes) {
      return c.json(
        { error: `Image must be ${formatUploadLimit(config.maxUploadBytes)} or smaller.` },
        413,
      );
    }

    if (!isSupportedImageMimeType(image.type)) {
      return c.json({ error: "Unsupported image type. Use JPG, PNG, or WebP." }, 415);
    }

    const jobId = crypto.randomUUID();
    const extension = IMAGE_EXTENSION_BY_MIME_TYPE[image.type];
    const inputPath = join(config.uploadDir, `${jobId}.${extension}`);
    const outputPath = join(config.processedDir, `${jobId}.webp`);
    const now = new Date().toISOString();

    await Bun.write(inputPath, image);

    const job: StoredImageJob = {
      job_id: jobId,
      status: "pending",
      original_filename: cleanFilename(image.name),
      input_mime_type: image.type,
      input_path: inputPath,
      output_path: outputPath,
      created_at: now,
      updated_at: now,
    };

    try {
      await jobStore.createJob(job);
      await queue.add({
        job_id: jobId,
        input_path: inputPath,
        output_path: outputPath,
      });
    } catch (error) {
      await unlink(inputPath).catch(() => undefined);
      throw error;
    }

    const response: UploadResponse = {
      job_id: jobId,
      status: "pending",
    };

    return c.json(response, 202);
  });

  return route;
}
