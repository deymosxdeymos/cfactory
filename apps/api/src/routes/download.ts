import { Hono } from "hono";
import { processedAttachmentName } from "@cfactory/shared";
import type { JobStore } from "../job-store";

export function createDownloadRoute(jobStore: JobStore): Hono {
  const route = new Hono();

  route.get("/:job_id/download", async (c) => {
    const job = await jobStore.getJob(c.req.param("job_id"));

    if (!job) {
      return c.json({ error: "job not found." }, 404);
    }

    if (job.status !== "completed") {
      return c.json({ error: "image is not ready for download." }, 409);
    }

    const file = Bun.file(job.output_path);
    if (!(await file.exists())) {
      return c.json({ error: "processed image file is missing." }, 500);
    }

    return new Response(file, {
      headers: {
        "Content-Type": "image/webp",
        "Content-Disposition": `attachment; filename="${processedAttachmentName(job.original_filename)}"`,
      },
    });
  });

  return route;
}
