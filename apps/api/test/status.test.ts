import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MAX_UPLOAD_BYTES } from "@cfactory/shared";
import sharp from "sharp";
import { createApiTestContext, createWebpBytes, type ApiTestContext } from "./test-utils";

let tempDir = "";

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "cfactory-api-"));
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

async function apiContext(maxUploadBytes = MAX_UPLOAD_BYTES): Promise<ApiTestContext> {
  return createApiTestContext(tempDir, { maxUploadBytes });
}

describe("GET /api/config", () => {
  test("returns active upload limit", async () => {
    const context = await apiContext(12345);
    try {
      const response = await context.app.request("/api/config");

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ max_upload_bytes: 12345 });
    } finally {
      await context.close();
    }
  });
});

describe("GET /api/jobs/:job_id", () => {
  test("unknown job status returns 404", async () => {
    const context = await apiContext();
    try {
      const response = await context.app.request("/api/jobs/missing");

      expect(response.status).toBe(404);
    } finally {
      await context.close();
    }
  });

  test("completed job status includes download URL", async () => {
    const context = await apiContext();
    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await context.jobStore.createJob({
        job_id: jobId,
        status: "completed",
        original_filename: "sample.png",
        input_mime_type: "image/png",
        input_path: join(tempDir, "uploads", `${jobId}.png`),
        output_path: join(tempDir, "processed", `${jobId}.webp`),
        created_at: now,
        updated_at: now,
        completed_at: now,
      });

      const response = await context.app.request(`/api/jobs/${jobId}`);
      const payload = await response.json();

      expect(response.status).toBe(200);
      expect(payload).toEqual(
        expect.objectContaining({
          job_id: jobId,
          status: "completed",
          download_url: `/api/jobs/${jobId}/download`,
        }),
      );
    } finally {
      await context.close();
    }
  });
});

describe("GET /api/jobs/:job_id/download", () => {
  test("completed job downloads the processed WebP attachment", async () => {
    const context = await apiContext();
    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();
    const outputPath = join(tempDir, "processed", `${jobId}.webp`);
    try {
      await writeFile(outputPath, await createWebpBytes());

      await context.jobStore.createJob({
        job_id: jobId,
        status: "completed",
        original_filename: "sample.png",
        input_mime_type: "image/png",
        input_path: join(tempDir, "uploads", `${jobId}.png`),
        output_path: outputPath,
        created_at: now,
        updated_at: now,
        completed_at: now,
      });

      const response = await context.app.request(`/api/jobs/${jobId}/download`);

      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/webp");
      expect(response.headers.get("Content-Disposition")).toBe(
        'attachment; filename="sample-processed.webp"',
      );
      const output = Buffer.from(await response.arrayBuffer());
      expect((await sharp(output).metadata()).format).toBe("webp");
    } finally {
      await context.close();
    }
  });

  test("download before completion returns 409", async () => {
    const context = await apiContext();
    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await context.jobStore.createJob({
        job_id: jobId,
        status: "processing",
        original_filename: "sample.png",
        input_mime_type: "image/png",
        input_path: join(tempDir, "uploads", `${jobId}.png`),
        output_path: join(tempDir, "processed", `${jobId}.webp`),
        created_at: now,
        updated_at: now,
      });

      const response = await context.app.request(`/api/jobs/${jobId}/download`);
      expect(response.status).toBe(409);
    } finally {
      await context.close();
    }
  });

  test("completed job with missing processed file returns 500", async () => {
    const context = await apiContext();
    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();
    try {
      await context.jobStore.createJob({
        job_id: jobId,
        status: "completed",
        original_filename: "sample.png",
        input_mime_type: "image/png",
        input_path: join(tempDir, "uploads", `${jobId}.png`),
        output_path: join(tempDir, "processed", `${jobId}.webp`),
        created_at: now,
        updated_at: now,
        completed_at: now,
      });

      const response = await context.app.request(`/api/jobs/${jobId}/download`);
      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: "processed image file is missing." });
    } finally {
      await context.close();
    }
  });
});
