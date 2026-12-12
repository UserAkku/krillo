import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { runAndStoreScan } from "@/lib/scan/service";

export const maxDuration = 60;

const schema = z.object({ url: z.string().min(1).max(2048) });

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

  const session = await auth();
  const userId = session?.user?.id ?? null;
  if (!userId) {
    return NextResponse.json({ requiresLogin: true, error: "Sign in to run the audit." }, { status: 401 });
  }

  const outcome = await runAndStoreScan(parsed.data.url, userId);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });

  // The report page is the product; the client only needs where to go.
  const { result, stored } = outcome;
  return NextResponse.json({
    auditId: stored.auditId,
    host: result.host,
    headline: result.headline,
    pillars: result.pillars,
    findings: result.findings.length,
  });
}
