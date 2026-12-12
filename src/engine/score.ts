import { PILLAR_LABEL, PILLAR_WEIGHT, SEVERITY_PENALTY, type Finding, type Pillar, type PillarResult } from './types';

function penalty(f: Finding): number {
  return SEVERITY_PENALTY[f.severity] * (0.6 + 0.1 * Math.min(5, Math.max(1, f.impact))) * Math.max(0.3, Math.min(1, f.confidence));
}

export function scorePillar(findings: Finding[]): number {
  if (!findings.length) return 100;
  const sorted = [...findings].sort((a, b) => penalty(b) - penalty(a));
  let deduction = 0;
  sorted.forEach((f, i) => {
    const factor = i < 3 ? 1 : i < 6 ? 0.55 : 0.22;
    deduction += penalty(f) * factor;
  });
  deduction = Math.min(deduction, 93);
  return Math.max(7, Math.round(100 - deduction));
}

function shorten(s: string): string {
  return s.length > 62 ? s.slice(0, 59).trimEnd() + '...' : s;
}

export function pillarLine(pillar: Pillar, score: number, findings: Finding[]): string {
  const worst = [...findings].sort((a, b) => penalty(b) - penalty(a))[0];
  if (score >= 85) return pillar === 'ai' ? 'Readable by assistants' : 'Nothing serious';
  if (score >= 65) return worst ? shorten(worst.title) : 'Mostly fine';
  if (score >= 45) return worst ? shorten(worst.title) : 'Needs work';
  return worst ? shorten(worst.title) : 'Critical';
}

export function buildPillars(findings: Finding[]): PillarResult[] {
  const pillars: Pillar[] = ['ai', 'search', 'speed', 'trust'];
  return pillars.map((p) => {
    const pf = findings.filter((f) => f.pillar === p);
    const score = scorePillar(pf);
    return { pillar: p, label: PILLAR_LABEL[p], score, findings: pf, line: pillarLine(p, score, pf) };
  });
}

export function overallScore(pillars: PillarResult[]): number {
  let total = 0;
  let weight = 0;
  for (const p of pillars) {
    const w = PILLAR_WEIGHT[p.pillar];
    total += p.score * w;
    weight += w;
  }
  return Math.round(total / (weight || 1));
}

export function rankFindings(findings: Finding[], count = 3): Finding[] {
  const eligible = findings.filter((f) => f.confidence >= 0.65 && f.severity !== 'low');
  const scored = eligible.map((f) => ({
    f,
    value: (f.impact * SEVERITY_PENALTY[f.severity] * f.confidence) / (1 + f.effortMinutes / 40),
  })).sort((a, b) => b.value - a.value);
  const picked: Finding[] = [];
  const usedPillars = new Set<Pillar>();
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (usedPillars.has(f.pillar) && scored.length > count * 2) continue;
    picked.push(f);
    usedPillars.add(f.pillar);
  }
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (!picked.includes(f)) picked.push(f);
  }
  return picked.slice(0, count);
}

export function grade(score: number): string {
  if (score >= 88) return 'Solid';
  if (score >= 74) return 'Holding up';
  if (score >= 58) return 'Leaking';
  if (score >= 40) return 'Losing customers';
  return 'Critical';
}

function lower(s: string): string {
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export function buildVerdict(score: number, pillars: PillarResult[], top: Finding[]): { headline: string; verdict: string } {
  const weakest = [...pillars].sort((a, b) => a.score - b.score)[0];
  const totalMinutes = top.reduce((s, f) => s + f.effortMinutes, 0);
  const criticalCount = pillars.reduce((s, p) => s + p.findings.filter((f) => f.severity === 'critical').length, 0);

  const headline = score >= 88
    ? 'Your site is in good shape, with a few leaks left.'
    : score >= 74
      ? 'Your site holds up, but it is leaking in a few places.'
      : score >= 58
        ? 'Your site is leaking customers in several places.'
        : score >= 40
          ? 'Your site is losing customers in the places that matter most.'
          : 'Your site is leaking badly on every front.';

  const first = top[0];
  const parts: string[] = [];
  if (first) parts.push(`The costliest problem is ${lower(first.title)}.`);
  if (weakest && weakest.score < 65) parts.push(`${weakest.label} is your weakest pillar at ${weakest.score}/100.`);
  if (criticalCount > 0) parts.push(`${criticalCount} finding${criticalCount > 1 ? 's are' : ' is'} critical.`);
  if (top.length) parts.push(`The ${top.length} fixes below take about ${totalMinutes} minutes and move the score the most.`);
  return { headline, verdict: parts.join(' ') };
}
