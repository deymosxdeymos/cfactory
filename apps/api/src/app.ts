import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import type { AppConfigResponse } from "@cfactory/shared";
import type { ApiConfig } from "./config";
import type { JobStore } from "./job-store";
import type { ImageJobQueue } from "./queue";
import { createDownloadRoute } from "./routes/download";
import { createStatusRoute } from "./routes/status";
import { createUploadRoute } from "./routes/upload";

export interface AppDeps {
  config: ApiConfig;
  jobStore: JobStore;
  queue: ImageJobQueue;
}

export function createApp(deps: AppDeps): Hono {
  const app = new Hono();

  app.use("*", cors());

  app.get("/health", (c) => c.json({ ok: true }));
  app.get("/api/config", (c) =>
    c.json({
      max_upload_bytes: deps.config.maxUploadBytes,
    } satisfies AppConfigResponse),
  );

  app.route("/api/jobs", createUploadRoute(deps));
  app.route("/api/jobs", createDownloadRoute(deps.jobStore));
  app.route("/api/jobs", createStatusRoute(deps.jobStore));

  app.onError((error, c) => {
    if (error instanceof HTTPException) {
      return error.getResponse();
    }

    console.error(error);
    return c.json({ error: "Internal server error." }, 500);
  });

  return app;
}
