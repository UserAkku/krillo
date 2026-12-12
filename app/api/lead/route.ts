import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { sendEmail } from "@/lib/brevo";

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

const NOTIFY_TO = "akhileshkumaroffical@gmail.com";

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

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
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

  const { name, email, phone, siteUrl } = parsed.data;

  try {
    await prisma.lead.create({
      data: {
        name,
        email,
        phone,
        siteUrl: siteUrl && siteUrl.length > 0 ? siteUrl : null,
        source: "landing",
      },
    });
  } catch (err) {
    console.error("lead: could not save", err);
    return NextResponse.json({ error: "Could not save that. Try again in a minute." }, { status: 500 });
  }

  void sendEmail({
    to: NOTIFY_TO,
    subject: `New Krillo lead: ${name}`,
    htmlContent: `<div style="font-family:Arial,sans-serif;max-width:560px">
      <h2 style="margin:0 0 12px">New lead from the landing page</h2>
      <p style="margin:4px 0"><b>Name:</b> ${esc(name)}</p>
      <p style="margin:4px 0"><b>Email:</b> ${esc(email)}</p>
      <p style="margin:4px 0"><b>Phone:</b> ${esc(phone)}</p>
      <p style="margin:4px 0"><b>Site:</b> ${esc(siteUrl || "not given")}</p>
      <p style="margin:4px 0;color:#666">Saved in the Lead table at ${new Date().toISOString()}</p>
    </div>`,
  });

  return NextResponse.json({ ok: true });
}
