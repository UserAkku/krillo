import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * One stored artefact, for the report's "open the full response" panel. Same
 * access rule as the report itself: the owner, or anyone when the report is public.
 */
const MAX_BODY = 64_000;

export async function GET(_req: Request, { params }: { params: { id: string; artefactId: string } }) {
  const session = await auth();
  const audit = await prisma.audit.findUnique({ where: { id: params.id }, select: { userId: true, isPublic: true } });
  if (!audit || (!audit.isPublic && (!audit.userId || audit.userId !== session?.user?.id))) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const a = await prisma.artefact.findFirst({ where: { id: params.artefactId, auditId: params.id } });
  if (!a) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = a.content ?? "";
  return NextResponse.json(
    {
      id: a.id,
      kind: a.kind,
      url: a.source,
      finalUrl: a.finalUrl,
      method: a.requestMethod,
      userAgent: a.userAgent,
      status: a.statusCode,
      headers: a.responseHeaders ?? {},
      bytes: a.bytes,
      sha256: a.hash,
      fetchedAt: a.capturedAt.toISOString(),
      fetchRegion: a.fetchRegion,
      fetchMs: a.fetchMs,
      redirects: a.redirects ?? [],
      error: a.error,
      note: a.note,
      body: body.slice(0, MAX_BODY),
      bodyShownChars: Math.min(body.length, MAX_BODY),
      bodyStoredChars: body.length,
      truncatedAtCapture: a.truncated,
    },
    { headers: { "cache-control": "private, max-age=3600" } },
  );
}
