import type { ALLOWED_IMAGE_TYPES, JOB_STATUS_TIMELINE } from "./constants";

export type SupportedImageMimeType = (typeof ALLOWED_IMAGE_TYPES)[number];

export type JobStatus = (typeof JOB_STATUS_TIMELINE)[number];

export interface ImageJob {
  job_id: string;
  status: JobStatus;
  original_filename: string;
  input_mime_type: SupportedImageMimeType;
  created_at: string;
  updated_at: string;
  started_at?: string;
  completed_at?: string;
  error?: string;
}

export interface StoredImageJob extends ImageJob {
  input_path: string;
  output_path: string;
}

export interface UploadResponse {
  job_id: string;
  status: "pending";
}

export interface AppConfigResponse {
  max_upload_bytes: number;
}

export interface JobStatusResponse extends ImageJob {
  download_url?: string;
}

export interface ProcessImageJobData {
  job_id: string;
  input_path: string;
  output_path: string;
}
