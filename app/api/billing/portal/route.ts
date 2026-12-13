import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site";
import { dodoClient } from "@/lib/billing/dodo";

export async function POST(request: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const id = (await request.formData()).get("purchase");
  const purchase =
    typeof id === "string" &&
    (await prisma.purchase.findFirst({ where: { id, userId }, select: { dodoCustomerId: true } }));
  const client = dodoClient();
  if (client && purchase && purchase.dodoCustomerId) {
    try {
      const { link } = await client.customers.customerPortal.create(purchase.dodoCustomerId, {
        return_url: SITE_URL + "/billing",
        send_email: false,
      });
      return NextResponse.redirect(link, 303);
    } catch {
      console.error("Could not open Dodo customer portal");
    }
  }
  return NextResponse.redirect(SITE_URL + "/billing?portal=unavailable", 303);
}
