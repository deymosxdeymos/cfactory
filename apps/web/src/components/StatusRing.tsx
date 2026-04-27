import type { JobStatus } from "@cfactory/shared";

type StatusRingProps = {
  status: JobStatus | "idle";
  progress: number;
};

export function StatusRing({ status, progress }: StatusRingProps) {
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
