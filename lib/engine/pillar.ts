import type { Pillar } from './types';

/**
 * The pillar rule, defined once and used by the engine, the stored report and the
 * renderer alike.
 *
 * A pillar shows "X of Y checks passed" only when at least MIN_MEASURED of its
 * checks were actually measured (pass, warn or fail backed by evidence). Below
 * that it is "not measured", with the reason each check could not run. There is
 * no 0-100 number anywhere: a count of named checks is something a reader can
 * open and verify, a score is not.
 */
export const MIN_MEASURED = 3;

export const PILLARS: Pillar[] = ['ai', 'search', 'speed', 'trust'];

export const PILLAR_NAME: Record<Pillar, string> = {
  ai: 'AI visibility',
  search: 'Search',
  speed: 'Speed',
  trust: 'Trust',
};

export interface PillarRow {
  checkId: string;
  pillar: string;
  status: string;
  reason?: string | null;
}

export interface PillarSummary {
  pillar: Pillar;
  label: string;
  state: 'measured' | 'not_measured';
  /** Checks in the catalogue for this pillar on this scan. */
  total: number;
  /** pass + warn + fail. */
  measured: number;
  passed: number;
  warned: number;
  failed: number;
  /** Checks that did not apply to this site (they are neither passes nor gaps). */
  notApplicable: number;
  /** Checks that ran without a pass or fail: not measured, errored, or informational. */
  unmeasured: Array<{ checkId: string; status: string; reason: string }>;
}

const MEASURED_STATUSES = new Set(['pass', 'warn', 'fail']);

export function summarisePillar(pillar: Pillar, rows: PillarRow[]): PillarSummary {
  const mine = rows.filter((r) => r.pillar === pillar);
  const count = (s: string) => mine.filter((r) => r.status === s).length;
  const measured = mine.filter((r) => MEASURED_STATUSES.has(r.status)).length;
  return {
    pillar,
    label: PILLAR_NAME[pillar],
    state: measured >= MIN_MEASURED ? 'measured' : 'not_measured',
    total: mine.length,
    measured,
    passed: count('pass'),
    warned: count('warn'),
    failed: count('fail'),
    notApplicable: count('not_applicable'),
    unmeasured: mine
      .filter((r) => !MEASURED_STATUSES.has(r.status) && r.status !== 'not_applicable')
      .map((r) => ({ checkId: r.checkId, status: r.status, reason: r.reason || 'No reason was recorded.' })),
  };
}

export function summarisePillars(rows: PillarRow[]): PillarSummary[] {
  return PILLARS.map((p) => summarisePillar(p, rows));
}

/** The sentence a pillar shows. Never contains a score. */
export function pillarLine(s: PillarSummary): string {
  if (s.state === 'not_measured') {
    if (s.measured === 0) return 'Not measured: none of its checks could run on this scan.';
    return `Not measured: only ${s.measured} of ${s.total} checks could run, and a pillar needs ${MIN_MEASURED}.`;
  }
  return `${s.passed} of ${s.measured} measured checks passed`;
}
