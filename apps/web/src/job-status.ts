import { formatBytes, isSupportedImageMimeType } from "@cfactory/shared";
import type { JobStatusResponse } from "@cfactory/shared";

const maxQueueJobs = 50;

export function validateFile(file: File, uploadLimitBytes: number | null): string | null {
  if (!isSupportedImageMimeType(file.type)) return "choose a JPG, PNG, or WebP file.";
  if (file.size === 0) return "choose a non-empty image file.";
  if (uploadLimitBytes === null) return "upload settings are still loading.";
  if (file.size > uploadLimitBytes) {
    return `choose an image that is ${formatBytes(uploadLimitBytes)} or smaller.`;
  }
  return null;
}

export function jobSummary(job: JobStatusResponse): string {
  switch (job.status) {
    case "pending":
      return `job ${job.job_id} is pending.`;
    case "processing":
      return `job ${job.job_id} is processing.`;
    case "completed":
      return `job ${job.job_id} is ready to download.`;
    case "failed":
      return `job ${job.job_id} failed${job.error ? `: ${job.error}` : "."}`;
  }
}

export function isTerminalJob(job: JobStatusResponse): boolean {
  return job.status === "completed" || job.status === "failed";
}

export function trimQueueHistory(queueJobs: JobStatusResponse[]) {
  let terminalJobs = 0;

  return queueJobs.filter((job) => {
    if (!isTerminalJob(job)) return true;

    terminalJobs += 1;
    return terminalJobs <= maxQueueJobs;
  });
}

export function sameJobStatus(left: JobStatusResponse | null, right: JobStatusResponse): boolean {
  return left?.job_id === right.job_id && left.updated_at === right.updated_at;
}
