import DodoPayments from "dodopayments";

export const PRODUCTS = {
  get report() {
    return process.env.DODO_PRODUCT_REPORT?.trim() || null;
  },
  get monitoring() {
    return process.env.DODO_PRODUCT_MONITORING?.trim() || null;
  },
};

export function dodoConfig() {
  const key = process.env.DODO_PAYMENTS_API_KEY?.trim() || null;
  const webhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim() || null;
  const override = process.env.DODO_PAYMENTS_ENVIRONMENT?.trim();
  const environment =
    key?.startsWith("dodo_test_") || override === "test_mode"
      ? ("test_mode" as const)
      : ("live_mode" as const);
  return { key, webhookKey, environment };
}

export function isBillingConfigured() {
  return Boolean(dodoConfig().key && PRODUCTS.report && PRODUCTS.monitoring);
}

export function dodoClient() {
  const { key, webhookKey, environment } = dodoConfig();
  if (!key || !isBillingConfigured()) return null;
  return new DodoPayments({ bearerToken: key, webhookKey, environment });
}
