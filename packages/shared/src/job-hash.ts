import type { StoredImageJob } from "./types";

export function jobKey(jobId: string): string {
  return `job:${jobId}`;
}

export function removeUndefinedJobFields(values: Partial<StoredImageJob>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Record<string, string>;
}

export function updatedJobFields(patch: Partial<StoredImageJob>): Record<string, string> {
  return removeUndefinedJobFields({
    ...patch,
    updated_at: patch.updated_at ?? new Date().toISOString(),
  });
}
