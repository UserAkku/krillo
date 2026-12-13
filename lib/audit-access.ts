import type { Audit, Issue } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type AuditAccess =
  | { status: "ok"; audit: Audit & { issues: Issue[] } }
  | { status: "private" }
  | { status: "missing" };

export async function getAuditAccess(auditId: string, userId?: string | null): Promise<AuditAccess> {
  const audit = await prisma.audit.findUnique({
    where: { id: auditId },
    include: { issues: true }
  });

  if (!audit) return { status: "missing" };
  if (!audit.isPublic && (!userId || audit.userId !== userId)) return { status: "private" };

  return { status: "ok", audit };
}

export async function getAuditForViewer(auditId: string, userId?: string | null) {
  const access = await getAuditAccess(auditId, userId);
  return access.status === "ok" ? access.audit : null;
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
