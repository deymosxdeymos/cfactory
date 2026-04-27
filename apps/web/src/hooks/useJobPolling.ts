import { useEffect } from "react";
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { JobStatusResponse } from "@cfactory/shared";
import { fetchJobStatus } from "../api";
import { pollDelays } from "../constants";
import { sameJobStatus } from "../job-status";

export function useJobPolling({
  job,
  pollAttempt,
  currentJobIdRef,
  setJob,
  setPollAttempt,
  setSubmitError,
}: {
  job: JobStatusResponse | null;
  pollAttempt: number;
  currentJobIdRef: RefObject<string | null>;
  setJob: Dispatch<SetStateAction<JobStatusResponse | null>>;
  setPollAttempt: Dispatch<SetStateAction<number>>;
  setSubmitError: Dispatch<SetStateAction<string | null>>;
}) {
  const jobId = job?.job_id;
  const jobStatus = job?.status;

  useEffect(() => {
    if (!jobId || jobStatus === "completed" || jobStatus === "failed") return;

    const delay = pollDelays[Math.min(pollAttempt, pollDelays.length - 1)];
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const next = await fetchJobStatus(jobId, controller.signal);
        if (currentJobIdRef.current !== jobId) return;

        setJob((current) => {
          if (current?.job_id !== jobId) return current;
          return sameJobStatus(current, next) ? current : next;
        });
        setSubmitError(null);
        setPollAttempt((attempt) => attempt + 1);
      } catch (pollError) {
        if (pollError instanceof DOMException && pollError.name === "AbortError") return;
        if (currentJobIdRef.current !== jobId) return;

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
  }, [currentJobIdRef, jobId, jobStatus, pollAttempt, setJob, setPollAttempt, setSubmitError]);
}
