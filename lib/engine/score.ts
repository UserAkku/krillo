import { SEVERITY_PENALTY, type Finding, type Pillar } from './types';
import { MIN_MEASURED, type PillarSummary } from './pillar';

/**
 * Ordering and the one-line verdict. There is deliberately no score here: the
 * report says how many named checks passed, and which did not run.
 * Everything below is a pure function of the findings, so the same scan always
 * produces the same order and the same words.
 */

function value(f: Finding): number {
  return (f.impact * SEVERITY_PENALTY[f.severity] * f.confidence) / (1 + f.effortMinutes / 40);
}

/** Highest value first; ties broken by check id so the order never changes between renders. */
export function orderFindings(findings: Finding[]): Finding[] {
  return [...findings].sort((a, b) => value(b) - value(a) || a.id.localeCompare(b.id));
}

export function rankFindings(findings: Finding[], count = 3): Finding[] {
  const eligible = orderFindings(findings.filter((f) => f.confidence >= 0.65 && f.severity !== 'low'));
  const picked: Finding[] = [];
  const usedPillars = new Set<Pillar>();
  for (const f of eligible) {
    if (picked.length >= count) break;
    if (usedPillars.has(f.pillar) && eligible.length > count * 2) continue;
    picked.push(f);
    usedPillars.add(f.pillar);
  }
  for (const f of eligible) {
    if (picked.length >= count) break;
    if (!picked.includes(f)) picked.push(f);
  }
  return picked.slice(0, count);
}

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function buildVerdict(pillars: PillarSummary[], findings: Finding[], top: Finding[]): { headline: string; verdict: string } {
  const measured = pillars.reduce((s, p) => s + p.measured, 0);
  const total = pillars.reduce((s, p) => s + p.total, 0);
  const critical = findings.filter((f) => f.severity === 'critical').length;
  const unmeasured = pillars.filter((p) => p.state === 'not_measured');

  let headline: string;
  if (measured === 0) headline = 'We could not measure this site, so this report has no findings.';
  else if (findings.length === 0) headline = `Every one of the ${measured} checks we could measure passed.`;
  else if (critical > 0) headline = `${plural(findings.length, 'problem', 'problems')} found, ${critical} of them critical.`;
  else headline = `${plural(findings.length, 'problem', 'problems')} found, none critical.`;

  const parts: string[] = [];
  parts.push(`${measured} of ${total} checks could be measured on this scan.`);
  if (unmeasured.length) {
    parts.push(
      `${unmeasured.map((p) => p.label).join(', ')} ${unmeasured.length === 1 ? 'has' : 'have'} fewer than ${MIN_MEASURED} measured checks, so ${unmeasured.length === 1 ? 'it is' : 'they are'} shown as not measured.`,
    );
  }
  if (top[0]) parts.push(`The first thing to fix is ${lower(top[0].title)}.`);
  return { headline, verdict: parts.join(' ') };
}
