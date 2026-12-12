import { NextResponse } from "next/server";
import { z } from "zod";

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(200),
  phone: z
    .string()
    .trim()
    .min(7)
    .max(25)
    .regex(/^[+0-9()\-\s]+$/, "Use digits, spaces, +, - or brackets"),
  siteUrl: z.string().trim().max(300).optional().or(z.literal("")),
  company: z.string().max(0).optional(),
});

const recent = new Map<string, number[]>();

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (recent.get(ip) ?? []).filter((t) => now - t < 60 * 60 * 1000);
  hits.push(now);
  recent.set(ip, hits);
  for (const [key, times] of recent) {
    if (!times.some((t) => now - t < 60 * 60 * 1000)) recent.delete(key);
  }
  return hits.length > 5;
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  if (rateLimited(ip)) {
    return NextResponse.json({ error: "Too many requests. Try again later." }, { status: 429 });
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Send a JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return NextResponse.json({ error: first?.message ?? "Check the details and try again." }, { status: 400 });
  }

  // Honeypot: a real person never fills a hidden "company" field.
  if (parsed.data.company) {
    return NextResponse.json({ ok: true });
  }

  const key = process.env.WEB3FORMS_ACCESS_KEY;
  if (!key) {
    console.error("lead: WEB3FORMS_ACCESS_KEY is not set");
    return NextResponse.json({ error: "The form is not connected yet. Email us instead." }, { status: 500 });
  }

  const { name, email, phone, siteUrl } = parsed.data;

  try {
    const res = await fetch("https://api.web3forms.com/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        access_key: key,
        subject: `Krillo lead: ${name}`,
        from_name: name,
        replyto: email,
        name,
        email,
        phone,
        site: siteUrl || "not given",
        source: "krillo.tech landing page",
      }),
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null;
    if (!res.ok || !data?.success) {
      console.error("lead: Web3Forms rejected the submission", res.status, data?.message);
      return NextResponse.json(
        { error: "Could not send that. Try again, or email us directly." },
        { status: 502 },
      );
    }
  } catch (err) {
    console.error("lead: Web3Forms request failed", err);
    return NextResponse.json({ error: "Could not send that. Try again, or email us directly." }, { status: 502 });
  }

  return NextResponse.json({ ok: true });
}
