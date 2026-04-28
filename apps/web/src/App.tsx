import { useEffect, useRef, useState } from "react";
import { cleanFilename, formatBytes } from "@cfactory/shared";
import type { JobStatusResponse } from "@cfactory/shared";
import { uploadImage } from "./api";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { QueueMonitor } from "./components/QueueMonitor";
import { UploadPanel } from "./components/UploadPanel";
import { useFilePreviewUrl } from "./hooks/useFilePreviewUrl";
import { useJobPolling } from "./hooks/useJobPolling";
import { useUploadConfig } from "./hooks/useUploadConfig";
import { jobSummary, trimQueueHistory, validateFile } from "./job-status";

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [jobs, setJobs] = useState<JobStatusResponse[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { uploadLimitBytes, configError } = useUploadConfig();
  const [isUploading, setIsUploading] = useState(false);
  const [pollAttemptsByJobId, setPollAttemptsByJobId] = useState<Record<string, number>>({});
  const [pollingErrorsByJobId, setPollingErrorsByJobId] = useState<Record<string, string>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);
  const messageRef = useRef<HTMLParagraphElement | null>(null);
  const uploadInFlightRef = useRef(false);

  const latestJob = jobs[0] ?? null;
  const fileError = file ? validateFile(file, uploadLimitBytes) : null;
  const filePreviewUrl = useFilePreviewUrl(file, fileError);
  const canUpload = Boolean(file && !fileError && !configError && !isUploading);
  const pollingError = Object.values(pollingErrorsByJobId)[0] ?? null;
  const messageError = submitError ?? configError ?? fileError ?? pollingError;
  const message =
    messageError ??
    (latestJob
      ? jobSummary(latestJob)
      : uploadLimitBytes === null
        ? "loading upload settings…"
        : `you can upload images up to ${formatBytes(uploadLimitBytes)}.`);

  useJobPolling({
    jobs,
    pollAttemptsByJobId,
    setJobs,
    setPollAttemptsByJobId,
    setPollingErrorsByJobId,
  });

  const hadMessageErrorRef = useRef(false);

  useEffect(() => {
    if (messageError && !hadMessageErrorRef.current) {
      messageRef.current?.scrollIntoView({ block: "nearest" });
    }
    hadMessageErrorRef.current = Boolean(messageError);
  }, [messageError]);

  function chooseFile(nextFile: File | undefined) {
    if (uploadInFlightRef.current || !nextFile) return;
    setFile(nextFile);
    setSubmitError(null);
  }

  async function submit() {
    if (uploadInFlightRef.current || !file || fileError || configError) return;

    uploadInFlightRef.current = true;
    setIsUploading(true);
    setSubmitError(null);

    try {
      const uploaded = await uploadImage(file);
      setPollAttemptsByJobId((currentAttempts) => ({ ...currentAttempts, [uploaded.job_id]: 0 }));
      const nextJob: JobStatusResponse = {
        job_id: uploaded.job_id,
        status: uploaded.status,
        original_filename: cleanFilename(file.name),
        input_mime_type: file.type as JobStatusResponse["input_mime_type"],
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setJobs((currentJobs) => trimQueueHistory([nextJob, ...currentJobs]));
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
            isUploading={isUploading}
            canUpload={canUpload}
            message={message}
            messageError={messageError}
            messageRef={messageRef}
            onChooseFile={chooseFile}
            onSubmit={() => void submit()}
          />

          <QueueMonitor jobs={jobs} pollAttemptsByJobId={pollAttemptsByJobId} />
        </div>
      </section>
    </main>
  );
}
