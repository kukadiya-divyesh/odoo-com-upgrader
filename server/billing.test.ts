import assert from "node:assert/strict";
import test from "node:test";
import {
  canStartMigration,
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature,
  getPricingForCountry,
  resolveCountryFromHeaders,
  shouldRefundMigrationCredit,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "./billing";

test("resolveCountryFromHeaders uses trusted proxy headers in priority order", () => {
  assert.equal(resolveCountryFromHeaders({ "cf-ipcountry": "in" }), "IN");
  assert.equal(resolveCountryFromHeaders({ "cf-ipcountry": "XX", "x-vercel-ip-country": "de" }), "DE");
  assert.equal(resolveCountryFromHeaders({ "x-appengine-country": "gb" }), "GB");
  assert.equal(resolveCountryFromHeaders({ "x-country-code": "in" }), "IN");
  assert.equal(resolveCountryFromHeaders({}, "US"), "US");
  assert.equal(resolveCountryFromHeaders({ "cf-ipcountry": "INVALID" }, "IN"), "IN");
});

test("getPricingForCountry charges 8000 INR for India and 100 USD for international", () => {
  const inQuote = getPricingForCountry("IN");
  assert.equal(inQuote.is_india, true);
  assert.equal(inQuote.currency, "INR");
  assert.equal(inQuote.amount, 8000);
  assert.equal(inQuote.amount_minor, 800000);
  assert.equal(inQuote.display_price, "₹8,000");
  assert.equal(inQuote.free_test_mode, true);

  const usQuote = getPricingForCountry("US");
  assert.equal(usQuote.is_india, false);
  assert.equal(usQuote.currency, "USD");
  assert.equal(usQuote.amount, 100);
  assert.equal(usQuote.amount_minor, 10000);
  assert.equal(usQuote.display_price, "$100 USD");
  assert.equal(usQuote.free_test_mode, true);

  const deQuote = getPricingForCountry("DE");
  assert.equal(deQuote.currency, "USD");
  assert.equal(deQuote.amount_minor, 10000);
});

test("verifyRazorpayPaymentSignature accepts valid HMAC and rejects tampered signatures", () => {
  const secret = "test_rzp_secret_123";
  const orderId = "order_ABC123";
  const paymentId = "pay_XYZ789";
  const validSig = computeRazorpayPaymentSignature(orderId, paymentId, secret);

  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, validSig, secret), true);
  assert.equal(verifyRazorpayPaymentSignature(orderId, "pay_OTHER", validSig, secret), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, validSig, "wrong_secret"), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, "not-a-hex", secret), false);
  assert.equal(verifyRazorpayPaymentSignature(orderId, paymentId, "", secret), false);
});

test("verifyRazorpayWebhookSignature validates raw payload body strictly", () => {
  const secret = "whsec_test_999";
  const rawBody = Buffer.from(JSON.stringify({ event: "payment.captured", payload: {} }), "utf8");
  const sig = computeRazorpayWebhookSignature(rawBody, secret);

  assert.equal(verifyRazorpayWebhookSignature(rawBody, sig, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(Buffer.from("{}"), sig, secret), false);
  assert.equal(verifyRazorpayWebhookSignature(rawBody, sig, "other_secret"), false);
});

test("canStartMigration keeps test mode free up to 2 chances and requires credits for production", () => {
  assert.deepEqual(canStartMigration("testing", 0, 0, 2, true), { allowed: true, status: 200 });
  assert.deepEqual(canStartMigration("testing", 0, 1, 2, true), { allowed: true, status: 200 });
  assert.equal(canStartMigration("testing", 0, 2, 2, true).allowed, false);
  assert.equal(canStartMigration("testing", 0, 2, 2, true).status, 403);
  assert.equal(canStartMigration("production", 0, 0, 2, true).allowed, false);
  assert.equal(canStartMigration("production", 0, 0, 2, true).status, 402);
  assert.deepEqual(canStartMigration("production", 1, 2, 2, true), { allowed: true, status: 200 });
});

test("shouldRefundMigrationCredit prevents double refunds and ignores test jobs", () => {
  assert.equal(
    shouldRefundMigrationCredit({ migration_type: "production", credit_deducted: true, credit_refunded: false }),
    true
  );
  assert.equal(
    shouldRefundMigrationCredit({ migration_type: "production", credit_deducted: true, credit_refunded: true }),
    false
  );
  assert.equal(
    shouldRefundMigrationCredit({ migration_type: "testing", credit_deducted: true, credit_refunded: false }),
    false
  );
  assert.equal(
    shouldRefundMigrationCredit({ migration_type: "production", credit_deducted: false, credit_refunded: false }),
    false
  );
});
