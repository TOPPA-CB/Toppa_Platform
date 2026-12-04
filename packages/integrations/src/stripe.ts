import "server-only";

/**
 * Stripe Checkout and webhooks. Amounts are integer cents (AUD, GST-inclusive); every
 * payment, fee and refund becomes an immutable row in `ledger_entries`.
 */

/** Same buyer, product and attempt → same key, so a double-click never charges twice. */
export function checkoutIdempotencyKey(userId: string, productId: string, attemptId: string) {
  return `checkout:${userId}:${productId}:${attemptId}`;
}

export interface StripeClient {
  createCheckoutSession(input: {
    userId: string;
    productId: string;
    attemptId: string;
    priceCents: number;
    successUrl: string;
    cancelUrl: string;
  }): Promise<{ url: string }>;
  /**
   * Verifies the signature and returns the event. Callers must record `event.id` and skip
   * any event already processed (Stripe retries and can deliver twice).
   */
  verifyWebhook(rawBody: string, signature: string): Promise<{ id: string; type: string }>;
}
