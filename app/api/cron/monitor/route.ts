import { timingSafeEqual } from "node:crypto";
import { monitor } from "@/lib/billing/scheduler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return Response.json({ error: "Monitoring is not configured" }, { status: 503 });
  const expected = Buffer.from("Bearer " + secret);
  const supplied = Buffer.from(request.headers.get("authorization") ?? "");
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await monitor();
    return Response.json(result, { status: result.failed ? 500 : 200 });
  } catch {
    console.error("Could not load monitoring targets");
    return Response.json({ error: "Monitoring unavailable" }, { status: 500 });
  }
}
