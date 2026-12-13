import { NextResponse } from "next/server";
import { z } from "zod";
import { addressKey, claimCookie } from "@/lib/scan/guest";
import { auth } from "@/lib/auth";
import { runAndStoreScan } from "@/lib/scan/service";

export const maxDuration = 60;

const schema = z.object({ url: z.string().min(1).max(2048) });

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return NextResponse.json({ error: "Start the audit on Krillo." }, { status: 403 });
  }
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
  let outcome;
  try {
    outcome = await runAndStoreScan(parsed.data.url, userId || { ipHash: addressKey(request.headers) });
  } catch {
    return NextResponse.json({ error: "The audit service is unavailable. Please try again later." }, { status: 503 });
  }
  if (!outcome.ok) return NextResponse.json({ error: outcome.error, anonymous: !userId }, { status: outcome.status });

  // The report page is the product; the client only needs where to go.
  const { result, stored } = outcome;
  const response = NextResponse.json({
    auditId: stored.auditId,
    host: result.host,
    headline: result.headline,
    pillars: result.pillars,
    findings: result.findings.length,
  });
  if (!userId) response.cookies.set(claimCookie(stored.auditId));
  return response;
}
