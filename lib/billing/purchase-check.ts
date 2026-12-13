export const purchaseCheckNotice =
  "We could not confirm your purchase just now. Nothing you paid for has been lost.";

// A failed lookup must stay distinct from a confirmed false or an empty purchase list.
export async function checkPurchase<T>(
  userId: string,
  auditId: string | null,
  lookup: () => Promise<T>,
): Promise<T | "unknown"> {
  try {
    return await lookup();
  } catch (error) {
    console.error("Purchase check failed", {
      userId,
      auditId,
      message: error instanceof Error ? error.message : String(error),
    });
    return "unknown";
  }
}
