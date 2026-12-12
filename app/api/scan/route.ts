import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeInput } from "@/lib/engine/net";
import { runAudit } from "@/lib/engine/run";
import { recordEvidence } from "@/lib/engine/evidence";
import type { AuditResult } from "@/lib/engine/types";
import type { Prisma } from "@prisma/client";

export const maxDuration = 60;

const schema = z.object({ url: z.string().min(1).max(2048) });

const asJson = (value: unknown) => value as Prisma.InputJsonValue;

const PILLAR_COLUMN = {
  speed: "performanceScore",
  search: "seoScore",
  trust: "securityScore",
  ai: "uxScore",
} as const;

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ error: "That does not look like a domain" }, { status: 400 });
  }

  let target: string;
  try {
    target = normalizeInput(parsed.data.url);
  } catch {
    return NextResponse.json({ error: "That does not look like a domain" }, { status: 400 });
  }

  const session = await auth();
  const userId = session?.user?.id ?? null;

  if (!userId) {
    return NextResponse.json({ requiresLogin: true, error: "Sign in to run the audit." }, { status: 401 });
  }

  {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { plan: true, auditsToday: true, lastAuditDate: true },
    });
    const sameDay = user?.lastAuditDate?.toDateString() === new Date().toDateString();
    const count = sameDay ? (user?.auditsToday ?? 0) : 0;
    if ((user?.plan ?? "free") === "free" && count >= 10) {
      return NextResponse.json(
        { error: "Daily audit limit reached (10/day on free plan). Try again tomorrow." },
        { status: 429 },
      );
    }
  }

  let result: AuditResult;
  try {
    result = await runAudit(target, { psiKey: process.env.PAGESPEED_API_KEY });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "The audit did not run" },
      { status: 502 },
    );
  }

  let auditId: string | null = null;
  if (userId) {
    const scores: Record<string, number> = {
      overallScore: result.score,
      performanceScore: 0,
      seoScore: 0,
      securityScore: 0,
      uxScore: 0,
    };
    for (const pillar of result.pillars) {
      const column = PILLAR_COLUMN[pillar.pillar];
      if (column) scores[column] = pillar.score;
    }
    try {
      const created = await prisma.audit.create({
        data: {
          userId,
          url: result.finalUrl,
          hostname: result.host,
          faviconUrl: `${result.finalUrl.replace(/\/$/, "")}/favicon.ico`,
          isGuest: false,
          status: "complete",
          progress: 100,
          jobStartedAt: new Date(result.createdAt),
          jobCompletedAt: new Date(),
          currentStep: "Done",
          targetTitle: result.facts.title,
          targetDescription: result.facts.description,
          techStack: asJson(result.facts.tech),
          performanceData: asJson({ pillar: "speed", facts: result.facts.psi ?? null }),
          seoData: asJson({ pillars: result.pillars, facts: result.facts }),
          securityData: asJson({ verdict: result.verdict, headline: result.headline }),
          uxData: asJson({ grade: result.grade }),
          ...scores,
          issues: {
            create: result.findings.map((f) => ({
              category: f.pillar,
              severity: f.severity === "high" ? "critical" : f.severity === "low" ? "low" : "medium",
              title: f.title,
              description: `${f.evidence}\n\n${f.why}`,
              fixSuggestion: f.fix.join("\n"),
              impact: f.impact >= 3 ? "high" : f.impact === 2 ? "medium" : "low",
              effort: `${f.effortMinutes} min`,
              learnMoreUrl: f.docs ?? null,
            })),
          },
        },
      });
      auditId = created.id;

      // Every finding must carry the check that produced it and the evidence it
      // cites. If one does not, the audit is recorded but flagged, never silently
      // scored.
      const evidence = await recordEvidence(prisma, created.id, result);
      if (evidence.findingsWithoutEvidence.length > 0) {
        console.error("scan: findings without evidence", evidence.findingsWithoutEvidence);
      }

      const today = new Date().toDateString();
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { lastAuditDate: true },
      });
      await prisma.user.update({
        where: { id: userId },
        data: {
          auditsToday: user?.lastAuditDate?.toDateString() === today ? { increment: 1 } : 1,
          lastAuditDate: new Date(),
        },
      });
    } catch (err) {
      console.error("scan: could not save the audit", err);
    }
  }

  return NextResponse.json({ ...result, auditId });
}
