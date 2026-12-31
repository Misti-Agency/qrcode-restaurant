"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";

interface SubscribeCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  plan: {
    planCode: string;
    name: string;
    isCustomPricing: boolean;
    currency: { code: string; symbol: string; decimals: number; symbolPosition: "before" | "after" };
    pricing: { monthly: number; yearly: number | null };
  } | null;
  billingCycle: "monthly" | "yearly";
  countryCode: string;
  countryName: string;
  defaultCoupon: string;
  supportEmail: string;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return resolve(true);
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function SubscribeCheckoutModal({
  open,
  onClose,
  plan,
  billingCycle,
  countryCode,
  countryName,
  defaultCoupon,
  supportEmail,
}: SubscribeCheckoutModalProps) {
  const [restaurantName, setRestaurantName] = useState("");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [city, setCity] = useState("");
  const [couponCode, setCouponCode] = useState(
    billingCycle === "yearly" ? defaultCoupon : ""
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manualResult, setManualResult] = useState<{
    message: string;
    finalAmount?: number;
    currencyCode?: string;
  } | null>(null);
  const [activated, setActivated] = useState<{
    restaurantCode: string;
    ownerUsername: string;
    invoiceNumber: string;
    portalLoginUrl: string;
    passwordSetupLink: string | null;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!open || !plan) return null;

  const displayAmount =
    billingCycle === "yearly" && plan.pricing.yearly !== null
      ? plan.pricing.yearly
      : plan.pricing.monthly;

  const formatMoney = (n: number) => {
    const num = n.toLocaleString("en-US", {
      minimumFractionDigits: plan.currency.decimals,
      maximumFractionDigits: plan.currency.decimals,
    });
    return plan.currency.symbolPosition === "after"
      ? `${num} ${plan.currency.symbol}`
      : `${plan.currency.symbol}${num}`;
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!plan) return;
    setBusy(true);
    setError(null);
    setManualResult(null);

    try {
      const res = await fetch("/api/public/subscribe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode: plan.planCode,
          billingCycle,
          countryCode,
          couponCode: couponCode.trim() || null,
          restaurantName,
          ownerFullName,
          ownerEmail,
          ownerPhone,
          telegramUsername,
          city,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not start subscription checkout.");
        setBusy(false);
        return;
      }

      if (data.mode === "inquiry_logged" || data.mode === "manual_payment_link") {
        setManualResult({
          message: data.message,
          finalAmount: data.finalAmount,
          currencyCode: data.currencyCode,
        });
        setBusy(false);
        return;
      }

      if (data.mode === "stripe" && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      if (data.mode === "razorpay") {
        const ok = await loadRazorpayScript();
        const RzpCtor = (
          window as unknown as {
            Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
          }
        ).Razorpay;

        if (!ok || !RzpCtor) {
          setError("Could not load Razorpay checkout. Please try again.");
          setBusy(false);
          return;
        }

        const rzp = new RzpCtor({
          key: data.keyId,
          amount: data.amountMinor,
          currency: data.currencyCode,
          name: "Misti Agency — Misti QR Cafe",
          description: `${plan.name} (${billingCycle.toUpperCase()})`,
          order_id: data.orderId,
          prefill: {
            name: ownerFullName,
            email: ownerEmail,
            contact: ownerPhone,
          },
          theme: { color: "#2563eb" },
          modal: { ondismiss: () => setBusy(false) },
          handler: async (resp: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const vRes = await fetch("/api/public/subscribe/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  draftId: data.draftId,
                  provider: "razorpay",
                  razorpayOrderId: resp.razorpay_order_id,
                  razorpayPaymentId: resp.razorpay_payment_id,
                  razorpaySignature: resp.razorpay_signature,
                }),
              });
              const vData = await vRes.json();
              if (!vRes.ok) {
                setError(
                  vData.error ||
                    "Payment received but activation needs manual review. Contact support."
                );
              } else {
                setActivated({
                  restaurantCode: vData.restaurantCode,
                  ownerUsername: vData.ownerUsername,
                  invoiceNumber: vData.invoiceNumber,
                  portalLoginUrl: vData.portalLoginUrl,
                  passwordSetupLink: vData.passwordSetupLink,
                });
              }
            } catch {
              setError("Network error verifying payment.");
            } finally {
              setBusy(false);
            }
          },
        });
        rzp.open();
      }
    } catch {
      setError("Network error. Please try again.");
      setBusy(false);
    }
  }

  const mailtoSubject = encodeURIComponent(
    `Subscription Request: ${plan.name} (${billingCycle.toUpperCase()}) — ${restaurantName || "My Restaurant"}`
  );
  const mailtoBody = encodeURIComponent(
    `Hello Misti Agency Team,\n\nI want to subscribe to ${plan.name} (${billingCycle}).\nRestaurant: ${restaurantName}\nOwner: ${ownerFullName}\nCountry: ${countryName} (${plan.currency.code})\nPhone/WhatsApp: ${ownerPhone}\nTelegram: ${telegramUsername}\nCoupon: ${couponCode}\n`
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-blue-600">
              Misti Agency SaaS Subscription
            </p>
            <h2 className="text-lg font-black text-slate-900">
              {plan.name}{" "}
              {!plan.isCustomPricing && (
                <span className="font-mono text-blue-700">
                  &bull; {formatMoney(displayAmount)}/{billingCycle === "yearly" ? "yr" : "mo"}
                </span>
              )}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-600 hover:bg-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6">
          {error && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700">
              {error}
            </div>
          )}

          {/* CASE 1: INSTANT AUTO-ACTIVATION SUCCESS */}
          {activated ? (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-xl font-black text-slate-900">
                Payment Verified &amp; Account Live!
              </h3>
              <p className="text-xs text-slate-600">
                Your private Misti QR Cafe workspace has been created automatically.
              </p>

              <div className="grid gap-2 rounded-2xl bg-slate-50 p-4 text-left text-xs sm:grid-cols-2">
                <p><strong>Restaurant ID:</strong> <code className="font-mono">{activated.restaurantCode}</code></p>
                <p><strong>Invoice #:</strong> <code className="font-mono">{activated.invoiceNumber}</code></p>
                <p><strong>Owner Login ID:</strong> <code className="font-mono text-blue-700">{activated.ownerUsername}</code></p>
                <p><strong>Portal URL:</strong> <a href={activated.portalLoginUrl} className="font-bold text-blue-600 underline">/login</a></p>
              </div>

              {activated.passwordSetupLink && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50 p-3.5 text-left text-xs">
                  <p className="font-extrabold text-blue-950">
                    Set Your Permanent Password Now:
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <a
                      href={activated.passwordSetupLink}
                      className="flex-1 rounded-xl bg-blue-600 py-2 text-center font-extrabold text-white hover:bg-blue-700"
                    >
                      Set Password &amp; Open Software
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activated.passwordSetupLink!);
                        setCopiedLink(true);
                        setTimeout(() => setCopiedLink(false), 2000);
                      }}
                      className="rounded-xl border border-blue-300 bg-white px-3 py-2 font-bold text-blue-800"
                    >
                      {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : manualResult ? (
            /* CASE 2: MANUAL PAYMENT LINK / ENTERPRISE REQUEST LOGGED */
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-blue-100 text-blue-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-black text-slate-900">
                Request Received!
              </h3>
              <p className="text-xs text-slate-600">{manualResult.message}</p>
              <a
                href={`mailto:${supportEmail}?subject=${mailtoSubject}&body=${mailtoBody}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 py-3 text-xs font-extrabold text-white"
              >
                <Send className="h-4 w-4" />
                Also Send Direct Email to {supportEmail}
              </a>
            </div>
          ) : (
            /* CASE 3: PRE-CHECKOUT FORM */
            <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-bold text-slate-700">
                    Restaurant / Cafe Name *
                  </label>
                  <input
                    required
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="e.g., Aroma Bistro"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700">
                    Owner Full Name *
                  </label>
                  <input
                    required
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    placeholder="Your Full Name"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700">
                    Official Email *
                  </label>
                  <input
                    required
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@restaurant.com"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700">
                    Phone / WhatsApp *
                  </label>
                  <input
                    required
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    placeholder="+91 / +1 ..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700">
                    Telegram Username (For Private Link)
                  </label>
                  <input
                    value={telegramUsername}
                    onChange={(e) => setTelegramUsername(e.target.value)}
                    placeholder="@yourusername"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700">
                    City ({countryName})
                  </label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              {!plan.isCustomPricing && (
                <div>
                  <label className="block font-bold text-slate-700">
                    Coupon / Launch Offer Code (Optional)
                  </label>
                  <input
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder="LAUNCH20 (20% OFF First Year)"
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-blue-700 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CreditCard className="h-4 w-4" />
                )}
                {busy
                  ? "Preparing Secure Checkout..."
                  : plan.isCustomPricing
                    ? "Request Custom Enterprise Quote"
                    : `Proceed to Pay ${formatMoney(displayAmount)} (${plan.currency.code})`}
              </button>

              <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
                <Lock className="h-3.5 w-3.5 text-emerald-600" />
                Instant activation after verified payment &bull; Private portal
                link sent via Email &amp; Telegram
              </p>
              <p className="flex items-center justify-center gap-1 text-center text-[10px] text-slate-400">
                <ShieldCheck className="h-3 w-3 text-blue-600" />
                0% commission on your restaurant food orders — customer payments
                go 100% directly to your bank.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
