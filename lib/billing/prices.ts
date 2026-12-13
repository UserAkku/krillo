import { unstable_cache } from "next/cache";
import { dodoConfig, dodoClient, PRODUCTS } from "./dodo";

export function money(amount: number, currency: string) {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits);
}

type Client = NonNullable<ReturnType<typeof dodoClient>>;
type Product = Awaited<ReturnType<Client["products"]["retrieve"]>>;

export async function resolvePrices(
  reportId: string,
  monitoringId: string,
  retrieve: (id: string) => Promise<Product>,
) {
  async function lookup(id: string, plan: "report" | "monitoring") {
    try {
      const product = await retrieve(id);
      const p = product.price;
      const valid =
        plan === "report"
          ? p.type === "one_time_price" && !p.pay_what_you_want
          : p.type === "recurring_price" &&
            p.payment_frequency_count === 1 &&
            p.payment_frequency_interval === "Month";
      if (
        product.product_id !== id ||
        !valid ||
        p.type === "usage_based_price" ||
        !Number.isSafeInteger(p.price) ||
        p.currency !== "USD"
      ) {
        throw new Error("Unexpected product");
      }
      const discount = p.discount_bps ?? (p.discount ?? 0) * 100;
      return money(Math.round((p.price * (10000 - discount)) / 10000), p.currency);
    } catch {
      console.error("Billing product could not be resolved", plan, id);
      return null;
    }
  }
  const [report, monitoring] = await Promise.all([
    lookup(reportId, "report"),
    lookup(monitoringId, "monitoring"),
  ]);
  if (!report || !monitoring)
    return {
      prices: null,
      reason: !report ? "report_product_unresolved" : "monitoring_product_unresolved",
    };
  return { prices: { report, monitoring }, reason: null };
}

const readPrices = unstable_cache(
  async (report: string, monitoring: string, environment: string) => {
    const client = dodoClient();
    if (!client) return { prices: null, reason: "billing_unconfigured" };
    return resolvePrices(report, monitoring, (id) =>
      client.products.retrieve(id, {}, { timeout: 5000, maxRetries: 0 }),
    );
  },
  ["billing-prices"],
  { revalidate: 600 },
);

export async function pricingStatus() {
  const { key, environment } = dodoConfig();
  const { report, monitoring } = PRODUCTS;
  if (!key || !report || !monitoring) {
    const missing = [
      !key && "DODO_PAYMENTS_API_KEY",
      !report && "DODO_PRODUCT_REPORT",
      !monitoring && "DODO_PRODUCT_MONITORING",
    ].filter(Boolean);
    console.warn("Billing missing configuration", missing.join(", "));
    return { prices: null, reason: "missing:" + missing.join(",") };
  }
  try {
    return await readPrices(report, monitoring, environment);
  } catch {
    console.error("Billing price lookup failed");
    return { prices: null, reason: "price_lookup_failed" };
  }
}

export async function prices() {
  return (await pricingStatus()).prices;
}
