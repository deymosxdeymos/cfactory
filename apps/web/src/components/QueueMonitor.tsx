import { useEffect, useRef, useState } from "react";
import type { JobStatus, JobStatusResponse } from "@cfactory/shared";
import { statusProgress } from "../constants";
import { QueueEmptyState } from "./QueueEmptyState";
import { QueueItem } from "./QueueItem";
import { StatusRing } from "./StatusRing";

type QueueMonitorProps = {
  job: JobStatusResponse | null;
  pollAttempt: number;
};

export function QueueMonitor({ job, pollAttempt }: QueueMonitorProps) {
  const [expanded, setExpanded] = useState(false);
  const openedJobIdRef = useRef<string | null>(null);
  const jobId = job?.job_id ?? null;
  const status: JobStatus | "idle" = job?.status ?? "idle";
  const progress = job ? statusProgress[job.status] : 0;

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
            <QueueItem job={job} pollAttempt={pollAttempt} expanded={expanded} />
          ) : expanded ? (
            <QueueEmptyState />
          ) : null}
        </div>
      </div>
    </aside>
  );
}
