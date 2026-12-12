import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { runAndStoreScan } from "@/lib/scan/service";

// Dashboard re-runs. Same engine and same storage as /api/scan.
export const maxDuration = 60;

const schema = z.object({ url: z.string().min(1).max(2048) });

export async function POST(request: Request) {
  const session = await auth();
  const userId = session?.user?.id ?? null;
  if (!userId) {
    return NextResponse.json({ requiresLogin: true, error: "Sign in to run the audit." }, { status: 401 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "That does not look like a domain" }, { status: 400 });
  }
  const outcome = await runAndStoreScan(parsed.data.url, userId);
  if (!outcome.ok) return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  return NextResponse.json({ auditId: outcome.stored.auditId, status: "complete" });
}
