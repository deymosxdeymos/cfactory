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

function appWithMemory(maxUploadBytes = MAX_UPLOAD_BYTES) {
  const jobStore = new MemoryJobStore();
  const queue = new MemoryQueue();
  const app = createApp({
    config: testConfig({
      uploadDir: join(tempDir, "uploads"),
      processedDir: join(tempDir, "processed"),
      maxUploadBytes,
    }),
    jobStore,
    queue,
  });

  return { app, jobStore, queue };
}

function formWithFile(file?: File): FormData {
  const form = new FormData();
  if (file) {
    form.set("image", file);
  }
  return form;
}

class FailingQueue extends MemoryQueue {
  override async add(): Promise<void> {
    throw new Error("queue unavailable");
  }
}

describe("POST /api/jobs", () => {
  test("missing file returns 400", async () => {
    const { app } = appWithMemory();
    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "multipart field 'image' is required." });
  });

  test("unsupported MIME type returns 415", async () => {
    const { app } = appWithMemory();
    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(new File(["hello"], "note.txt", { type: "text/plain" })),
    });

    expect(response.status).toBe(415);
  });

  test("oversized file returns 413", async () => {
    const { app } = appWithMemory(5);
    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(
        new File([new Uint8Array([137, 80, 78, 71, 1, 2])], "sample.png", { type: "image/png" }),
      ),
    });

    expect(response.status).toBe(413);
  });

  test("file at maximum upload size returns 202", async () => {
    const { app } = appWithMemory(5);
    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(
        new File([new Uint8Array([137, 80, 78, 71, 1])], "sample.png", { type: "image/png" }),
      ),
    });

    expect(response.status).toBe(202);
  });

  test("valid upload returns 202 and queues work", async () => {
    const { app, jobStore, queue } = appWithMemory();
    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(
        new File([new Uint8Array([137, 80, 78, 71])], "sample.png", { type: "image/png" }),
      ),
    });

    const payload = await response.json();

    expect(response.status).toBe(202);
    expect(payload.status).toBe("pending");
    expect(typeof payload.job_id).toBe("string");
    expect(queue.jobs).toHaveLength(1);

    const stored = await jobStore.getJob(payload.job_id);
    expect(stored?.status).toBe("pending");
    expect(stored?.original_filename).toBe("sample.png");
  });

  test("queue failure cleans up the pending job", async () => {
    const jobStore = new MemoryJobStore();
    const app = createApp({
      config: testConfig({
        uploadDir: join(tempDir, "uploads"),
        processedDir: join(tempDir, "processed"),
      }),
      jobStore,
      queue: new FailingQueue(),
    });

    const response = await app.request("/api/jobs", {
      method: "POST",
      body: formWithFile(
        new File([new Uint8Array([137, 80, 78, 71])], "sample.png", { type: "image/png" }),
      ),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "unable to queue image for processing. please try again.",
    });
    expect(jobStore.jobs).toHaveLength(0);
  });
});
