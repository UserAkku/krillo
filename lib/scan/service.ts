import { monitoringPlan } from '@/lib/billing/monitoring';
import { reserve } from './guest';
import { prisma } from '@/lib/prisma';
import { normalizeInput } from '@/lib/engine/net';
import { runAudit } from '@/lib/engine/run';
import { persistScan, type PersistedScan } from '@/lib/engine/evidence';
import type { AuditResult } from '@/lib/engine/types';

/**
 * The one way a scan runs: the evidence engine, then one transaction that stores
 * the audit with every artefact, check result and finding. Both /api/scan (the
 * landing page) and /api/audit (dashboard re-runs) come through here, so there is
 * no second engine that could write a number without evidence.
 */

export const FREE_DAILY_LIMIT = 10;

export type ScanOutcome =
  | { ok: true; result: AuditResult; stored: PersistedScan }
  | { ok: false; status: number; error: string };

export async function dailyLimitReached(userId: string): Promise<boolean> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { auditsToday: true, lastAuditDate: true } });
  const sameDay = user?.lastAuditDate?.toDateString() === new Date().toDateString();
  const count = sameDay ? (user?.auditsToday ?? 0) : 0;
  return count >= FREE_DAILY_LIMIT && count >= (await monitoringPlan(userId)).limit;
}

export async function runAndStoreScan(input: string, actor: string | { ipHash: string }, options: { scheduled?: boolean; signal?: AbortSignal } = {}): Promise<ScanOutcome> {
  let target: string;
  try {
    target = normalizeInput(input);
  } catch {
    return { ok: false, status: 400, error: 'That does not look like a domain' };
  }
  const userId = typeof actor === "string" ? actor : null;
  if (userId && !options.scheduled && await dailyLimitReached(userId)) {
    return { ok: false, status: 429, error: `Daily audit limit reached. Try again tomorrow.` };
  }

  const slot = typeof actor === 'string' ? null : await reserve(actor.ipHash);
  if (slot?.error) return { ok: false, status: 429, error: slot.error };
  async function failed() {
    if (slot?.ipHash) {
      await prisma.anonymousLimit.updateMany({
        where: { ipHash: slot.ipHash, startedAt: slot.startedAt }, data: { failed: true },
      });
    }
  }

  let result: AuditResult;
  try {
    result = await runAudit(target, { psiKey: process.env.PAGESPEED_API_KEY });
  } catch (err) {
    await failed();
    return { ok: false, status: 502, error: err instanceof Error ? err.message : 'The audit did not run' };
  }

  options.signal?.throwIfAborted();
  let stored: PersistedScan;
  try {
    stored = await persistScan(prisma, result, { userId, isGuest: !userId });
    if (!userId) {
      await prisma.audit.update({ where: { id: stored.auditId }, data: { isPublic: true } });
      return { ok: true, result, stored };
    }
  } catch (err) {
    await failed();
    // Never show a report we could not store whole: the database refuses a result
    // without evidence, and a half-saved report would be exactly that.
    console.error('[krillo-scan] could not store the scan', err);
    return { ok: false, status: 500, error: 'The audit ran but could not be saved. Nothing was recorded; run it again.' };
  }
  console.log('[krillo-store] ' + JSON.stringify(stored));

  if (options.scheduled) return { ok: true, result, stored };
  const today = new Date().toDateString();
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { lastAuditDate: true } });
  await prisma.user.update({
    where: { id: userId },
    data: { auditsToday: user?.lastAuditDate?.toDateString() === today ? { increment: 1 } : 1, lastAuditDate: new Date() },
  });

  return { ok: true, result, stored };
}
