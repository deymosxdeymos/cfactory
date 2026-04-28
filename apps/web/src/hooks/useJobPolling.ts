import { useEffect, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import type { JobStatusResponse } from "@cfactory/shared";
import { fetchJobStatus } from "../api";
import { pollDelays } from "../constants";
import { isTerminalJob, sameJobStatus, trimQueueHistory } from "../job-status";

type PollAttemptsByJobId = Record<string, number>;

type Poller = {
  timer: number;
  controller: AbortController;
};

export function useJobPolling({
  jobs,
  pollAttemptsByJobId,
  setJobs,
  setPollAttemptsByJobId,
  setPollingErrorsByJobId,
}: {
  jobs: JobStatusResponse[];
  pollAttemptsByJobId: PollAttemptsByJobId;
  setJobs: Dispatch<SetStateAction<JobStatusResponse[]>>;
  setPollAttemptsByJobId: Dispatch<SetStateAction<PollAttemptsByJobId>>;
  setPollingErrorsByJobId: Dispatch<SetStateAction<Record<string, string>>>;
}) {
  const pollersRef = useRef<Record<string, Poller>>({});

  useEffect(() => {
    const activeJobIds = new Set<string>();

    for (const job of jobs) {
      if (!isTerminalJob(job)) activeJobIds.add(job.job_id);
    }

    for (const [jobId, poller] of Object.entries(pollersRef.current)) {
      if (!activeJobIds.has(jobId)) {
        window.clearTimeout(poller.timer);
        poller.controller.abort();
        delete pollersRef.current[jobId];
      }
    }

    for (const job of jobs) {
      if (!activeJobIds.has(job.job_id) || pollersRef.current[job.job_id]) continue;

      const attempt = pollAttemptsByJobId[job.job_id] ?? 0;
      const delay = pollDelays[Math.min(attempt, pollDelays.length - 1)];
      const controller = new AbortController();
      const timer = window.setTimeout(async () => {
        let aborted = false;

        try {
          const next = await fetchJobStatus(job.job_id, controller.signal);

          setJobs((currentJobs) =>
            trimQueueHistory(
              currentJobs.map((currentJob) =>
                currentJob.job_id === job.job_id && !sameJobStatus(currentJob, next)
                  ? next
                  : currentJob,
              ),
            ),
          );
          setPollingErrorsByJobId((currentErrors) => {
            if (!(job.job_id in currentErrors)) return currentErrors;

            const { [job.job_id]: _clearedError, ...remainingErrors } = currentErrors;
            return remainingErrors;
          });
        } catch (pollError) {
          if (pollError instanceof DOMException && pollError.name === "AbortError") {
            aborted = true;
            return;
          }

          setPollingErrorsByJobId((currentErrors) => ({
            ...currentErrors,
            [job.job_id]:
              pollError instanceof Error ? pollError.message : "unable to read job status.",
          }));
        } finally {
          delete pollersRef.current[job.job_id];

          if (!aborted) {
            setPollAttemptsByJobId((currentAttempts) => ({
              ...currentAttempts,
              [job.job_id]: (currentAttempts[job.job_id] ?? 0) + 1,
            }));
          }
        }
      }, delay);

      pollersRef.current[job.job_id] = { timer, controller };
    }
  }, [jobs, pollAttemptsByJobId, setJobs, setPollAttemptsByJobId, setPollingErrorsByJobId]);

  useEffect(() => {
    return () => {
      for (const poller of Object.values(pollersRef.current)) {
        window.clearTimeout(poller.timer);
        poller.controller.abort();
      }
      pollersRef.current = {};
    };
  }, []);
}
