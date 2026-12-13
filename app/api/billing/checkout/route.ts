import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { dodoClient, PRODUCTS } from "@/lib/billing/dodo";

export const runtime = "nodejs";

const input = z.discriminatedUnion("plan", [
  z.object({ plan: z.literal("report"), auditId: z.string().trim().min(1) }),
  z.object({ plan: z.literal("monitoring"), hostname: z.string().trim().toLowerCase().min(1) }),
]);

export async function POST(request: Request) {
  try {
    const client = dodoClient();
    if (!client) return NextResponse.json({ error: "Payments are not open yet." }, { status: 503 });
    const user = (await auth())?.user;
    if (!user?.id || !user.email) {
      return NextResponse.json(
        { error: "Sign in first", loginUrl: "/login?next=/pricing" },
        { status: 401 },
      );
    }
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return NextResponse.json({ error: "Invalid checkout request" }, { status: 400 });
    const data = parsed.data;
    const audit = await prisma.audit.findFirst({
      where: {
        userId: user.id,
        status: "complete",
        engineVersion: { not: null },
        ...(data.plan === "report" ? { id: data.auditId } : { hostname: data.hostname }),
      },
      select: { id: true, hostname: true },
    });
    if (!audit) return NextResponse.json({ error: "Audit not found" }, { status: 404 });

    const destination = new URL("/billing/return", SITE_URL);
    destination.search = new URLSearchParams({
      plan: data.plan,
      auditId: audit.id,
      since: String(Date.now()),
    }).toString();
    const { checkout_url } = await client.checkoutSessions.create(
      {
        product_cart: [{ product_id: PRODUCTS[data.plan]!, quantity: 1 }],
        feature_flags: { allow_customer_editing_email: false },
        customer: { email: user.email, name: user.name || user.email },
        metadata: {
          userId: user.id,
          plan: data.plan,
          auditId: data.plan === "report" ? audit.id : "",
          hostname: audit.hostname,
        },
        return_url: destination.toString(),
        cancel_url: SITE_URL + "/pricing",
      },
      { headers: { "Idempotency-Key": crypto.randomUUID() } },
    );
    // Fetch cannot follow a cross-origin checkout redirect. Keep 303 for navigation clients.
    if (checkout_url && request.headers.get("accept") === "application/json") {
      return NextResponse.json(
        { checkoutUrl: checkout_url },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    if (checkout_url) return NextResponse.redirect(checkout_url, 303);
    console.error("Checkout missing URL");
  } catch (error) {
    console.error("Checkout failed", (error as { code?: string })?.code);
  }
  return NextResponse.json({ error: "Checkout could not start. Try again." }, { status: 502 });
}
