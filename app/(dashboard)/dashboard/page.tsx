import { monitoringPlan } from "@/lib/billing/monitoring";
import { reportDate } from "@/lib/report/load";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { displayStatus, isStalled } from "@/lib/audit-freshness";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");

  const [user, audits, monitoring] = await Promise.all([
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: { name: true, email: true, auditsToday: true, lastAuditDate: true, createdAt: true },
    }),
    prisma.audit.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        url: true,
        hostname: true,
        faviconUrl: true,
        status: true,
        progress: true,
        engineVersion: true,
        targetTitle: true,
        techStack: true,
        isPublic: true,
        isGuest: true,
        createdAt: true,
        updatedAt: true,
        jobStartedAt: true,
        jobCompletedAt: true,
        _count: { select: { issues: true } },
      },
    }),
    monitoringPlan(session.user.id),
  ]);

  // Per audit: how many of its checks were measured and how many passed, counted
  // from the stored results. Older audits kept no results and say so.
  const counts = await prisma.checkResult.groupBy({
    by: ["auditId", "status"],
    where: { auditId: { in: audits.filter((a) => a.engineVersion).map((a) => a.id) } },
    _count: { _all: true },
  });
  const tally = new Map<string, { passed: number; measured: number }>();
  for (const c of counts) {
    const t = tally.get(c.auditId) ?? { passed: 0, measured: 0 };
    if (c.status === "pass") t.passed += c._count._all;
    if (c.status === "pass" || c.status === "warn" || c.status === "fail") t.measured += c._count._all;
    tally.set(c.auditId, t);
  }

  const totalIssues = audits.reduce((s, a) => s + (a._count?.issues ?? 0), 0);
  const runningAudits = audits.filter((a) => ["running", "pending"].includes(displayStatus(a)));

  const serialized = audits.map(({ engineVersion, ...a }) => ({
    ...a,
    checks: engineVersion ? tally.get(a.id) ?? { passed: 0, measured: 0 } : null,
    stalled: isStalled(a),
    displayStatus: displayStatus(a),
    techStack: a.techStack as Record<string, string> | null,
    scanned: reportDate((a.status === "complete" ? a.createdAt : a.jobStartedAt ?? a.createdAt).toISOString()),
    createdAt: a.createdAt.toISOString(),
    jobCompletedAt: a.jobCompletedAt?.toISOString() ?? null,
    issueCount: a._count?.issues ?? 0,
  }));

  return (
    <DashboardClient
      user={{
        name: user?.name ?? null,
        email: user?.email ?? "",
        plan: monitoring.sites ? `Monitoring on ${monitoring.sites} site${monitoring.sites===1?"":"s"}` : "Free",
        renewal: monitoring.renewal?.toLocaleDateString("en-US",{dateStyle:"medium",timeZone:"UTC"}),
        limit: monitoring.limit,
        auditsToday: user?.lastAuditDate?.toDateString() === new Date().toDateString() ? user.auditsToday : 0,
        memberSince: user?.createdAt?.toISOString() ?? "",
      }}
      audits={serialized}
      stats={{
        total: audits.length,
        totalIssues,
        running: runningAudits.length,
      }}
    />
  );
}
