/* eslint-disable @next/next/no-img-element */
"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Loader2,
  Receipt,
  ShieldCheck,
  X,
} from "lucide-react";
import { downloadBillPdf } from "@/lib/billing/receiptPrinter";
import type {
  BillSnapshotItem,
  RestaurantBillingProfile,
  SettledBillRecord,
} from "@/types/billing";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export interface CustomerTableBillSummary {
  tableNumber: string;
  tableZone: string;
  orderCount: number;
  orderNumbers: Array<string | number>;
  items: BillSnapshotItem[];
  subtotal: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  gstEnabled: boolean;
  taxLabel: string;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  currencyCode: string;
  currencySymbol: string;
  paymentGateway: "none" | "razorpay" | "stripe";
  allowOnlinePay: boolean;
  allowCashPay: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
}

interface CustomerPayBillModalProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  qrToken: string;
  sessionToken: string | null;
  billSummary: CustomerTableBillSummary | null;
  profile: RestaurantBillingProfile | null;
  paidReceipt: SettledBillRecord | null;
  onPaymentCompleted: (bill: SettledBillRecord) => void;
  onRefreshBill: () => Promise<void>;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") return resolve(false);
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function CustomerPayBillModal({
  open,
  onClose,
  slug,
  qrToken,
  sessionToken,
  billSummary,
  profile,
  paidReceipt,
  onPaymentCompleted,
  onRefreshBill,
}: CustomerPayBillModalProps) {
  const [paying, setPaying] = useState(false);
  const [cashSending, setCashSending] = useState(false);
  const [cashSent, setCashSent] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [upiQrUrl, setUpiQrUrl] = useState("");

  const upiLink =
    billSummary?.upiId && billSummary.grandTotal > 0
      ? `upi://pay?pa=${encodeURIComponent(billSummary.upiId)}&pn=${encodeURIComponent(
          billSummary.upiPayeeName || profile?.name || "Cafe"
        )}&am=${encodeURIComponent(billSummary.grandTotal.toFixed(2))}&cu=${encodeURIComponent(
          billSummary.currencyCode || "INR"
        )}&tn=${encodeURIComponent(`Table ${billSummary.tableNumber} Bill`)}`
      : "";

  useEffect(() => {
    if (!upiLink || billSummary?.paymentGateway !== "none") {
      setUpiQrUrl("");
      return;
    }
    QRCode.toDataURL(upiLink, { width: 200, margin: 1 })
      .then(setUpiQrUrl)
      .catch(() => setUpiQrUrl(""));
  }, [upiLink, billSummary?.paymentGateway]);

  const handleOnlinePay = useCallback(async () => {
    if (!sessionToken || !billSummary) return;
    setPaying(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/public/bill/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          qrToken,
          sessionToken,
          returnUrl: window.location.href,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Could not start online payment.");
        setPaying(false);
        return;
      }

      // STRIPE REDIRECT CHECKOUT (GLOBAL)
      if (data.provider === "stripe" && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
        return;
      }

      // RAZORPAY POPUP CHECKOUT (INDIA)
      if (data.provider === "razorpay") {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setErrorMsg(
            "Could not load Razorpay checkout. Please check internet or pay Cash/UPI."
          );
          setPaying(false);
          return;
        }

        const rzp = new window.Razorpay({
          key: data.keyId,
          amount: data.amountMinor,
          currency: data.currencyCode,
          name: data.restaurantName,
          description: data.description,
          order_id: data.orderId,
          theme: { color: "#ea580c" },
          modal: {
            ondismiss: () => setPaying(false),
          },
          handler: async (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => {
            try {
              const vRes = await fetch("/api/public/bill/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  slug,
                  qrToken,
                  sessionToken,
                  provider: "razorpay",
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }),
              });
              const vData = await vRes.json();
              if (!vRes.ok) {
                setErrorMsg(
                  vData.error ||
                    "Payment received but verification failed. Show receipt to cashier."
                );
              } else if (vData.bill) {
                onPaymentCompleted(vData.bill);
                await onRefreshBill();
              }
            } catch {
              setErrorMsg("Network error verifying payment.");
            } finally {
              setPaying(false);
            }
          },
        });
        rzp.open();
      }
    } catch {
      setErrorMsg("Network error starting payment.");
      setPaying(false);
    }
  }, [
    billSummary,
    onPaymentCompleted,
    onRefreshBill,
    qrToken,
    sessionToken,
    slug,
  ]);

  async function handlePayCashAtCounter() {
    if (!billSummary) return;
    setCashSending(true);
    setErrorMsg(null);
    try {
      const amtStr = `${billSummary.currencySymbol}${billSummary.grandTotal.toFixed(2)}`;
      const res = await fetch("/api/public/waiter-call", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug,
          qrToken,
          sessionToken,
          reason: `Pay Cash Bill (${amtStr})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Staff has already been notified.");
      } else {
        setCashSent(true);
      }
    } catch {
      setErrorMsg("Network error notifying staff.");
    } finally {
      setCashSending(false);
    }
  }

  if (!open) return null;

  const sym = billSummary?.currencySymbol || profile?.currencySymbol || "₹";
  const fmt = (n: number) => `${sym}${n.toFixed(2)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-emerald-600" />
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Table Bill &amp; Payment
              </h2>
              <p className="text-xs text-slate-500">
                {profile?.name} &bull; Table{" "}
                {billSummary?.tableNumber || paidReceipt?.tableNumber || "-"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-slate-100 p-2 text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-bold text-red-700">
              {errorMsg}
            </div>
          )}

          {/* CASE 1: BILL ALREADY PAID — SHOW RECEIPT DOWNLOAD */}
          {paidReceipt && !billSummary && (
            <div className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Bill Paid Successfully!
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Invoice <strong className="font-mono">{paidReceipt.billNumber}</strong>{" "}
                  &bull; Paid {fmt(paidReceipt.grandTotal)} via{" "}
                  <strong className="uppercase">
                    {paidReceipt.paymentMethod.replace("counter_", "")}
                  </strong>
                </p>
                {paidReceipt.paymentReference && (
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                    Ref: {paidReceipt.paymentReference}
                  </p>
                )}
              </div>

              {profile && (
                <button
                  type="button"
                  onClick={() => downloadBillPdf(paidReceipt, profile)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
                >
                  <Download className="h-4 w-4" />
                  Download Digital Bill (PDF)
                </button>
              )}
            </div>
          )}

          {/* CASE 2: ACTIVE UNBILLED TABLE BILL */}
          {billSummary && (
            <>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>
                    Combined Orders:{" "}
                    <strong>
                      {billSummary.orderNumbers.map((n) => `#${n}`).join(", ")}
                    </strong>
                  </span>
                  <span className="font-mono font-bold text-slate-700">
                    {billSummary.currencyCode}
                  </span>
                </div>

                <div className="mt-3 space-y-2 border-t border-slate-200 pt-3 text-xs">
                  {billSummary.items.map((it, idx) => (
                    <div
                      key={`${it.itemName}-${idx}`}
                      className="flex justify-between gap-2"
                    >
                      <span className="font-semibold text-slate-800">
                        {it.quantity}× {it.itemName}
                        {it.variantName ? ` (${it.variantName})` : ""}
                        {it.addonsLabel ? ` + ${it.addonsLabel}` : ""}
                      </span>
                      <span className="shrink-0 font-bold text-slate-900">
                        {fmt(it.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>{fmt(billSummary.subtotal)}</span>
                  </div>
                  {billSummary.serviceChargeAmount > 0 && (
                    <div className="flex justify-between">
                      <span>
                        Service Charge ({billSummary.serviceChargePercent}%)
                      </span>
                      <span>{fmt(billSummary.serviceChargeAmount)}</span>
                    </div>
                  )}
                  {billSummary.taxAmount > 0 && (
                    <div className="flex justify-between">
                      <span>
                        {billSummary.taxLabel} ({billSummary.taxPercent}%)
                      </span>
                      <span>{fmt(billSummary.taxAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-black text-slate-900">
                    <span>Total Payable</span>
                    <span>{fmt(billSummary.grandTotal)}</span>
                  </div>
                </div>
              </div>

              {/* PAYMENT OPTION 1: DIRECT ONLINE GATEWAY (RAZORPAY OR STRIPE) */}
              {billSummary.allowOnlinePay &&
                billSummary.paymentGateway !== "none" && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={paying}
                      onClick={handleOnlinePay}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white shadow-md hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {paying ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CreditCard className="h-4 w-4" />
                      )}
                      {paying
                        ? "Opening Secure Checkout..."
                        : `Pay Online Now • ${fmt(billSummary.grandTotal)}`}
                    </button>
                    <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      Secured by{" "}
                      {billSummary.paymentGateway === "razorpay"
                        ? "Razorpay (UPI / Cards / Netbanking)"
                        : "Stripe (Cards / Apple Pay / Google Pay)"}{" "}
                      &bull; Direct to {profile?.name}
                    </p>
                  </div>
                )}

              {/* FALLBACK UPI QR IF NO GATEWAY KEYS YET */}
              {billSummary.allowOnlinePay &&
                billSummary.paymentGateway === "none" &&
                billSummary.upiId && (
                  <div className="space-y-2.5 rounded-2xl border border-violet-200 bg-violet-50/70 p-3.5 text-center">
                    <p className="text-xs font-extrabold text-violet-950">
                      Pay via Cafe UPI ({billSummary.upiId})
                    </p>
                    {upiQrUrl && (
                      <img
                        src={upiQrUrl}
                        alt="Cafe UPI QR"
                        className="mx-auto h-32 w-32 rounded-xl border border-violet-200 bg-white p-1.5"
                      />
                    )}
                    <a
                      href={upiLink}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-violet-700 py-2.5 text-xs font-extrabold text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open UPI App (GPay / PhonePe / Paytm)
                    </a>
                  </div>
                )}

              {/* PAYMENT OPTION 2: PAY CASH / CARD AT COUNTER */}
              {billSummary.allowCashPay && (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  {cashSent ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="mr-1 inline h-4 w-4" />
                      Staff notified! Our waiter will collect Cash ({fmt(billSummary.grandTotal)}) at Table {billSummary.tableNumber} or you can pay at the counter.
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={cashSending}
                      onClick={handlePayCashAtCounter}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-900 bg-white py-3 text-sm font-extrabold text-slate-900 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <Banknote className="h-4 w-4" />
                      {cashSending
                        ? "Notifying Counter..."
                        : `Pay Cash / Card at Table or Counter • ${fmt(billSummary.grandTotal)}`}
                    </button>
                  )}
                </div>
              )}
            </>
          )}

          {!billSummary && !paidReceipt && (
            <p className="py-6 text-center text-sm text-slate-500">
              No pending bill right now. Place an order first and your live bill
              will appear here.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
