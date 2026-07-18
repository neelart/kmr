// Cross-platform Razorpay checkout wrapper.
// - On native (iOS/Android via react-native-razorpay), opens the native checkout sheet.
// - On web, opens the Razorpay Checkout.js modal by injecting the script on-demand.
// - When keys are missing / mock mode, callers should NOT call this and should
//   fall through to backend-verify with a mock payment_id instead.
import { Platform } from "react-native";

export type RazorpayOpts = {
  key: string;
  order_id: string;
  amount: number; // paise
  currency?: string;
  name?: string;
  description?: string;
  prefill?: { email?: string; contact?: string; name?: string };
  theme?: { color?: string };
};

export type RazorpayResult = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

let loadingWebScript: Promise<void> | null = null;
function ensureWebScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if ((window as any).Razorpay) return Promise.resolve();
  if (loadingWebScript) return loadingWebScript;
  loadingWebScript = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Failed to load Razorpay script"));
    document.body.appendChild(s);
  });
  return loadingWebScript;
}

export async function openRazorpay(opts: RazorpayOpts): Promise<RazorpayResult> {
  if (Platform.OS === "web") {
    await ensureWebScript();
    return new Promise((resolve, reject) => {
      const rzp = new (window as any).Razorpay({
        key: opts.key,
        amount: opts.amount,
        currency: opts.currency || "INR",
        name: opts.name || "Kamoraa",
        description: opts.description || "Order",
        order_id: opts.order_id,
        prefill: opts.prefill || {},
        theme: opts.theme || { color: "#7B1E3A" },
        handler: (r: any) => resolve(r as RazorpayResult),
        modal: { ondismiss: () => reject(new Error("cancelled")) },
      });
      rzp.open();
    });
  }
  // Native: react-native-razorpay is a native module — only available in dev/prod builds, not Expo Go.
  let RazorpayCheckout: any = null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    RazorpayCheckout = require("react-native-razorpay").default;
  } catch {
    // Module not linked (Expo Go) — surface a helpful error to caller.
    throw new Error("Razorpay checkout requires a development build (Expo Go does not include the Razorpay native module).");
  }
  if (!RazorpayCheckout || typeof RazorpayCheckout.open !== "function") {
    throw new Error("Razorpay native module not available on this build.");
  }
  try {
    return await RazorpayCheckout.open({
      key: opts.key,
      amount: opts.amount,
      currency: opts.currency || "INR",
      name: opts.name || "Kamoraa",
      description: opts.description || "Order",
      order_id: opts.order_id,
      prefill: opts.prefill || {},
      theme: opts.theme || { color: "#E24B8F" },
    });
  } catch (e: any) {
    if (e && (e.code === 0 || String(e?.description || "").toLowerCase().includes("cancel"))) {
      throw new Error("cancelled");
    }
    throw e;
  }
}
