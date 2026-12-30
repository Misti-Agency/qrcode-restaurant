"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
} from "lucide-react";
import { calculateBillTotals } from "@/lib/billing/billCalculator";
import {
  downloadBillPdf,
  printThermalReceipt,
} from "@/lib/billing/receiptPrinter";
import type {
  OpenTableBillGroup,
  RestaurantBillingProfile,
  SettledBillRecord,
  SettlementMethod,
} from "@/types/billing";

interface TableBillingPanelProps {
  onBillSettled: () => Promise<void> | void;
  refreshTrigger: string;
}

export function TableBillingPanel({
  onBillSettled,
  refreshTrigger,
}: TableBillingPanelProps) {
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<RestaurantBillingProfile | null>(null);
  const [openTables, setOpenTables] = useState<OpenTableBillGroup[]>([]);
  const [recentBills, setRecentBills] = useState<SettledBillRecord[]>([]);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Active settlement form state per tableId
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<SettlementMethod>("cash");
  const [discountInput, setDiscountInput] = useState<string>("0");
  const [paymentRef, setPaymentRef] = useState<string>("");
  const [customerName, setCustomerName] = useState<string>("");
  const [closeSession, setCloseSession] = useState<boolean>(true);
  const [settling, setSettling] = useState<boolean>(false);
  const [lastSettledBill, setLastSettledBill] = useState<SettledBillRecord | null>(
    null
  );

  const loadBills = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/bills", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setProfile(data.profile || null);
      setOpenTables(data.openTables || []);
      setRecentBills(data.recentBills || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBills();
  }, [loadBills, refreshTrigger]);

  function openSettleBox(tbl: OpenTableBillGroup) {
    setActiveTableId(tbl.tableId);
    setPaymentMethod("cash");
    setDiscountInput("0");
    setPaymentRef("");
    setCustomerName("");
    setCloseSession(true);
    setNotice(null);
  }

  async function handleSettleTable(tbl: OpenTableBillGroup) {
    setSettling(true);
    setNotice(null);
    try {
      const discountAmt = Math.max(0, Number(discountInput) || 0);
      const res = await fetch("/api/staff/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tableId: tbl.tableId,
          paymentMethod,
          discountAmount: discountAmt,
          paymentReference: paymentRef.trim() || null,
          customerName: customerName.trim() || null,
          closeTableSession: closeSession,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not settle bill." });
      } else {
        setLastSettledBill(data.bill);
        setActiveTableId(null);
        setNotice({
          type: "ok",
          text: `Bill ${data.bill.billNumber} settled for Table ${tbl.tableNumber} (${
            profile?.currencySymbol || "₹"
          }${Number(data.bill.grandTotal).toFixed(2)})! Table reset & ready for next guest.`,
        });
        await loadBills();
        await onBillSettled();
      }
    } catch {
      setNotice({ type: "err", text: "Network error while settling bill." });
    } finally {
      setSettling(false);
    }
  }

  const sym = profile?.currencySymbol || "₹";
  const fmt = (n: number) => `${sym}${n.toFixed(2)}`;

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading open table bills...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {notice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {notice.text}
          </span>

          {lastSettledBill && profile && notice.type === "ok" && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => printThermalReceipt(lastSettledBill, profile)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => downloadBillPdf(lastSettledBill, profile)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                PDF
              </button>
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: OPEN UNBILLED TABLES */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">
              Open Tables Ready for Billing ({openTables.length})
            </h3>
            <p className="text-xs text-slate-500">
              All approved/served orders for a table are automatically combined into
              one GST bill.
            </p>
          </div>
          <button
            type="button"
            onClick={loadBills}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Bills
          </button>
        </div>

        {openTables.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No unbilled tables right now. Once an order is accepted into Kitchen or
            Served, it appears here for billing.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {openTables.map((tbl) => {
              const isOpen = activeTableId === tbl.tableId;
              const liveCalc = calculateBillTotals({
                subtotal: tbl.subtotal,
                discountAmount: isOpen ? Math.max(0, Number(discountInput) || 0) : 0,
                serviceChargePercent: tbl.serviceChargePercent,
                gstEnabled: tbl.gstEnabled,
                taxPercent: tbl.taxPercent,
              });

              return (
                <div
                  key={tbl.tableId}
                  className="rounded-2xl border-2 border-slate-200 bg-white p-4 shadow-2xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-extrabold text-white">
                          Table {tbl.tableNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {tbl.tableZone}
                        </span>
                        {tbl.hasInProgressKitchen && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                            Kitchen Cooking
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        Orders:{" "}
                        <strong>
                          {tbl.orderNumbers.map((n) => `#${n}`).join(", ")}
                        </strong>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xl font-black text-slate-900">
                        {fmt(liveCalc.grandTotal)}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">
                        Incl. {tbl.gstEnabled ? `${tbl.taxPercent}% GST` : "No GST"}
                      </p>
                    </div>
                  </div>

                  {/* Merged Items Breakdown */}
                  <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                    {tbl.items.map((it, idx) => (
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
                    <div className="mt-2 space-y-1 border-t border-slate-200 pt-2 text-[11px] text-slate-600">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{fmt(liveCalc.subtotal)}</span>
                      </div>
                      {liveCalc.discountAmount > 0 && (
                        <div className="flex justify-between font-semibold text-emerald-700">
                          <span>Discount</span>
                          <span>-{fmt(liveCalc.discountAmount)}</span>
                        </div>
                      )}
                      {liveCalc.serviceChargeAmount > 0 && (
                        <div className="flex justify-between">
                          <span>Service Charge ({liveCalc.serviceChargePercent}%)</span>
                          <span>{fmt(liveCalc.serviceChargeAmount)}</span>
                        </div>
                      )}
                      {liveCalc.taxAmount > 0 && (
                        <div className="flex justify-between">
                          <span>GST / Tax ({liveCalc.taxPercent}%)</span>
                          <span>{fmt(liveCalc.taxAmount)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {!isOpen ? (
                    <button
                      type="button"
                      onClick={() => openSettleBox(tbl)}
                      className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 py-2.5 text-xs font-extrabold text-white hover:bg-orange-700"
                    >
                      <Receipt className="h-4 w-4" />
                      Generate Bill &amp; Collect Payment
                    </button>
                  ) : (
                    <div className="mt-3 space-y-3 rounded-xl border border-orange-200 bg-orange-50/40 p-3.5">
                      <div>
                        <p className="text-xs font-bold text-slate-800">
                          1. Payment Received Via:
                        </p>
                        <div className="mt-1.5 grid grid-cols-3 gap-2">
                          {(
                            [
                              { id: "cash", label: "Cash", icon: Banknote },
                              { id: "counter_upi", label: "Online / UPI", icon: QrCode },
                              { id: "counter_card", label: "Card", icon: CreditCard },
                            ] as const
                          ).map((m) => {
                            const Icon = m.icon;
                            const active = paymentMethod === m.id;
                            return (
                              <button
                                key={m.id}
                                type="button"
                                onClick={() => setPaymentMethod(m.id)}
                                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-extrabold transition ${
                                  active
                                    ? "border-slate-900 bg-slate-900 text-white"
                                    : "border-slate-200 bg-white text-slate-700"
                                }`}
                              >
                                <Icon className="h-3.5 w-3.5" />
                                {m.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700">
                            Discount ({sym})
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={tbl.subtotal}
                            value={discountInput}
                            onChange={(e) => setDiscountInput(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700">
                            UPI Ref / Slip No.
                          </label>
                          <input
                            type="text"
                            value={paymentRef}
                            onChange={(e) => setPaymentRef(e.target.value)}
                            placeholder="Optional"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700">
                            Guest Name
                          </label>
                          <input
                            type="text"
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Optional"
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                          />
                        </div>
                      </div>

                      <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                        <input
                          type="checkbox"
                          checked={closeSession}
                          onChange={(e) => setCloseSession(e.target.checked)}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Reset Table Session after settlement (fresh OTP/session for
                        next guest)
                      </label>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={settling}
                          onClick={() => handleSettleTable(tbl)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {settling
                            ? "Settling..."
                            : `Confirm Paid ${fmt(liveCalc.grandTotal)}`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTableId(null)}
                          className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: RECENT SETTLED BILLS & REPRINT RECEIPTS */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-extrabold text-slate-900">
          Recent Settled Bills &amp; Thermal Receipts ({recentBills.length})
        </h3>
        {recentBills.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Settled bills will appear here with 1-click Thermal Print &amp; PDF
            Download.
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
                    {bill.paymentReference && (
                      <span className="font-mono text-[11px] text-slate-500">
                        Ref: {bill.paymentReference}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-500">
                    {new Date(bill.paidAt).toLocaleString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "2-digit",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                    {bill.customerName ? ` • ${bill.customerName}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="mr-1 text-sm font-extrabold text-slate-900">
                    {fmt(bill.grandTotal)}
                  </span>
                  {profile && (
                    <>
                      <button
                        type="button"
                        onClick={() => printThermalReceipt(bill, profile)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Print
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadBillPdf(bill, profile)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        PDF
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
