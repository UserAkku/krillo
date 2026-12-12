/**
 * An audit row that never reaches "complete" is worse than one that fails: it
 * spins forever and nobody finds out. The scan pipeline runs inside the request
 * that starts it, so a row still marked running long after its last activity
 * means the work died with the function. Treat those rows as failed.
 */
export const STALE_AFTER_MS = 10 * 60 * 1000;

type MaybeAudit = {
  status?: string | null;
  jobStartedAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

const time = (value: Date | string | null | undefined): number | null => {
  if (!value) return null;
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

/** True when a pending or running audit has had no activity for STALE_AFTER_MS. */
export function isStalled(audit: MaybeAudit, now: number = Date.now()): boolean {
  if (audit.status !== "running" && audit.status !== "pending") return false;
  const lastActivity = time(audit.updatedAt) ?? time(audit.jobStartedAt);
  if (lastActivity === null) return true;
  return now - lastActivity > STALE_AFTER_MS;
}

/** The status the interface should show for a row. */
export function displayStatus(audit: MaybeAudit, now: number = Date.now()): string {
  if (isStalled(audit, now)) return "stalled";
  return audit.status ?? "pending";
}
