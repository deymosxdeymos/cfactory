export const IMAGE_QUEUE_NAME = "image-processing";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const IMAGE_EXTENSION_BY_MIME_TYPE = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export const JOB_STATUS_TIMELINE = ["pending", "processing", "completed", "failed"] as const;

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const WEBP_QUALITY = 80;

export const MAX_IMAGE_SIDE = 1280;

export const JOB_RETENTION_SECONDS = 24 * 60 * 60;
