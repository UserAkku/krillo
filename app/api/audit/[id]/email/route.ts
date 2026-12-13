import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/mail";
import { presentReport } from "@/lib/report/measurement";
import { loadEvidenceReport } from "@/lib/report/load";

export async function POST(
  req: Request,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const audit = await prisma.audit.findUnique({
      where: { id: params.id },
      include: { issues: true },
    });

    if (!audit) {
      return NextResponse.json({ error: "Audit not found" }, { status: 404 });
    }

    if (audit.userId !== session.user.id && !audit.isPublic) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // No score: the email says what the report says, counted check by check from
    // the stored results, and links to the report where every count opens up.
    const esc = (v: string) => v.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
    const stored = await loadEvidenceReport(audit.id);
    const report = stored && presentReport(stored, false);
    const rows = report
      ? report.pillars
          .map((p) => `<li><strong>${esc(p.label)}:</strong> ${p.state === "measured" ? `${p.passed} of ${p.measured} measured checks passed` : "not measured on this scan"}</li>`)
          .join("")
      : `<li>This report was made before Krillo kept its evidence, so it carries no counts. Run a new audit for a report with evidence.</li>`;
    const findingCount = report ? report.findings.length : audit.issues.length;
    const link = `${process.env.NEXTAUTH_URL}/audit/${audit.id}`;

    const htmlContent = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #16120E;">
        <div style="background-color: #D9562A; padding: 24px 28px;">
          <h1 style="margin: 0; font-size: 22px;">Krillo audit: ${esc(audit.hostname)}</h1>
        </div>
        <div style="padding: 24px 28px; background-color: #F3EDE4;">
          ${report?.headline ? `<p style="font-size: 17px; font-weight: bold; margin-top: 0;">${esc(report.headline)}</p>` : ""}
          <ul style="padding-left: 18px; line-height: 1.6;">${rows}</ul>
          <p>${findingCount} finding${findingCount === 1 ? "" : "s"}${report ? ", each with the response it came from and the fix" : ""}.</p>
          <a href="${link}" style="display: inline-block; background-color: #16120E; color: #F3EDE4; padding: 14px 22px; text-decoration: none; font-weight: bold; border-radius: 8px;">
            Open the report
          </a>
        </div>
      </div>
    `;

    const emailResponse = await sendEmail({
      to: session.user.email,
      subject: `Your Krillo audit of ${audit.hostname}`,
      htmlContent,
    });

    if (!emailResponse.success) {
      throw new Error(emailResponse.error);
    }

    return NextResponse.json({ success: true, to: session.user.email });
  } catch (error) {
    console.error("Email report error:", error);
    return NextResponse.json(
      { error: "Failed to email report" },
      { status: 500 }
    );
  }
}
