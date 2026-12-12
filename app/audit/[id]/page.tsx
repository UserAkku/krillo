import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAuditForViewer } from "@/lib/audit-access";
import { AuditProgressView } from "@/components/audit/AuditProgressView";
import { AuditReportClient } from "./AuditReportClient";
import { PillarReport, readPillars } from "@/components/audit/PillarReport";
import { isStalled } from "@/lib/audit-freshness";
import { prisma } from "@/lib/prisma";

export default async function AuditPage({ params }: { params: { id: string } }) {
  const session = await auth();
  const audit = await getAuditForViewer(params.id, session?.user?.id);

  if (!audit) {
    notFound();
  }

  // A scan that stopped reporting is shown as failed, not as a progress bar that
  // never moves.
  if (audit.status !== "complete" && isStalled(audit)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 md:px-8">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-foreground/60">Audit</p>
        <h1 className="font-display mt-2 text-4xl uppercase leading-none sm:text-5xl">{audit.hostname}</h1>
        <p className="mt-6 max-w-xl text-lg">
          This scan stopped before it finished, so there is no report to show. Nothing was measured, and no score is stored for it.
        </p>
        <p className="mt-3 max-w-xl text-sm text-foreground/70">
          Started {new Date(audit.jobStartedAt ?? audit.createdAt).toLocaleString("en-IN")}. Run it again and it should complete in under a minute.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/dashboard" className="font-display rounded-xl border-[2.5px] border-brutal-black bg-brutal-black px-5 py-3 text-sm uppercase text-white">
            Back to dashboard
          </Link>
          <Link href="/#audit" className="font-display rounded-xl border-[2.5px] border-brutal-black px-5 py-3 text-sm uppercase">
            Run a new audit
          </Link>
        </div>
      </div>
    );
  }

  // If the audit is not complete, show the live progress view
  if (audit.status !== "complete") {
    return (
      <AuditProgressView
        auditId={audit.id}
        hostname={audit.hostname}
        initialProgress={audit.progress}
        initialStatus={audit.status}
        initialStep={audit.currentStep}
      />
    );
  }

  // If complete, serialize the date and pass to the client component
  const serializedAudit = {
    ...audit,
    createdAt: audit.createdAt.toISOString(),
    jobStartedAt: audit.jobStartedAt?.toISOString() ?? null,
    jobCompletedAt: audit.jobCompletedAt?.toISOString() ?? null,
  };

  // Two report shapes: the current engine measures four pillars, audits created
  // before it carry the six legacy category scores. Render each as what it is.
  const pillars = readPillars(serializedAudit);
  if (pillars) {
    // The proof behind the numbers: one row per check, with what it read.
    const checks = await prisma.checkResult.findMany({
      where: { auditId: audit.id },
      include: { evidence: true, check: true },
      orderBy: { measuredAt: "asc" },
    });
    return <PillarReport audit={serializedAudit} pillars={pillars} checks={checks as any} />;
  }

  return <AuditReportClient audit={serializedAudit} currentUserId={session?.user?.id} />;
}
