/* eslint-disable @next/next/no-img-element */
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Download,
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
}

export function BillingSettingsWorkspace({
  profile,
  recentBills,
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
    )}&cu=INR`;

    QRCode.toDataURL(upiUri, { width: 220, margin: 1 })
      .then((url) => setSampleQr(url))
      .catch(() => setSampleQr(""));
  }, [upiId, upiPayeeName, profile.name]);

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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save settings." });
      } else {
        setNotice({
          type: "ok",
          text: payFirstEnabled
            ? "Saved! Direct Pay-First UPI mode is now LIVE for all QR customers."
            : "Billing & GST invoice settings saved!",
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
        {/* MODE 4: DIRECT PAY-FIRST UPI */}
        <section className="rounded-2xl border-2 border-violet-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-violet-100 px-3 py-0.5 text-[11px] font-extrabold text-violet-900">
                <ShieldCheck className="h-3.5 w-3.5" />
                Mode 4: Zero-Fake-Order Option
              </div>
              <h2 className="mt-2 text-lg font-extrabold text-slate-900">
                Direct Pay-First (Customer Pays via UPI Before Kitchen)
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Best for cafes, fast-food &amp; self-service counters. When ON,
                guests see your live UPI QR &amp; Pay button inside their cart.
                No OTP or GPS needed — Cashier confirms payment in 1 tap and
                order goes straight to Kitchen (and auto-records as Paid Bill).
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
                {payFirstEnabled ? "Pay-First ON" : "Pay-Later (Dine-In)"}
              </span>
            </button>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="space-y-3 sm:col-span-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Cafe UPI ID {payFirstEnabled ? "*" : "(Optional)"}
                </label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="e.g., misticafe@okaxis or 9876543210@ybl"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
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
                    className="h-32 w-32 rounded-lg border border-slate-200 bg-white p-1"
                  />
                  <p className="mt-1.5 text-[11px] font-bold text-emerald-700">
                    <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />
                    Live UPI QR Ready
                  </p>
                </>
              ) : (
                <div className="py-4 text-xs text-slate-400">
                  <QrCode className="mx-auto h-8 w-8 text-slate-300" />
                  <p className="mt-1">Enter UPI ID to preview QR</p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* GST, SERVICE CHARGE & THERMAL RECEIPT SETTINGS */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-orange-600" />
            <h2 className="text-base font-extrabold text-slate-900">
              GST Invoice &amp; Thermal Receipt Settings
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
              Enable GST / Tax on Bills
            </label>

            <div>
              <label className="block text-xs font-bold text-slate-700">
                GST / Tax (%)
              </label>
              <input
                type="number"
                step="0.5"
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
                Restaurant GSTIN (Optional)
              </label>
              <input
                type="text"
                maxLength={25}
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
                placeholder="e.g., 24ABCDE1234F1Z5"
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
              {saving ? "Saving..." : "Save Billing & Pay-First Settings"}
            </button>
          </div>
        </section>
      </form>

      {/* OWNER BILL HISTORY & RECEIPT REPRINT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-base font-extrabold text-slate-900">
          Settled Invoice History ({recentBills.length})
        </h3>
        {recentBills.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No settled bills yet. Settle a table bill from Cashier Monitor → Table
            Billing.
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
                      timeZone: "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {bill.taxAmount > 0 ? ` • GST: ${fmt(bill.taxAmount)}` : ""}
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
