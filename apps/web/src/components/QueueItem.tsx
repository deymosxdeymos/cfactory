import type { JobStatusResponse } from "@cfactory/shared";
import { downloadUrl } from "../api";
import { failedStatusFallback, monitorStatusLabel } from "../constants";

type QueueItemProps = {
  job: JobStatusResponse;
  pollAttempt: number;
  expanded: boolean;
};

export function QueueItem({ job, pollAttempt, expanded }: QueueItemProps) {
  const downloadHref =
    job.status === "completed" && job.download_url ? downloadUrl(job.download_url) : null;

  return (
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

        <div className="queue-state" data-status={job.status} role="status" aria-live="polite">
          <span className="queue-state__icon" aria-hidden="true" />
          <span>{getStatusLabel(job, pollAttempt)}</span>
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
  );
}

function getStatusLabel(job: JobStatusResponse, pollAttempt: number) {
  switch (job.status) {
    case "completed":
      return "status: ready to download";
    case "failed":
      return `status: ${job.error ?? failedStatusFallback}`;
    case "pending":
    case "processing":
      return `status: ${monitorStatusLabel[job.status]} · poll ${pollAttempt}`;
  }
}
