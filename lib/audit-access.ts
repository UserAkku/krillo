import type { Audit, Issue } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function getAuditForViewer(auditId: string, userId?: string | null) {
  const audit = await prisma.audit.findUnique({
    where: { id: auditId },
    include: { issues: true }
  });

  if (!audit || (!audit.isPublic && (!userId || audit.userId !== userId))) return null;

  return audit;
}

export function getQuickWins(issues: Issue[]) {
  return issues
    .filter((issue) => issue.severity !== "critical")
    .slice(0, 5)
    .map((issue) => ({
      title: issue.title,
      fixSuggestion: issue.fixSuggestion,
      category: issue.category
    }));
}

export function serializeAudit(audit: Audit & { issues: Issue[] }) {
  return {
    ...audit,
    userId: undefined,
    isGuest: undefined,
    createdAt: audit.createdAt.toISOString(),
    updatedAt: audit.updatedAt.toISOString()
  };
}
