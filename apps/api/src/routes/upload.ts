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
  type SupportedImageMimeType,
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

type ValidatedImageFile = File & { type: SupportedImageMimeType };

function validateImageUpload(image: unknown, maxUploadBytes: number): Response | null {
  if (!(image instanceof File)) {
    return Response.json({ error: "multipart field 'image' is required." }, { status: 400 });
  }

  if (image.size === 0) {
    return Response.json({ error: "uploaded image must not be empty." }, { status: 400 });
  }

  if (image.size > maxUploadBytes) {
    return Response.json(
      { error: `image must be ${formatUploadLimit(maxUploadBytes)} or smaller.` },
      { status: 413 },
    );
  }

  if (!isSupportedImageMimeType(image.type)) {
    return Response.json(
      { error: "unsupported image type. use JPG, PNG, or WebP." },
      { status: 415 },
    );
  }

  return null;
}

function buildStoredJob({
  image,
  jobId,
  inputPath,
  outputPath,
}: {
  image: ValidatedImageFile;
  jobId: string;
  inputPath: string;
  outputPath: string;
}): StoredImageJob {
  const now = new Date().toISOString();

  return {
    job_id: jobId,
    status: "pending",
    original_filename: cleanFilename(image.name),
    input_mime_type: image.type,
    input_path: inputPath,
    output_path: outputPath,
    created_at: now,
    updated_at: now,
  };
}

async function cleanupFailedUpload(
  jobStore: JobStore,
  jobId: string,
  inputPath: string,
): Promise<void> {
  await Promise.all([
    unlink(inputPath).catch(() => undefined),
    jobStore.deleteJob(jobId).catch(() => undefined),
  ]);
}

export function createUploadRoute({ config, jobStore, queue }: UploadRouteDeps): Hono {
  const route = new Hono();

  route.use(
    "*",
    bodyLimit({
      maxSize: config.maxUploadBytes + MULTIPART_UPLOAD_OVERHEAD_BYTES,
      onError: (c) =>
        c.json(
          { error: `image must be ${formatUploadLimit(config.maxUploadBytes)} or smaller.` },
          413,
        ),
    }),
  );

  route.post("/", async (c) => {
    const body = await c.req.parseBody();
    const image = body.image;

    const validationError = validateImageUpload(image, config.maxUploadBytes);
    if (validationError) return validationError;

    const imageFile = image as ValidatedImageFile;
    const jobId = crypto.randomUUID();
    const extension = IMAGE_EXTENSION_BY_MIME_TYPE[imageFile.type];
    const inputPath = join(config.uploadDir, `${jobId}.${extension}`);
    const outputPath = join(config.processedDir, `${jobId}.webp`);
    const job = buildStoredJob({ image: imageFile, jobId, inputPath, outputPath });

    await Bun.write(inputPath, imageFile);

    try {
      await jobStore.createJob(job);
      await queue.add({
        job_id: jobId,
        input_path: inputPath,
        output_path: outputPath,
      });
    } catch {
      await cleanupFailedUpload(jobStore, jobId, inputPath);
      return c.json({ error: "unable to queue image for processing. please try again." }, 503);
    }

    const response: UploadResponse = {
      job_id: jobId,
      status: "pending",
    };

    return c.json(response, 202);
  });

  return route;
}
