import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MAX_UPLOAD_BYTES } from "@cfactory/shared";
import { createApp } from "../src/app";
import { MemoryJobStore, MemoryQueue, testConfig } from "./test-utils";

let tempDir = "";

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "cfactory-api-"));
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

function appWithStore(maxUploadBytes = MAX_UPLOAD_BYTES) {
  const jobStore = new MemoryJobStore();
  const app = createApp({
    config: testConfig({
      uploadDir: join(tempDir, "uploads"),
      processedDir: join(tempDir, "processed"),
      maxUploadBytes,
    }),
    jobStore,
    queue: new MemoryQueue(),
  });

  return { app, jobStore };
}

describe("GET /api/config", () => {
  test("returns active upload limit", async () => {
    const { app } = appWithStore(12345);
    const response = await app.request("/api/config");

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ max_upload_bytes: 12345 });
  });
});

describe("GET /api/jobs/:job_id", () => {
  test("unknown job status returns 404", async () => {
    const { app } = appWithStore();
    const response = await app.request("/api/jobs/missing");

    expect(response.status).toBe(404);
  });
});

describe("GET /api/jobs/:job_id/download", () => {
  test("download before completion returns 409", async () => {
    const { app, jobStore } = appWithStore();
    const now = new Date().toISOString();

    await jobStore.createJob({
      job_id: "job-1",
      status: "processing",
      original_filename: "sample.png",
      input_mime_type: "image/png",
      input_path: join(tempDir, "uploads", "job-1.png"),
      output_path: join(tempDir, "processed", "job-1.webp"),
      created_at: now,
      updated_at: now,
    });

    const response = await app.request("/api/jobs/job-1/download");
    expect(response.status).toBe(409);
  });

  test("completed job with missing processed file returns 500", async () => {
    const { app, jobStore } = appWithStore();
    const now = new Date().toISOString();

    await jobStore.createJob({
      job_id: "job-1",
      status: "completed",
      original_filename: "sample.png",
      input_mime_type: "image/png",
      input_path: join(tempDir, "uploads", "job-1.png"),
      output_path: join(tempDir, "processed", "job-1.webp"),
      created_at: now,
      updated_at: now,
      completed_at: now,
    });

    const response = await app.request("/api/jobs/job-1/download");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "processed image file is missing." });
  });
});
