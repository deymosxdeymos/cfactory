# Cfactory Image Processor

Async image-processing web app built with Bun, Hono, BullMQ, Redis, Sharp, React, and Vite.

```text
Browser -> Hono API -> BullMQ/Redis -> Bun Worker -> Sharp -> WebP file
Browser -> Hono API -> status/download endpoints -> WebP file
```

Users upload one JPG, PNG, or WebP image up to 20MB. The API immediately returns a `job_id`, the worker processes the image in the background, and the UI polls until the processed WebP is ready to download.

## Run With Docker

```bash
docker compose up --build
```

No local Bun install is required for Docker.

Open:

- Web: http://localhost:5173
- API health: http://localhost:4000/health

## Local Development

```bash
bun install
docker compose up redis
```

Then run these in separate terminals:

```bash
bun run dev:api
bun run dev:worker
bun run dev:web
```

## Environment

Copy `.env.example` for local overrides.

```env
NODE_ENV=development
API_PORT=4000
WEB_PORT=5173
REDIS_URL=redis://localhost:6379
UPLOAD_DIR=./storage/uploads
PROCESSED_DIR=./storage/processed
MAX_UPLOAD_BYTES=20971520
# Optional: defaults to available CPU parallelism minus one
# WORKER_CONCURRENCY=1
VITE_API_BASE_URL=http://localhost:4000
```

In Docker, API and worker share an `image-storage` volume mounted at `/app/storage`.

## API

### `POST /api/jobs`

Multipart upload with field name `image`. Accepts JPG, PNG, or WebP up to 20MB.

Returns `202` immediately:

```json
{
  "job_id": "uuid",
  "status": "pending"
}
```

### `GET /api/jobs/:job_id`

Returns job metadata and status: `pending`, `processing`, `completed`, or `failed`.

Completed jobs include:

```json
{
  "job_id": "uuid",
  "status": "completed",
  "download_url": "/api/jobs/uuid/download"
}
```

### `GET /api/jobs/:job_id/download`

Downloads the processed `image/webp` file. Returns `404` for unknown jobs and `409` if the job is not complete.

## Worker Behavior

The worker performs these steps in order:

1. Mark job as `processing`
2. Auto-rotate using image metadata
3. Resize to a maximum of 1280px on the longest side without upscaling
4. Convert to WebP at quality 80
5. Mark job as `completed` or `failed`

BullMQ retries processing errors up to three times with exponential backoff, including cases where a worker exits before the job completes. A job is marked `failed` only after its final retry fails. Failed jobs are retained for up to 7 days or 5000 entries; completed jobs for up to 24 hours or 1000 entries.

## Architecture Notes

- The API only validates uploads, stores the original file, creates job metadata, and enqueues work.
- The worker is a separate process that performs CPU-heavy Sharp processing.
- Redis stores queue state and short-lived job metadata for the demo.
- A production version would typically move durable job history to a database and files to object storage such as S3.

## Demo Flow

1. Open http://localhost:5173.
2. Upload a JPG, PNG, or WebP image.
3. Confirm the UI immediately shows a `job_id` with `pending` status.
4. Watch the status move through `processing` to `completed`.
5. Download the generated WebP file.
6. Try an invalid file or a file over 20MB to see validation errors.

## Quality Checks

```bash
bun run check
bun test
```

The API and end-to-end tests use real Redis, BullMQ, filesystem storage, and Sharp-generated images. Run them with Redis available:

```bash
docker compose up -d redis
RUN_REDIS_INTEGRATION=1 bun test
```
