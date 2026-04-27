import { ALLOWED_IMAGE_TYPES, IMAGE_EXTENSION_BY_MIME_TYPE } from "@cfactory/shared";
import type { JobStatus } from "@cfactory/shared";

export const pollDelays = [1000, 1500, 2500, 4000, 5000];
export const statusMessageId = "upload-status-message";

export const acceptedImageExtensions = ALLOWED_IMAGE_TYPES.map(
  (type) => IMAGE_EXTENSION_BY_MIME_TYPE[type],
);

export const statusProgress: Record<JobStatus, number> = {
  pending: 18,
  processing: 64,
  completed: 100,
  failed: 100,
};

export const monitorStatusLabel: Record<Exclude<JobStatus, "completed" | "failed">, string> = {
  pending: "waiting in queue",
  processing: "converting image",
};

export const failedStatusFallback = "the job ended before producing a webp output.";
