import { NextResponse } from "next/server";
import { z } from "zod";
import { sendEmail } from "@/lib/mail";

/**
 * Leads go through our own mail path so a "we have your details" confirmation
 * is backed by a mail that actually left the server. Web3Forms from the browser
 * reported success and delivered nothing.
 */
const schema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().min(7).max(40),
  site: z.string().trim().max(200).optional(),
  note: z.string().trim().max(500).optional(),
  // Honeypot: a real person never fills this.
  company: z.string().max(0).optional(),
});

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Send a JSON body" }, { status: 400 });
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Check the name, email and phone number." }, { status: 400 });
  }

  const lead = parsed.data;
  const inbox = process.env.LEAD_INBOX || process.env.BREVO_FROM_EMAIL || "akhileshkumaroffical@gmail.com";

  const result = await sendEmail({
    to: inbox,
    subject: `Krillo lead: ${lead.name}`,
    htmlContent: `
      <h2>New Krillo lead</h2>
      <p><strong>Name</strong><br>${esc(lead.name)}</p>
      <p><strong>Email</strong><br>${esc(lead.email)}</p>
      <p><strong>Phone</strong><br>${esc(lead.phone)}</p>
      <p><strong>Site</strong><br>${esc(lead.site || "not given")}</p>
      ${lead.note ? `<p><strong>Note</strong><br>${esc(lead.note)}</p>` : ""}
      <p style="color:#666">From the krillo.tech landing page.</p>
    `,
  });

  if (!result.success) {
    return NextResponse.json({ success: false, error: "We could not send that. Try again in a moment." }, { status: 502 });
  }

  return NextResponse.json({ success: true });
}
