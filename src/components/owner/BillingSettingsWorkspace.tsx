/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  CheckCircle2,
  CreditCard,
  Download,
  Globe2,
  KeyRound,
  Lock,
  Printer,
  QrCode,
  Receipt,
  Save,
  ShieldCheck,
} from "lucide-react";
import {
  downloadBillPdf,
  printThermalReceipt,
} from "@/lib/billing/receiptPrinter";
import type {
  RestaurantBillingProfile,
  SettledBillRecord,
} from "@/types/billing";

interface BillingSettingsWorkspaceProps {
  profile: RestaurantBillingProfile;
  recentBills: SettledBillRecord[];
  gatewayConfig: {
    paymentGateway: "none" | "razorpay" | "stripe";
    gatewayMode: "test" | "live";
    gatewayKeyId: string;
    hasSecret: boolean;
    maskedSecret: string | null;
    allowTableOnlinePay: boolean;
    allowTableCashPay: boolean;
  };
}

export function BillingSettingsWorkspace({
  profile,
  recentBills,
  gatewayConfig,
}: BillingSettingsWorkspaceProps) {
  const router = useRouter();
  const [payFirstEnabled, setPayFirstEnabled] = useState(profile.payFirstEnabled);
  const [upiId, setUpiId] = useState(profile.upiId || "");
  const [upiPayeeName, setUpiPayeeName] = useState(
    profile.upiPayeeName || profile.name
  );
  const [gstEnabled, setGstEnabled] = useState(profile.gstEnabled);
  const [taxPercent, setTaxPercent] = useState(String(profile.taxPercent || 5));
  const [serviceChargePercent, setServiceChargePercent] = useState(
    String(profile.serviceChargePercent || 0)
  );
  const [gstin, setGstin] = useState(profile.gstin || "");
  const [billFooterNote, setBillFooterNote] = useState(
    profile.billFooterNote || "Thank you for dining with us! Visit again."
  );

  // BYOK Gateway state
  const [paymentGateway, setPaymentGateway] = useState<
    "none" | "razorpay" | "stripe"
  >(gatewayConfig.paymentGateway);
  const [gatewayMode, setGatewayMode] = useState<"test" | "live">(
    gatewayConfig.gatewayMode
  );
  const [gatewayKeyId, setGatewayKeyId] = useState(gatewayConfig.gatewayKeyId);
  const [gatewayKeySecret, setGatewayKeySecret] = useState("");
  const [allowTableOnlinePay, setAllowTableOnlinePay] = useState(
    gatewayConfig.allowTableOnlinePay
  );
  const [allowTableCashPay, setAllowTableCashPay] = useState(
    gatewayConfig.allowTableCashPay
  );

  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [sampleQr, setSampleQr] = useState<string>("");

  useEffect(() => {
    const cleanUpi = upiId.trim();
    if (!cleanUpi || !cleanUpi.includes("@")) {
      setSampleQr("");
      return;
    }
    const upiUri = `upi://pay?pa=${encodeURIComponent(cleanUpi)}&pn=${encodeURIComponent(
      upiPayeeName.trim() || profile.name
    )}&cu=${encodeURIComponent(profile.currencyCode || "INR")}`;

    QRCode.toDataURL(upiUri, { width: 220, margin: 1 })
      .then((url) => setSampleQr(url))
      .catch(() => setSampleQr(""));
  }, [upiId, upiPayeeName, profile.name, profile.currencyCode]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/owner/billing-settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          payFirstEnabled,
          upiId: upiId.trim() || null,
          upiPayeeName: upiPayeeName.trim() || null,
          gstEnabled,
          taxPercent: Number(taxPercent) || 0,
          serviceChargePercent: Number(serviceChargePercent) || 0,
          gstin: gstin.trim() || null,
          billFooterNote: billFooterNote.trim() || null,
          paymentGateway,
          gatewayMode,
          gatewayKeyId: gatewayKeyId.trim() || null,
          gatewayKeySecret: gatewayKeySecret.trim() || null,
          allowTableOnlinePay,
          allowTableCashPay,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save settings." });
      } else {
        setGatewayKeySecret("");
        setNotice({
          type: "ok",
          text: "Saved! Your Direct Payment Gateway, Pay-First & Invoice settings are now live.",
        });
        router.refresh();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  }

  const fmt = (n: number) => `${profile.currencySymbol}${n.toFixed(2)}`;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      {/* ACTIVE CURRENCY & LOCALE BANNER (ASSIGNED BY MISTI AGENCY SUPER ADMIN) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <div className="flex flex-wrap items-center gap-2 text-slate-700">
          <Globe2 className="h-4 w-4 text-orange-600" />
          <span>
            Active Region: <strong>{profile.countryCode || "IN"}</strong>
          </span>
          <span>&bull;</span>
          <span>
            Currency:{" "}
            <strong>
              {profile.currencyCode || "INR"} ({profile.currencySymbol})
            </strong>
          </span>
          <span>&bull;</span>
          <span>
            Tax Mode: <strong>{profile.taxLabel || "GST"}</strong>
          </span>
          <span>&bull;</span>
          <span>
            Timezone: <strong className="font-mono">{profile.timezone || "Asia/Kolkata"}</strong>
          </span>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
          Managed by Misti Agency
        </span>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        {/* DIRECT BYOK PAYMENT GATEWAY (PAY AT TABLE -> STRAIGHT TO CAFE BANK) */}
        <section className="space-y-4 rounded-2xl border-2 border-emerald-200 bg-white p-5">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-extrabold text-emerald-900">
              <CreditCard className="h-3.5 w-3.5" />
              Direct-to-Bank Payment Gateway (0% Platform Cut)
            </div>
            <h2 className="mt-2 text-lg font-extrabold text-slate-900">
              Connect Your Own Razorpay (India) or Stripe (Global) Account
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Guests can tap <strong>Pay Bill</strong> right on their phone after
              dining. Money goes <strong>100% directly into your own bank</strong>{" "}
              (Razorpay/Stripe deducts only their standard gateway fee). Secret
              keys are AES-256 encrypted on the server.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  id: "none",
                  title: "No Gateway (Counter / UPI)",
                  desc: "Collect Cash, UPI QR, or Card at counter",
                },
                {
                  id: "razorpay",
                  title: "Razorpay (Best for India)",
                  desc: "UPI, GPay, PhonePe, Paytm, Cards in INR",
                },
                {
                  id: "stripe",
                  title: "Stripe (Best for US/Global)",
                  desc: "Cards, Apple Pay, Google Pay in USD/EUR/GBP/AED",
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentGateway(opt.id)}
                className={`rounded-xl border-2 p-3.5 text-left transition ${
                  paymentGateway === opt.id
                    ? "border-emerald-600 bg-emerald-50/60"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <p className="text-xs font-extrabold text-slate-900">
                  {opt.title}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{opt.desc}</p>
              </button>
            ))}
          </div>

          {paymentGateway !== "none" && (
            <div className="grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Environment Mode
                </label>
                <div className="mt-1 flex gap-2">
                  {(["test", "live"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setGatewayMode(m)}
                      className={`flex-1 rounded-xl border py-2 text-xs font-extrabold uppercase ${
                        gatewayMode === m
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700"
                      }`}
                    >
                      {m} Mode
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <KeyRound className="h-3.5 w-3.5" />
                  {paymentGateway === "razorpay"
                    ? "Razorpay Key ID *"
                    : "Stripe Publishable Key *"}
                </label>
                <input
                  type="text"
                  value={gatewayKeyId}
                  onChange={(e) => setGatewayKeyId(e.target.value)}
                  placeholder={
                    paymentGateway === "razorpay"
                      ? "rzp_test_... or rzp_live_..."
                      : "pk_test_... or pk_live_..."
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <Lock className="h-3.5 w-3.5 text-emerald-700" />
                  {paymentGateway === "razorpay"
                    ? "Razorpay Key Secret"
                    : "Stripe Secret Key"}{" "}
                  {gatewayConfig.hasSecret && (
                    <span className="ml-1 rounded bg-emerald-100 px-2 py-0.5 font-mono text-[10px] text-emerald-800">
                      Saved ({gatewayConfig.maskedSecret || "Encrypted"}) — leave
                      blank to keep
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={gatewayKeySecret}
                  onChange={(e) => setGatewayKeySecret(e.target.value)}
                  placeholder={
                    gatewayConfig.hasSecret
                      ? "Enter new secret only if rotating keys..."
                      : paymentGateway === "razorpay"
                        ? "Paste Razorpay Key Secret"
                        : "sk_test_... or sk_live_..."
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-4 pt-1">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={allowTableOnlinePay}
                onChange={(e) => setAllowTableOnlinePay(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              Show Online Payment in Customer &ldquo;Pay Bill&rdquo; Popup
            </label>
            <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={allowTableCashPay}
                onChange={(e) => setAllowTableCashPay(e.target.checked)}
                className="h-4 w-4 accent-emerald-600"
              />
              Show &ldquo;Pay Cash / Card at Counter&rdquo; Option to Customer
            </label>
          </div>
        </section>

        {/* MODE 4: DIRECT PAY-FIRST UPI */}
        <section className="rounded-2xl border-2 border-violet-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-0.5 text-[11px] font-extrabold text-violet-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                Mode 4: Optional Pre-Pay Counter Flow
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-slate-900">
                Direct Pay-First (Pay via UPI Before Kitchen Starts)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Turn ON for fast-food / self-service cafes. Keep OFF for standard
                dine-in restaurants where guests eat first and tap{" "}
                <strong>Pay Bill</strong> (Online or Cash) after dining.
              </p>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={payFirstEnabled}
              onClick={() => setPayFirstEnabled((v) => !v)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2"
            >
              <span
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  payFirstEnabled ? "bg-violet-600" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    payFirstEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </span>
              <span className="text-xs font-extrabold text-slate-900">
                {payFirstEnabled ? "Pay-First ON" : "Eat First, Pay Later"}
              </span>
            </button>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="space-y-3 sm:col-span-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Cafe UPI ID {payFirstEnabled ? "*" : "(Optional — India)"}
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g., misticafe@okaxis or 9876543210@ybl"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  UPI Payee / Business Display Name
                </label>
                <input
                  type="text"
                  value={upiPayeeName}
                  onChange={(e) => setUpiPayeeName(e.target.value)}
                  placeholder={profile.name}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-3 text-center">
              {sampleQr ? (
                <>
                  <img
                    src={sampleQr}
                    alt="Cafe UPI Preview QR"
                    className="h-28 w-28 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <p className="mt-1.5 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                    UPI QR Ready
                  </p>
                </>
              ) : (
                <div className="py-3 text-xs text-slate-400">
                  <QrCode className="mx-auto h-7 w-7 text-slate-300" />
                  <p className="mt-1">Optional UPI QR</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* TAX & THERMAL RECEIPT SETTINGS */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-orange-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              {profile.taxLabel || "GST"} Invoice &amp; Thermal Receipt Settings
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs font-bold text-slate-800">
              <input
                type="checkbox"
                checked={gstEnabled}
                onChange={(e) => setGstEnabled(e.target.checked)}
                className="h-4 w-4 accent-orange-600"
              />
              Enable {profile.taxLabel || "GST"} on Bills
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                {profile.taxLabel || "GST"} (%)
              </label>
              <input
                type="number"
                step="0.25"
                min={0}
                max={40}
                disabled={!gstEnabled}
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-50"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                Service Charge (%)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={30}
                value={serviceChargePercent}
                onChange={(e) => setServiceChargePercent(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                {profile.taxIdLabel || "GSTIN"} (Optional)
              </label>
              <input
                type="text"
                maxLength={25}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="Tax registration number"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700">
                Thermal Receipt Footer Message
              </label>
              <input
                type="text"
                maxLength={180}
                value={billFooterNote}
                onChange={(e) => setBillFooterNote(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-extrabold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save Gateway, Tax & Billing Settings"}
            </button>
          </div>
        </section>
      </form>

      {/* SETTLED INVOICE HISTORY */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-extrabold text-slate-900">
          Settled Invoice History ({recentBills.length})
        </h3>
        {recentBills.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No settled bills yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100">
            {recentBills.map((bill) => (
              <div
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-extrabold text-slate-900">
                      {bill.billNumber}
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                      Table {bill.tableNumber}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                      {bill.paymentMethod.replace("counter_", "")}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {new Date(bill.paidAt).toLocaleString("en-IN", {
                      timeZone: profile.timezone || "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="mr-1 text-sm font-extrabold text-slate-900">
                    {fmt(bill.grandTotal)}
                  </span>
                  <button
                    type="button"
                    onClick={() => printThermalReceipt(bill, profile)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBillPdf(bill, profile)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    PDF
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
