# Cfactory Image Processor

Minimal async image-processing app built with Bun, Hono, BullMQ, Redis, Sharp, React, and Vite.

```text
Browser -> Hono API -> BullMQ/Redis -> Bun Worker -> Sharp -> WebP file
Browser -> Hono API -> status/download endpoints -> WebP file
```

## Stack

- React + Vite render the upload/status UI.
- Hono runs the Bun API and keeps request handling small.
- BullMQ + Redis provide async queueing, retries, and short-lived job metadata.
- Sharp resizes images and converts them to WebP.
- Docker Compose starts Redis, API, worker, and web services together.
- `bun:test` covers upload/status behavior and image processing.

PostgreSQL and Prisma are intentionally omitted. The assignment needs async processing, not durable relational business data. Redis hashes are enough for demo job metadata; a production system would move durable job history to PostgreSQL and image files to S3 or equivalent object storage.

## Run With Docker

```bash
bun install
docker compose up --build
```

Open:

- Web: http://localhost:5173
- API health: http://localhost:4000/health

## Local Development

Start Redis first:

```bash
docker compose up redis
```

Then run services in separate terminals:

```bash
bun install
bun run dev:api
bun run dev:worker
bun run dev:web
```

Open http://localhost:5173, upload a JPG/PNG/WebP image up to 20MB, wait for the status to reach `completed`, then download the generated WebP file. The API health check is available at http://localhost:4000/health.

## Demo Checklist

1. Start the stack with Docker Compose or the local development commands above.
2. Open the web UI at http://localhost:5173.
3. Upload a large JPG, PNG, or WebP image.
4. Confirm the UI immediately shows a `job_id` with `pending` status in the uploader message and queue panel.
5. Watch the status poll through `processing` to `completed`.
6. Download the processed WebP image from the completed job panel.
7. Try an invalid file type or a file over 20MB to see a clear validation error.

## Environment

Copy `.env.example` if you want explicit local overrides. Local defaults are:

```env
REDIS_URL=redis://localhost:6379
UPLOAD_DIR=./storage/uploads
PROCESSED_DIR=./storage/processed
MAX_UPLOAD_BYTES=20971520
VITE_API_BASE_URL=http://localhost:4000
```

Docker uses `/app/storage/uploads` and `/app/storage/processed` on a shared `image-storage` volume mounted into the API and worker.

## API

### `POST /api/jobs`

Multipart form upload with field name `image`. Accepts JPG, PNG, or WebP up to 20MB.

```json
{
  "job_id": "uuid",
  "status": "pending"
}
```

Returns `202` and queues the image. The API does not process images inline.

### `GET /api/jobs/:job_id`

Returns Redis-backed job metadata. Completed jobs include:

```json
{
  "job_id": "uuid",
  "status": "completed",
  "download_url": "/api/jobs/uuid/download"
}
```

Unknown jobs return `404`.

### `GET /api/jobs/:job_id/download`

- Unknown job: `404`
- Not completed: `409`
- Completed but missing file: `500`
- Completed and file exists: returns `image/webp`

## Worker

The BullMQ worker marks jobs as `processing`, runs Sharp, then marks jobs as `completed` or `failed` after final retry. Queue options use three attempts with exponential backoff starting at 1000ms.

BullMQ keeps job state in Redis, so if processing throws, the job is retried by another available worker attempt. Failed jobs are retained for up to 7 days or 5000 entries, and completed jobs are retained for up to 24 hours or 1000 entries. This is enough for the demo flow while keeping Redis from growing without bound.

Processing behavior:

- Auto-rotate from image metadata
- Resize longest side to 1280px
- Preserve aspect ratio
- Avoid upscaling
- Convert to WebP at quality 80

## Quality Checks And Tests

Run the full local quality gate:

```bash
bun run check
```

This runs Oxlint, Oxfmt in check mode, and TypeScript project-reference typechecking.

Run unit tests:

```bash
bun test
```

Optional Redis integration smoke test:

```bash
docker compose up redis
RUN_REDIS_INTEGRATION=1 bun test apps/worker/test/integration-smoke.test.ts
```

Useful individual commands:

```bash
bun run lint
bun run lint:fix
bun run format
bun run format:check
bun run typecheck
```
