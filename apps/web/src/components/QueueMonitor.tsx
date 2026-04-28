import { useEffect, useRef, useState } from "react";
import type { JobStatus, JobStatusResponse } from "@cfactory/shared";
import { statusProgress } from "../constants";
import { isTerminalJob } from "../job-status";
import { QueueEmptyState } from "./QueueEmptyState";
import { QueueItem } from "./QueueItem";
import { StatusRing } from "./StatusRing";

type QueueMonitorProps = {
  jobs: JobStatusResponse[];
  pollAttemptsByJobId: Record<string, number>;
};

export function QueueMonitor({ jobs, pollAttemptsByJobId }: QueueMonitorProps) {
  const [expanded, setExpanded] = useState(false);
  const openedJobIdRef = useRef<string | null>(null);
  const latestJob = jobs[0] ?? null;
  const visibleStatusJob = jobs.find((queuedJob) => !isTerminalJob(queuedJob)) ?? latestJob;
  const jobId = latestJob?.job_id ?? null;
  const status: JobStatus | "idle" = visibleStatusJob?.status ?? "idle";
  const progress = visibleStatusJob ? statusProgress[visibleStatusJob.status] : 0;
  const isBusy = Boolean(jobs.find((queuedJob) => !isTerminalJob(queuedJob)));
  const visibleJobs = expanded ? jobs : [];

  useEffect(() => {
    if (!jobId) {
      openedJobIdRef.current = null;
      return;
    }

    if (openedJobIdRef.current !== jobId) {
      openedJobIdRef.current = jobId;
      setExpanded(true);
    }
  }, [jobId]);

  return (
    <aside
      className="queue-monitor"
      data-status={status}
      data-expanded={expanded ? "true" : "false"}
      aria-label="Processing queue"
      aria-busy={isBusy}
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
          {visibleStatusJob ? <span>{visibleStatusJob.status}</span> : null}
        </div>

        <div className="queue-list" role="list" aria-labelledby="queue-title">
          {visibleJobs.length > 0 ? (
            visibleJobs.map((queuedJob) => (
              <QueueItem
                key={queuedJob.job_id}
                job={queuedJob}
                pollAttempt={pollAttemptsByJobId[queuedJob.job_id] ?? 0}
                expanded={expanded}
              />
            ))
          ) : expanded ? (
            <QueueEmptyState />
          ) : null}
        </div>
      </div>
    </aside>
  );
}
