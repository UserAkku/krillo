import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { normalizeUrl } from "@/lib/utils";
import { runAuditPipeline } from "@/lib/audit-runner";

// The pipeline runs inside this request. A fire-and-forget job dies with the
// function on serverless and leaves the row spinning at running 0% forever.
export const maxDuration = 60;

const schema = z.object({
  url: z.string().min(1).max(2048),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    const body = await request.json();
    const { url } = schema.parse(body);
    const normalized = normalizeUrl(url);
    const userId = session?.user?.id ?? null;

    // Rate limiting for authenticated users
    if (session?.user && userId) {
      const user = await prisma.user.findUnique({ where: { id: userId } });
      const today = new Date().toDateString();
      const lastDate = user?.lastAuditDate?.toDateString();
      const count = lastDate === today ? (user?.auditsToday ?? 0) : 0;

      if ((user?.plan ?? "free") === "free" && count >= 10) {
        return NextResponse.json(
          { error: "Daily audit limit reached (10/day on free plan). Try again tomorrow." },
          { status: 429 }
        );
      }
    }

    // Create the audit record immediately
    const audit = await prisma.audit.create({
      data: {
        userId,
        url: normalized.toString(),
        hostname: normalized.hostname,
        faviconUrl: `${normalized.origin}/favicon.ico`,
        isGuest: !session?.user,
        status: "pending",
        progress: 0,
      },
    });

    // Update user audit count
    if (session?.user && userId) {
      const today = new Date().toDateString();
      const user = await prisma.user.findUnique({ where: { id: userId } });
      const isNewDay = user?.lastAuditDate?.toDateString() !== today;
      await prisma.user.update({
        where: { id: userId },
        data: {
          auditsToday: isNewDay ? 1 : { increment: 1 },
          lastAuditDate: new Date(),
        },
      });
    }

    // Run the pipeline to completion inside the request so a failure is recorded
    // as a failure instead of leaving a row that never finishes.
    try {
      await runAuditPipeline(audit);
    } catch (err) {
      console.error(`[AuditPipeline] Failed for audit ${audit.id}:`, err);
      await prisma.audit
        .update({
          where: { id: audit.id },
          data: { status: "error", progress: 0, currentStep: "Failed" },
        })
        .catch(() => {});
      return NextResponse.json(
        { auditId: audit.id, status: "error", error: err instanceof Error ? err.message : "The audit did not finish" },
        { status: 502 },
      );
    }

    return NextResponse.json({
      auditId: audit.id,
      status: "complete",
      message: "Audit finished.",
    });
  } catch (error) {
    console.error("[POST /api/audit]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to start audit" },
      { status: 400 }
    );
  }
}