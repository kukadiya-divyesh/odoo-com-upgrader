import type { BillingOrder, BillingPricing, RazorpayCheckoutResponse, User } from "../types";

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: "INR" | "USD";
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  handler: (response: RazorpayCheckoutResponse) => void;
  modal?: {
    ondismiss?: () => void;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, cb: (payload: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function openRazorpayCheckout(params: {
  keyId: string;
  order: BillingOrder;
  pricing: BillingPricing;
  user: User;
}): Promise<RazorpayCheckoutResponse> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error("Could not load Razorpay checkout. Please check your connection or ad blocker.");
  }

  return new Promise<RazorpayCheckoutResponse>((resolve, reject) => {
    let settled = false;
    const rzp = new window.Razorpay!({
      key: params.keyId,
      amount: params.order.amount_minor,
      currency: params.order.currency,
      name: "Hedonist Solutions",
      description: `1 Production Odoo Migration Credit (${params.pricing.display_price})`,
      order_id: params.order.razorpay_order_id,
      prefill: {
        name: params.user.name,
        email: params.user.email,
      },
      notes: {
        country_code: params.order.country_code,
      },
      theme: {
        color: "#714B67",
      },
      handler: (response) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new Error("Payment cancelled before completion."));
        },
      },
    });

    rzp.on("payment.failed", (payload) => {
      if (settled) return;
      settled = true;
      reject(new Error(payload?.error?.description || "Payment failed. Please try again."));
    });

    rzp.open();
  });
}
