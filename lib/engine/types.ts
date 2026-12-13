import type { Artefact, CheckResult, EvidenceRef } from './record';
import type { PillarSummary } from './pillar';

export type Pillar = 'ai' | 'search' | 'speed' | 'trust';
export type Severity = 'critical' | 'high' | 'medium' | 'low';

export interface CodeFix {
  lang: string;
  file?: string;
  body: string;
}

export interface Finding {
  id: string;
  pillar: Pillar;
  severity: Severity;
  title: string;
  evidence: string;
  why: string;
  fix: string[];
  code?: CodeFix;
  effortMinutes: number;
  impact: number;
  confidence: number;
  pages?: string[];
  docs?: string;
  /** Where in the stored artefacts this finding's evidence lives. Never empty. */
  evidenceRefs: EvidenceRef[];
}

export interface PsiMetrics {
  lcp?: number;
  inp?: number;
  cls?: number;
  fcp?: number;
  tbt?: number;
  si?: number;
  perfScore?: number;
  source: 'field' | 'lab';
  error?: string;
}

export interface SiteFacts {
  pagesFound: number;
  pagesCrawled: number;
  pagesUnread: number;
  unreadPaths: string[];
  assetsScanned: number;
  totalWeight: number;
  title: string;
  description: string;
  tech: string[];
  psi?: PsiMetrics;
  botsBlocked?: string[];
  robotsFound: boolean;
  sitemapFound: boolean;
  https: boolean;
}

import type { BusinessLayer } from './business';

export interface AuditResult {
  id: string;
  url: string;
  finalUrl: string;
  host: string;
  createdAt: string;
  durationMs: number;
  engineVersion: string;
  fetchRegion: string;
  verdict: string;
  headline: string;
  /** Per pillar: how many checks were measured and passed, or why it was not measured. No 0-100 score. */
  pillars: PillarSummary[];
  top: Finding[];
  findings: Finding[];
  /** One result per catalogue check, in catalogue order. */
  checks: CheckResult[];
  artefacts: Artefact[];
  facts: SiteFacts;
  /** What the site says about its own business, with the evidence for each line. */
  business: BusinessLayer;
}

export const PILLAR_LABEL: Record<Pillar, string> = {
  ai: 'AI visibility',
  search: 'Search',
  speed: 'Speed',
  trust: 'Trust',
};

export const SEVERITY_PENALTY: Record<Severity, number> = {
  critical: 30,
  high: 16,
  medium: 8,
  low: 3,
};
