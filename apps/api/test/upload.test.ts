import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { MAX_UPLOAD_BYTES } from "@cfactory/shared";
import { createApiTestContext, createImageFile, type ApiTestContext } from "./test-utils";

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

function formWithFile(file?: File): FormData {
  const form = new FormData();
  if (file) {
    form.set("image", file);
  }
  return form;
}

describe("POST /api/jobs", () => {
  test("missing file returns 400", async () => {
    const context = await apiContext();
    try {
      const response = await context.app.request("/api/jobs", {
        method: "POST",
        body: formWithFile(),
      });

      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "multipart field 'image' is required." });
    } finally {
      await context.close();
    }
  });

  test("unsupported MIME type returns 415", async () => {
    const context = await apiContext();
    try {
      const response = await context.app.request("/api/jobs", {
        method: "POST",
        body: formWithFile(new File(["hello"], "note.txt", { type: "text/plain" })),
      });

      expect(response.status).toBe(415);
    } finally {
      await context.close();
    }
  });

  test("oversized file returns 413", async () => {
    const image = await createImageFile({ filename: "sample.png", mimeType: "image/png" });
    const context = await apiContext(image.size - 1);
    try {
      const response = await context.app.request("/api/jobs", {
        method: "POST",
        body: formWithFile(image),
      });

      expect(response.status).toBe(413);
    } finally {
      await context.close();
    }
  });

  test("file at maximum upload size returns 202", async () => {
    const image = await createImageFile({ filename: "sample.png", mimeType: "image/png" });
    const context = await apiContext(image.size);
    try {
      const response = await context.app.request("/api/jobs", {
        method: "POST",
        body: formWithFile(image),
      });

      expect(response.status).toBe(202);
    } finally {
      await context.close();
    }
  });

  test("valid upload returns 202 and queues work", async () => {
    const context = await apiContext();
    const image = await createImageFile({ filename: "sample.png", mimeType: "image/png" });
    try {
      const response = await context.app.request("/api/jobs", {
        method: "POST",
        body: formWithFile(image),
      });

      const payload = await response.json();

      expect(response.status).toBe(202);
      expect(payload.status).toBe("pending");
      expect(typeof payload.job_id).toBe("string");
      expect(context.queue.jobs).toEqual([
        expect.objectContaining({
          job_id: payload.job_id,
        }),
      ]);

      const stored = await context.jobStore.getJob(payload.job_id);
      expect(stored?.status).toBe("pending");
      expect(stored?.original_filename).toBe("sample.png");
    } finally {
      await context.close();
    }
  });
});
