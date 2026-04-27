import type { AppConfigResponse, JobStatusResponse, UploadResponse } from "@cfactory/shared";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:4000";

async function readError(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { error?: string };
    return payload.error ?? `Request failed with ${response.status}`;
  } catch {
    return `Request failed with ${response.status}`;
  }
}

export async function uploadImage(file: File, signal?: AbortSignal): Promise<UploadResponse> {
  const form = new FormData();
  form.set("image", file);

  const response = await fetch(`${API_BASE_URL}/api/jobs`, {
    method: "POST",
    body: form,
    signal,
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return response.json() as Promise<UploadResponse>;
}

export async function fetchAppConfig(signal?: AbortSignal): Promise<AppConfigResponse> {
  const response = await fetch(`${API_BASE_URL}/api/config`, { signal });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return response.json() as Promise<AppConfigResponse>;
}

export async function fetchJobStatus(
  jobId: string,
  signal?: AbortSignal,
): Promise<JobStatusResponse> {
  const response = await fetch(`${API_BASE_URL}/api/jobs/${jobId}`, { signal });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  return response.json() as Promise<JobStatusResponse>;
}

export function downloadUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}
