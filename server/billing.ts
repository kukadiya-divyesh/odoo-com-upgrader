import crypto from "node:crypto";

export interface PricingQuote {
  country_code: string;
  is_india: boolean;
  currency: "INR" | "USD";
  amount: number;
  amount_minor: number;
  display_price: string;
  free_test_mode: boolean;
}

export interface PricingConfig {
  inrAmount?: number;
  usdAmount?: number;
  defaultCountry?: string;
}

const COUNTRY_HEADER_PRIORITY = [
  "cf-ipcountry",
  "x-vercel-ip-country",
  "x-appengine-country",
  "x-country-code",
];

function normalizeCountryCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (code === "XX" || code === "T1" || code === "ZZ") return null;
  return code;
}

/**
 * Determines the visitor country strictly from trusted reverse-proxy geo headers
 * (never from client-supplied query params or request body).
 */
export function resolveCountryFromHeaders(
  headers: Record<string, string | string[] | undefined>,
  fallbackCountry = "US"
): string {
  for (const name of COUNTRY_HEADER_PRIORITY) {
    const val = headers[name];
    const first = Array.isArray(val) ? val[0] : val;
    const normalized = normalizeCountryCode(first);
    if (normalized) return normalized;
  }
  return normalizeCountryCode(fallbackCountry) || "US";
}

export function getPricingForCountry(
  countryCode: string,
  config: PricingConfig = {}
): PricingQuote {
  const normalized = normalizeCountryCode(countryCode) || "US";
  const isIndia = normalized === "IN";

  const inrAmount =
    Number.isFinite(config.inrAmount) && (config.inrAmount as number) > 0
      ? Math.round(config.inrAmount as number)
      : 8000;
  const usdAmount =
    Number.isFinite(config.usdAmount) && (config.usdAmount as number) > 0
      ? Math.round(config.usdAmount as number)
      : 100;

  if (isIndia) {
    return {
      country_code: "IN",
      is_india: true,
      currency: "INR",
      amount: inrAmount,
      amount_minor: inrAmount * 100,
      display_price: `₹${inrAmount.toLocaleString("en-IN")}`,
      free_test_mode: true,
    };
  }

  return {
    country_code: normalized,
    is_india: false,
    currency: "USD",
    amount: usdAmount,
    amount_minor: usdAmount * 100,
    display_price: `$${usdAmount.toLocaleString("en-US")} USD`,
    free_test_mode: true,
  };
}

function timingSafeHexEqual(expectedHex: string, providedHex: string): boolean {
  if (!expectedHex || !providedHex) return false;
  const a = Buffer.from(expectedHex.trim().toLowerCase(), "utf8");
  const b = Buffer.from(providedHex.trim().toLowerCase(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function computeRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  keySecret: string
): string {
  return crypto
    .createHmac("sha256", keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  if (!orderId || !paymentId || !signature || !keySecret) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) return false;
  const expected = computeRazorpayPaymentSignature(orderId, paymentId, keySecret);
  return timingSafeHexEqual(expected, signature);
}

export function computeRazorpayWebhookSignature(
  rawBody: Buffer | string,
  webhookSecret: string
): string {
  return crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
}

export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signature: string,
  webhookSecret: string
): boolean {
  if (!rawBody || !signature || !webhookSecret) return false;
  if (!/^[a-f0-9]{64}$/i.test(signature.trim())) return false;
  const expected = computeRazorpayWebhookSignature(rawBody, webhookSecret);
  return timingSafeHexEqual(expected, signature);
}

export function canStartMigration(
  migrationType: "testing" | "production",
  userCredits: number,
  freeTestsUsed: number,
  freeTestsLimit: number,
  requireCredits: boolean
): { allowed: boolean; status: number; reason?: string } {
  if (migrationType === "testing") {
    if (requireCredits && freeTestsUsed >= freeTestsLimit) {
      return {
        allowed: false,
        status: 403,
        reason: "Free test migration limit reached",
      };
    }
    return { allowed: true, status: 200 };
  }

  if (requireCredits && userCredits < 1) {
    return {
      allowed: false,
      status: 402,
      reason: "Production migration requires 1 paid credit",
    };
  }
  return { allowed: true, status: 200 };
}

export function shouldRefundMigrationCredit(migration: {
  migration_type: "testing" | "production";
  credit_deducted?: boolean;
  credit_refunded?: boolean;
}): boolean {
  return (
    migration.migration_type === "production" &&
    Boolean(migration.credit_deducted) &&
    !migration.credit_refunded
  );
}
