import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  ALLOWED_IMAGE_TYPES,
  IMAGE_EXTENSION_BY_MIME_TYPE,
  formatBytes,
  isSupportedImageMimeType,
} from "@cfactory/shared";
import type { JobStatus, JobStatusResponse } from "@cfactory/shared";
import { downloadUrl, fetchAppConfig, fetchJobStatus, uploadImage } from "./api";
import logo from "./assets/logo.webp";
import thinkingLogo from "./assets/logo-thinking.webp";

const pollDelays = [1000, 1500, 2500, 4000, 5000];
const statusMessageId = "upload-status-message";

const acceptedImageExtensions = ALLOWED_IMAGE_TYPES.map(
  (type) => IMAGE_EXTENSION_BY_MIME_TYPE[type],
);

const statusProgress: Record<JobStatus, number> = {
  pending: 18,
  processing: 64,
  completed: 100,
  failed: 100,
};

const monitorStatusLabel: Record<Exclude<JobStatus, "completed" | "failed">, string> = {
  pending: "waiting in queue",
  processing: "converting image",
};

const failedStatusFallback = "the job ended before producing a webp output.";

function validateFile(file: File, uploadLimitBytes: number | null): string | null {
  if (!isSupportedImageMimeType(file.type)) return "choose a JPG, PNG, or WebP file.";
  if (file.size === 0) return "choose a non-empty image file.";
  if (uploadLimitBytes === null) return "upload settings are still loading.";
  if (file.size > uploadLimitBytes) {
    return `choose an image that is ${formatBytes(uploadLimitBytes)} or smaller.`;
  }
  return null;
}

function sameJobStatus(left: JobStatusResponse | null, right: JobStatusResponse): boolean {
  return left?.job_id === right.job_id && left.updated_at === right.updated_at;
}

function jobSummary(job: JobStatusResponse): string {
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

function Header() {
  const [formatsOpen, setFormatsOpen] = useState(false);

  return (
    <header className="topbar" aria-label="Upload options">
      <div className="formats-menu" data-open={formatsOpen ? "true" : "false"}>
        <button
          className="service-label"
          type="button"
          aria-expanded={formatsOpen}
          aria-controls="supported-formats"
          onClick={() => setFormatsOpen((open) => !open)}
        >
          <span aria-hidden="true">+</span>
          supported formats
        </button>
        <div id="supported-formats" className="service-popover" hidden={!formatsOpen}>
          <div className="service-strip cluster" aria-label="Supported image types">
            {acceptedImageExtensions.map((extension) => (
              <span key={extension}>{extension}</span>
            ))}
          </div>
        </div>
      </div>
    </header>
  );
}

function UploadArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 18V6M12 6L7.5 10.5M12 6l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Hero() {
  return (
    <section className="hero flow" aria-label="Image processing app">
      <img
        className="app-logo"
        src={logo}
        alt="Corgi postal mascot carrying photos in a WebP box"
      />
      <h1>smaller images.</h1>
      <p className="dek">convert images into optimized webp.</p>
    </section>
  );
}

function UploadPanel({
  file,
  fileError,
  filePreviewUrl,
  inputRef,
  isDragging,
  isUploading,
  canUpload,
  message,
  messageError,
  messageRef,
  onChooseFile,
  onDragStateChange,
  onSubmit,
}: {
  file: File | null;
  fileError: string | null;
  filePreviewUrl: string | null;
  inputRef: RefObject<HTMLInputElement>;
  isDragging: boolean;
  isUploading: boolean;
  canUpload: boolean;
  message: string;
  messageError: string | null;
  messageRef: RefObject<HTMLParagraphElement>;
  onChooseFile: (file: File | undefined) => void;
  onDragStateChange: (isDragging: boolean) => void;
  onSubmit: () => void;
}) {
  return (
    <form
      className="panel upload-panel flow"
      aria-label="Upload image"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <button
        className="dropzone"
        type="button"
        data-dragging={isDragging ? "true" : "false"}
        data-has-preview={filePreviewUrl ? "true" : "false"}
        aria-label={
          file
            ? `Selected file ${file.name}. Choose a different image.`
            : "Choose an image to upload"
        }
        aria-describedby={statusMessageId}
        aria-invalid={Boolean(fileError)}
        onClick={() => inputRef.current?.click()}
        disabled={isUploading}
        onDragOver={(event) => {
          event.preventDefault();
          if (!isUploading && !isDragging) onDragStateChange(true);
        }}
        onDragLeave={() => onDragStateChange(false)}
        onDrop={(event) => {
          event.preventDefault();
          onDragStateChange(false);
          onChooseFile(event.dataTransfer.files[0]);
        }}
      >
        {filePreviewUrl ? (
          <img className="dropzone__preview" src={filePreviewUrl} alt="" />
        ) : (
          <span className="dropzone__mark" aria-hidden="true">
            <UploadArrowIcon />
            <UploadArrowIcon />
          </span>
        )}
        <span className="dropzone__title">{file ? file.name : "drop image here"}</span>
        {file ? (
          <span className="dropzone__meta">
            {`${file.type || "unknown type"} · ${formatBytes(file.size)}`}
          </span>
        ) : null}
      </button>

      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        aria-label="Choose an image to upload"
        accept={ALLOWED_IMAGE_TYPES.join(",")}
        disabled={isUploading}
        tabIndex={-1}
        onChange={(event) => onChooseFile(event.target.files?.[0])}
      />

      <button
        className="button"
        type="submit"
        disabled={!canUpload}
        aria-describedby={statusMessageId}
      >
        {isUploading ? "feeding line…" : file ? "start conversion →" : "choose image first"}
      </button>

      <p
        ref={messageRef}
        id={statusMessageId}
        className="message"
        data-state={messageError ? "error" : "info"}
        role={messageError ? "alert" : "status"}
        aria-live={messageError ? "assertive" : "polite"}
      >
        {message}
      </p>
    </form>
  );
}

function QueueMonitor({
  job,
  pollAttempt,
}: {
  job: JobStatusResponse | null;
  pollAttempt: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const openedJobIdRef = useRef<string | null>(null);
  const status: JobStatus | "idle" = job?.status ?? "idle";
  const progress = job ? statusProgress[job.status] : 0;
  const downloadHref =
    job?.status === "completed" && job.download_url ? downloadUrl(job.download_url) : null;

  useEffect(() => {
    if (!job) {
      openedJobIdRef.current = null;
      return;
    }

    if (openedJobIdRef.current !== job.job_id) {
      openedJobIdRef.current = job.job_id;
      setExpanded(true);
    }
  }, [job]);

  return (
    <aside
      className="queue-monitor"
      data-status={status}
      data-expanded={expanded ? "true" : "false"}
      aria-label="Processing queue"
      aria-busy={Boolean(job && job.status !== "completed" && job.status !== "failed")}
    >
      <button
        className="queue-status-button"
        data-state={status}
        type="button"
        aria-label={expanded ? "hide processing queue" : "show processing queue"}
        aria-expanded={expanded}
        aria-controls="queue-popover"
        onClick={() => setExpanded((open) => !open)}
      >
        <StatusRing status={status} progress={progress} />
        <span className="visually-hidden">processing queue</span>
      </button>

      <div id="queue-popover" className="queue-popover" aria-hidden={!expanded}>
        <div className="queue-header">
          <h2 id="queue-title">queue</h2>
          {job ? <span>{job.status}</span> : null}
        </div>

        <div className="queue-list" role="list" aria-labelledby="queue-title">
          {job ? (
            <div className="queue-item" role="listitem">
              <div className="queue-item__body">
                <div className="queue-file">
                  <span className="queue-file__icon" aria-hidden="true">
                    ▧
                  </span>
                  <strong>{job.original_filename}</strong>
                </div>
                <div className="queue-job-id">
                  <span>job id</span>
                  <code translate="no">{job.job_id}</code>
                </div>
                <div
                  className="queue-state"
                  data-status={job.status}
                  role="status"
                  aria-live="polite"
                >
                  <span className="queue-state__icon" aria-hidden="true" />
                  <span>
                    {job.status === "completed"
                      ? "status: ready to download"
                      : job.status === "failed"
                        ? `status: ${job.error ?? failedStatusFallback}`
                        : `status: ${monitorStatusLabel[job.status]} · poll ${pollAttempt}`}
                  </span>
                </div>
              </div>
              <div className="queue-item__actions">
                {downloadHref ? (
                  <a
                    className="queue-icon-button"
                    href={downloadHref}
                    download
                    aria-label="download webp"
                    tabIndex={expanded ? undefined : -1}
                  >
                    ↓
                  </a>
                ) : null}
              </div>
            </div>
          ) : expanded ? (
            <QueueStub />
          ) : null}
        </div>
      </div>
    </aside>
  );
}

function QueueStub() {
  return (
    <div className="queue-stub">
      <img src={thinkingLogo} alt="Corgi mascot thinking" />
      <p>all quiet on the western front.</p>
      <p>drop an image and watch the magic happen.</p>
    </div>
  );
}

function StatusRing({ status, progress }: { status: JobStatus | "idle"; progress: number }) {
  const ringClassName = [
    "status-ring",
    status === "pending" ? "indeterminate" : "",
    status === "processing" ? "progressive" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <span className="queue-status-visual" aria-hidden="true">
      <svg className={ringClassName} viewBox="0 0 38 38">
        <circle
          cx="19"
          cy="19"
          r="16"
          fill="none"
          strokeDasharray={status === "pending" ? "15 5" : `${progress}, 100`}
        />
      </svg>
      <span className="queue-status-icon" data-state={status}>
        <span className="queue-status-icon__glyph">↓</span>
      </span>
    </span>
  );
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

  const fileError = file ? validateFile(file, uploadLimitBytes) : null;
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);
  const canUpload = Boolean(file && !fileError && !configError && !isUploading);
  const messageError = submitError ?? configError ?? fileError;
  const message =
    messageError ??
    (job
      ? jobSummary(job)
      : uploadLimitBytes === null
        ? "loading upload settings…"
        : `you can upload images up to ${formatBytes(uploadLimitBytes)}.`);

  useEffect(() => {
    if (!file || fileError) {
      setFilePreviewUrl(null);
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    setFilePreviewUrl(previewUrl);

    return () => URL.revokeObjectURL(previewUrl);
  }, [file, fileError]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadConfig() {
      try {
        const config = await fetchAppConfig(controller.signal);
        setUploadLimitBytes(config.max_upload_bytes);
        setConfigError(null);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setConfigError(error instanceof Error ? error.message : "unable to load upload settings.");
      }
    }

    void loadConfig();

    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") return;

    const requestedJobId = job.job_id;
    const delay = pollDelays[Math.min(pollAttempt, pollDelays.length - 1)];
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const next = await fetchJobStatus(requestedJobId, controller.signal);
        if (currentJobIdRef.current !== requestedJobId) return;

        setJob((current) => {
          if (current?.job_id !== requestedJobId) return current;
          return sameJobStatus(current, next) ? current : next;
        });
        setSubmitError(null);
        setPollAttempt((attempt) => attempt + 1);
      } catch (pollError) {
        if (pollError instanceof DOMException && pollError.name === "AbortError") return;
        if (currentJobIdRef.current !== requestedJobId) return;

        setSubmitError(
          pollError instanceof Error ? pollError.message : "unable to read job status.",
        );
        setPollAttempt((attempt) => attempt + 1);
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [job, pollAttempt]);

  useEffect(() => {
    if (messageError) messageRef.current?.scrollIntoView({ block: "nearest" });
  }, [messageError]);

  function resetMonitor() {
    if (currentJobIdRef.current === null && job === null && pollAttempt === 0) return;

    currentJobIdRef.current = null;
    setJob(null);
    setPollAttempt(0);
  }

  function chooseFile(nextFile: File | undefined) {
    if (uploadInFlightRef.current || !nextFile) return;
    setFile(nextFile);
    setSubmitError(null);
    resetMonitor();
  }

  async function submit() {
    if (uploadInFlightRef.current || !file || fileError || configError) return;

    uploadInFlightRef.current = true;
    setIsUploading(true);
    setSubmitError(null);
    resetMonitor();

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
    } catch (uploadError) {
      setSubmitError(uploadError instanceof Error ? uploadError.message : "upload failed.");
    } finally {
      uploadInFlightRef.current = false;
      setIsUploading(false);
    }
  }

  return (
    <main className="shell">
      <section className="workspace flow" aria-label="Image processing workspace">
        <Header />
        <Hero />

        <div className="app-grid flow">
          <UploadPanel
            file={file}
            fileError={fileError}
            filePreviewUrl={filePreviewUrl}
            inputRef={inputRef}
            isDragging={isDragging}
            isUploading={isUploading}
            canUpload={canUpload}
            message={message}
            messageError={messageError}
            messageRef={messageRef}
            onChooseFile={chooseFile}
            onDragStateChange={setIsDragging}
            onSubmit={() => void submit()}
          />

          <QueueMonitor job={job} pollAttempt={pollAttempt} />
        </div>
      </section>
    </main>
  );
}
