import { useEffect, useMemo, useRef, useState } from "react";
import {
  ALLOWED_IMAGE_TYPES,
  JOB_STATUS_TIMELINE,
  formatBytes,
  isSupportedImageMimeType,
  type JobStatus,
  type JobStatusResponse,
} from "@cfactory/shared";
import { downloadUrl, fetchAppConfig, fetchJobStatus, uploadImage } from "./api";

const pollDelays = [1000, 1500, 2500, 4000, 5000];

function validateFile(file: File, uploadLimitBytes: number | null): string | null {
  if (!isSupportedImageMimeType(file.type)) return "Choose a JPG, PNG, or WebP file.";
  if (file.size === 0) return "Choose a non-empty image file.";
  if (uploadLimitBytes === null) return "Upload settings are still loading.";
  if (file.size > uploadLimitBytes) {
    return `Choose an image that is ${formatBytes(uploadLimitBytes)} or smaller.`;
  }
  return null;
}

function sameJobStatus(left: JobStatusResponse | null, right: JobStatusResponse): boolean {
  return left?.job_id === right.job_id && left.updated_at === right.updated_at;
}

function stepState(step: JobStatus, current?: JobStatus): string {
  if (!current) return "idle";
  if (current === "failed") {
    if (step === "failed") return "active";
    if (step === "completed") return "idle";
    return "done";
  }
  if (step === "failed") return "idle";
  const currentIndex = JOB_STATUS_TIMELINE.indexOf(current);
  const stepIndex = JOB_STATUS_TIMELINE.indexOf(step);
  if (stepIndex < currentIndex) return "done";
  if (stepIndex === currentIndex) return "active";
  return "idle";
}

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [job, setJob] = useState<JobStatusResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [uploadLimitBytes, setUploadLimitBytes] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [pollAttempt, setPollAttempt] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messageRef = useRef<HTMLParagraphElement | null>(null);
  const currentJobIdRef = useRef<string | null>(null);
  const uploadInFlightRef = useRef(false);

  const fileError = useMemo(
    () => (file ? validateFile(file, uploadLimitBytes) : null),
    [file, uploadLimitBytes],
  );
  const canUpload = Boolean(file && !fileError && !configError && !isUploading);

  useEffect(() => {
    let ignore = false;

    async function loadConfig() {
      try {
        const config = await fetchAppConfig();
        if (ignore) return;
        setUploadLimitBytes(config.max_upload_bytes);
        setConfigError(null);
      } catch (error) {
        if (ignore) return;
        setConfigError(error instanceof Error ? error.message : "Unable to load upload settings.");
      }
    }

    void loadConfig();

    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;

    const requestedJobId = job.job_id;
    const delay = pollDelays[Math.min(pollAttempt, pollDelays.length - 1)];
    const timer = window.setTimeout(async () => {
      try {
        const next = await fetchJobStatus(requestedJobId);
        if (currentJobIdRef.current !== requestedJobId) return;

        setJob((current) => {
          if (current?.job_id !== requestedJobId) return current;
          return sameJobStatus(current, next) ? current : next;
        });
        setSubmitError(null);
        setPollAttempt((attempt) => attempt + 1);
      } catch (pollError) {
        if (currentJobIdRef.current !== requestedJobId) return;

        setSubmitError(
          pollError instanceof Error ? pollError.message : "Unable to read job status.",
        );
        setPollAttempt((attempt) => attempt + 1);
      }
    }, delay);

    return () => window.clearTimeout(timer);
  }, [job, pollAttempt]);

  function chooseFile(nextFile: File | undefined) {
    if (uploadInFlightRef.current || !nextFile) return;
    setFile(nextFile);
    setSubmitError(null);
    currentJobIdRef.current = null;
    setJob(null);
    setPollAttempt(0);
  }

  async function submit() {
    if (uploadInFlightRef.current || !file || fileError || configError) return;

    uploadInFlightRef.current = true;
    setIsUploading(true);
    setSubmitError(null);
    currentJobIdRef.current = null;
    setJob(null);

    try {
      const uploaded = await uploadImage(file);
      currentJobIdRef.current = uploaded.job_id;
      setJob({
        job_id: uploaded.job_id,
        status: uploaded.status,
        original_filename: file.name,
        input_mime_type: file.type as JobStatusResponse["input_mime_type"],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      setPollAttempt(0);
    } catch (uploadError) {
      setSubmitError(uploadError instanceof Error ? uploadError.message : "Upload failed.");
    } finally {
      uploadInFlightRef.current = false;
      setIsUploading(false);
    }
  }

  const activeStatusLabel = job?.status ?? "not queued";
  const statusMessageId = "upload-status-message";

  const messageError = submitError ?? configError ?? fileError;

  useEffect(() => {
    if (messageError) messageRef.current?.scrollIntoView({ block: "nearest" });
  }, [messageError]);

  return (
    <main className="shell">
      <section className="workspace" aria-label="Image processing workspace">
        <header className="masthead">
          <div>
            <p className="eyebrow">Async image pipeline</p>
            <h1>Cfactory WebP Processor</h1>
          </div>
          <div className="service-strip" aria-label="System stack">
            <span>React</span>
            <span>Hono</span>
            <span>BullMQ</span>
            <span>Sharp</span>
          </div>
        </header>

        <div className="grid">
          <form
            className="panel upload-panel"
            aria-label="Upload image"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="panel-heading">
              <h2>Input</h2>
              <span className="limit">JPG, PNG, WebP</span>
            </div>

            <button
              className={`dropzone ${isDragging ? "dragging" : ""}`}
              type="button"
              aria-describedby={statusMessageId}
              aria-invalid={Boolean(fileError)}
              onClick={() => inputRef.current?.click()}
              disabled={isUploading}
              onDragOver={(event) => {
                event.preventDefault();
                if (isUploading) return;
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setIsDragging(false);
                chooseFile(event.dataTransfer.files[0]);
              }}
            >
              <span className="drop-mark">WEBP</span>
              <span className="drop-title">{file ? file.name : "Drop or select an image"}</span>
              <span className="drop-meta">
                {file
                  ? `${file.type || "unknown type"} · ${formatBytes(file.size)}`
                  : "JPG, PNG, and WebP accepted"}
              </span>
            </button>

            <input
              ref={inputRef}
              className="sr-only"
              type="file"
              tabIndex={-1}
              aria-label="Choose an image to upload"
              accept={ALLOWED_IMAGE_TYPES.join(",")}
              disabled={isUploading}
              onChange={(event) => chooseFile(event.target.files?.[0])}
            />

            <button
              className="primary-action"
              type="submit"
              disabled={!canUpload}
              aria-describedby={statusMessageId}
            >
              {isUploading ? "Uploading…" : "Upload and Queue"}
            </button>

            <p
              ref={messageRef}
              id={statusMessageId}
              className={`message ${messageError ? "error" : ""}`}
              role={messageError ? "alert" : "status"}
              aria-live={messageError ? "assertive" : "polite"}
            >
              {messageError ??
                (uploadLimitBytes === null
                  ? "Loading upload settings."
                  : `Worker accepts images up to ${formatBytes(uploadLimitBytes)}.`)}
            </p>
          </form>

          <section
            className="panel status-panel"
            aria-label="Job status"
            aria-busy={Boolean(job && job.status !== "completed" && job.status !== "failed")}
          >
            <div className="panel-heading">
              <h2>Job</h2>
              <span className={`badge ${job?.status ?? "idle"}`}>
                {job?.status ?? "not queued"}
              </span>
            </div>

            <div className="job-readout">
              <span>Job ID</span>
              <strong>{job?.job_id ?? "waiting for upload"}</strong>
            </div>

            <ol className="timeline" aria-label={`Current status ${activeStatusLabel}`}>
              {JOB_STATUS_TIMELINE.map((step) => (
                <li key={step} className={`${stepState(step, job?.status)} status-${step}`}>
                  <span aria-hidden="true" />
                  <p>{step}</p>
                </li>
              ))}
            </ol>

            <div className="result-box" role="status" aria-live="polite">
              {job?.status === "completed" && job.download_url ? (
                <a className="download-action" href={downloadUrl(job.download_url)} download>
                  Download WebP
                </a>
              ) : job?.status === "failed" ? (
                <p className="failure">{job.error ?? "The worker could not process this image."}</p>
              ) : (
                <p>
                  {job
                    ? "Polling status until the worker finishes."
                    : "Queue a file to start status tracking."}
                </p>
              )}
            </div>
          </section>
        </div>
      </section>
    </main>
  );
}
