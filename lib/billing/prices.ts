import { unstable_cache } from "next/cache";
import { dodoClient, PRODUCTS } from "./dodo";

export function money(amount: number, currency: string) {
  const format = new Intl.NumberFormat("en-US", { style: "currency", currency });
  const digits = format.resolvedOptions().maximumFractionDigits ?? 2;
  return format.format(amount / 10 ** digits);
}

const readPrices = unstable_cache(
  async (reportId: string, monitoringId: string) => {
    const client = dodoClient();
    if (!client) return null;
    const [report, monitoring] = await Promise.all(
      [reportId, monitoringId].map((id) =>
        client.products.retrieve(id, {}, { timeout: 5000, maxRetries: 0 }),
      ),
    );
    if (
      report.product_id !== reportId ||
      monitoring.product_id !== monitoringId ||
      report.price.type !== "one_time_price" ||
      report.price.pay_what_you_want ||
      monitoring.price.type !== "recurring_price" ||
      monitoring.price.payment_frequency_count !== 1 ||
      monitoring.price.payment_frequency_interval !== "Month"
    )
      return null;
    function display(p: {
      price: number;
      currency: string;
      discount_bps?: number | null;
      discount?: number;
    }) {
      if (!Number.isSafeInteger(p.price)) throw new Error("Missing product price");
      const discount = p.discount_bps ?? (p.discount ?? 0) * 100;
      return money(Math.round((p.price * (10000 - discount)) / 10000), p.currency);
    }
    return { report: display(report.price), monitoring: display(monitoring.price) };
  },
  ["billing-prices"],
  { revalidate: 600 },
);

export async function prices() {
  if (!dodoClient() || !PRODUCTS.report || !PRODUCTS.monitoring) return null;
  try {
    return await readPrices(PRODUCTS.report, PRODUCTS.monitoring);
  } catch {
    return null;
  }
}
