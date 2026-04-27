import { Hono } from "hono";
import type { JobStatusResponse } from "@cfactory/shared";
import type { JobStore } from "../job-store";

export function createStatusRoute(jobStore: JobStore): Hono {
  const route = new Hono();

  route.get("/:job_id", async (c) => {
    const job = await jobStore.getJob(c.req.param("job_id"));

    if (!job) {
      return c.json({ error: "job not found." }, 404);
    }

    const response: JobStatusResponse = {
      job_id: job.job_id,
      status: job.status,
      original_filename: job.original_filename,
      input_mime_type: job.input_mime_type,
      created_at: job.created_at,
      updated_at: job.updated_at,
      started_at: job.started_at,
      completed_at: job.completed_at,
      error: job.error,
      download_url: job.status === "completed" ? `/api/jobs/${job.job_id}/download` : undefined,
    };

    return c.json(response);
  });

  return route;
}
