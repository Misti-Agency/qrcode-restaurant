"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  KeyRound,
  MapPin,
  QrCode,
  Radio,
  Receipt,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
  Wallet,
  XCircle,
} from "lucide-react";
import { useLiveOperations } from "@/hooks/useLiveOperations";
import { TableBillingPanel } from "@/components/ops/TableBillingPanel";
import type { LiveOperationsPayload, LiveOrderCard } from "@/types/liveOps";

interface CashierLiveWorkspaceProps {
  initialData: LiveOperationsPayload;
}

const QUICK_REJECT_REASONS = [
  "Payment Not Received",
  "Suspected Fake / Prank Order",
  "Item Currently Out of Stock",
  "Guest Cancelled at Table",
];

function formatElapsed(iso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters}m away`;
  return `${(meters / 1000).toFixed(2)} km away`;
}

function formatRiskFlag(flag: string): string {
  if (flag === "wifi_ip_matched") return "Cafe WiFi Matched";
  if (flag === "gps_unavailable") return "GPS Not Shared";
  if (flag === "otp_session_verified") return "OTP Verified";
  if (flag === "awaiting_staff_otp") return "Waiting for OTP";
  if (flag === "manual_cashier_approval") return "Manual Approval";
  if (flag === "session_verified") return "Verified Table";
  if (flag === "pay_first_upi_ref_submitted") return "UPI Ref Provided";
  if (flag === "pay_first_upi_awaiting_check") return "Check UPI App";
  if (flag.startsWith("gps_inside_")) return "GPS Inside Cafe";
  if (flag.startsWith("gps_drift_")) return "GPS Edge Drift";
  if (flag.startsWith("gps_outside_")) return "GPS Outside Radius";
  return flag.replace(/_/g, " ");
}

export function CashierLiveWorkspace({ initialData }: CashierLiveWorkspaceProps) {
  const {
    feed,
    soundEnabled,
    toggleSound,
    testSound,
    syncing,
    realtimeConnected,
    refreshNow,
  } = useLiveOperations(initialData, "cashier");

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [rejectingOrderId, setRejectingOrderId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState(QUICK_REJECT_REASONS[0]);
  const [activeTab, setActiveTab] = useState<
    "queue" | "billing" | "kitchen" | "history"
  >("queue");

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const fmt = (n: number) => `${feed.currencySymbol}${n.toFixed(2)}`;
  const todaySplit = feed.todaySplit || {
    cash: 0,
    counter_upi: 0,
    counter_card: 0,
    todayTotal: 0,
    todayBillsCount: 0,
  };

  const queueOrders = feed.orders.filter((o) =>
    ["pending_payment", "needs_check", "pending_approval", "pending_otp"].includes(
      o.status
    )
  );
  const inProgressOrders = feed.orders.filter((o) =>
    ["approved", "preparing", "ready"].includes(o.status)
  );
  const completedOrders = feed.orders.filter((o) =>
    ["served", "rejected", "cancelled"].includes(o.status)
  );

  // Count distinct tables with unbilled active/served orders
  const unbilledTableCount = new Set(
    feed.orders
      .filter(
        (o) =>
          !o.isBilled &&
          ["approved", "preparing", "ready", "served"].includes(o.status)
      )
      .map((o) => o.tableId)
  ).size;

  async function runOrderAction(params: {
    orderId?: string;
    sessionId?: string;
    action:
      | "approve"
      | "verify_and_approve"
      | "confirm_payment_and_approve"
      | "reject"
      | "mark_served"
      | "verify_session_otp";
    rejectionReason?: string;
    successMsg: string;
  }) {
    const key = params.orderId || params.sessionId || "op";
    setBusyId(key);
    setNotice(null);
    try {
      const res = await fetch("/api/staff/orders/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: params.orderId,
          sessionId: params.sessionId,
          action: params.action,
          rejectionReason: params.rejectionReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Action failed." });
      } else {
        setNotice({ type: "ok", text: params.successMsg });
        setRejectingOrderId(null);
        await refreshNow(true);
      }
    } catch {
      setNotice({ type: "err", text: "Network error performing action." });
    } finally {
      setBusyId(null);
    }
  }

  async function runCallAction(callId: string, action: "acknowledge" | "resolve") {
    setBusyId(callId);
    setNotice(null);
    try {
      const res = await fetch("/api/staff/waiter-calls", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId, action }),
      });
      if (res.ok) {
        await refreshNow(true);
      }
    } finally {
      setBusyId(null);
    }
  }

  function renderOrderCard(order: LiveOrderCard) {
    const isPendingPayment = order.status === "pending_payment";
    const isNeedsCheck = order.status === "needs_check";
    const isPendingOtp = order.status === "pending_otp";
    const isPendingApproval = order.status === "pending_approval";
    const isActionable =
      isPendingPayment || isNeedsCheck || isPendingOtp || isPendingApproval;

    const effectiveRadius = Math.max(order.gpsRadiusMeters || 100, 50) + 40;
    const isInsideGps =
      order.distanceMeters !== null && order.distanceMeters <= effectiveRadius;

    return (
      <div
        key={order.id}
        className={`rounded-2xl border-2 bg-white p-4 shadow-2xs transition ${
          isPendingPayment
            ? "border-violet-400 bg-violet-50/30"
            : isNeedsCheck
              ? "border-amber-400 bg-amber-50/30"
              : isPendingApproval
                ? "border-orange-300"
                : isPendingOtp
                  ? "border-yellow-300 bg-yellow-50/30"
                  : order.status === "ready"
                    ? "border-emerald-400 bg-emerald-50/20"
                    : "border-slate-200"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-sm font-extrabold text-white">
                Table {order.tableNumber}
              </span>
              <span className="font-mono text-sm font-extrabold text-slate-900">
                #{order.orderNumber}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${
                  isPendingPayment
                    ? "bg-violet-200 text-violet-950"
                    : isNeedsCheck
                      ? "bg-amber-200 text-amber-950"
                      : isPendingOtp
                        ? "bg-yellow-200 text-yellow-950"
                        : isPendingApproval
                          ? "bg-orange-100 text-orange-800"
                          : order.status === "approved"
                            ? "bg-indigo-100 text-indigo-800"
                            : order.status === "preparing"
                              ? "bg-blue-100 text-blue-800"
                              : order.status === "ready"
                                ? "bg-emerald-100 text-emerald-800"
                                : order.status === "served"
                                  ? "bg-slate-200 text-slate-700"
                                  : "bg-red-100 text-red-700"
                }`}
              >
                {order.status.replace(/_/g, " ")}
              </span>
              {order.isBilled && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  PAID &amp; BILLED
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Clock className="h-3.5 w-3.5" />
                {formatElapsed(order.createdAt, nowMs)}
              </span>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                {order.riskScore > 35 ? (
                  <ShieldAlert className="h-3 w-3 text-amber-600" />
                ) : (
                  <ShieldCheck className="h-3 w-3 text-emerald-600" />
                )}
                {order.securityModeUsed === "pay_first_upi"
                  ? "Mode 4: Pay-First UPI"
                  : order.securityModeUsed === "strict_otp"
                    ? "Mode 1: OTP"
                    : order.securityModeUsed === "smart_risk"
                      ? `Mode 2: GPS (Risk ${order.riskScore})`
                      : "Mode 3: Manual"}
              </span>

              {order.paymentReference && (
                <span className="rounded-md bg-violet-100 px-2 py-0.5 font-mono font-extrabold text-violet-900">
                  UTR/Ref: {order.paymentReference}
                </span>
              )}

              {order.distanceMeters !== null && (
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-bold ${
                    isInsideGps
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-red-100 text-red-800"
                  }`}
                >
                  <MapPin className="h-3 w-3" />
                  {formatDistance(order.distanceMeters)} (
                  {isInsideGps ? "Inside" : "Outside"})
                </span>
              )}

              {order.customerLat !== null && order.customerLng !== null && (
                <a
                  href={`https://www.google.com/maps?q=${order.customerLat},${order.customerLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-bold text-blue-700 hover:bg-blue-100"
                >
                  <MapPin className="h-3 w-3" />
                  Open Map Pin
                </a>
              )}

              {order.riskFlags.slice(0, 2).map((flag) => (
                <span
                  key={flag}
                  className="rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-600"
                >
                  {formatRiskFlag(flag)}
                </span>
              ))}
            </div>
          </div>

          <div className="text-right">
            <p className="text-lg font-extrabold text-slate-900">
              {fmt(order.subtotal)}
            </p>
            <p className="text-[11px] text-slate-500">{order.tableZone}</p>
          </div>
        </div>

        <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm">
          {order.items.map((it) => (
            <div key={it.id} className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold text-slate-900">
                  <span className="mr-1.5 inline-block rounded bg-orange-600 px-1.5 py-0.5 text-xs font-extrabold text-white">
                    {it.quantity}×
                  </span>
                  {it.itemName}
                  {it.variantName && (
                    <span className="ml-1 text-xs font-bold text-orange-700">
                      ({it.variantName})
                    </span>
                  )}
                </p>
                {it.addons.length > 0 && (
                  <p className="ml-7 text-xs font-semibold text-slate-600">
                    + {it.addons.map((a) => a.name).join(", ")}
                  </p>
                )}
                {it.itemNotes && (
                  <p className="ml-7 mt-0.5 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-950">
                    Note: &ldquo;{it.itemNotes}&rdquo;
                  </p>
                )}
              </div>
              <span className="shrink-0 text-xs font-bold text-slate-700">
                {fmt(it.lineTotal)}
              </span>
            </div>
          ))}

          {order.customerNotes && (
            <div className="mt-2 rounded-lg border border-amber-300 bg-amber-100/80 px-2.5 py-1.5 text-xs font-bold text-amber-950">
              Order Note: {order.customerNotes}
            </div>
          )}
        </div>

        {order.rejectionReason && (
          <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700">
            Rejected: {order.rejectionReason}
          </p>
        )}

        {rejectingOrderId === order.id && (
          <div className="mt-3 space-y-2 rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-bold text-red-800">
              Select reason to cancel/reject Order #{order.orderNumber}:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                    rejectReason === r
                      ? "bg-red-700 text-white"
                      : "bg-white text-red-700 ring-1 ring-red-200"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() =>
                  runOrderAction({
                    orderId: order.id,
                    action: "reject",
                    rejectionReason: rejectReason,
                    successMsg: `Order #${order.orderNumber} rejected.`,
                  })
                }
                className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-red-700"
              >
                Confirm Reject
              </button>
              <button
                type="button"
                onClick={() => setRejectingOrderId(null)}
                className="rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-700 ring-1 ring-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {isActionable && rejectingOrderId !== order.id && (
          <div className="mt-3 flex flex-wrap gap-2">
            {isPendingPayment ? (
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() =>
                  runOrderAction({
                    orderId: order.id,
                    action: "confirm_payment_and_approve",
                    successMsg: `UPI Payment verified! Bill logged & Order #${order.orderNumber} sent to Kitchen!`,
                  })
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-violet-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-violet-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Payment Verified → Send to Kitchen
              </button>
            ) : (
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() =>
                  runOrderAction({
                    orderId: order.id,
                    action: isPendingApproval ? "approve" : "verify_and_approve",
                    successMsg: `Order #${order.orderNumber} (Table ${order.tableNumber}) sent to Kitchen!`,
                  })
                }
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isPendingApproval
                  ? "Accept → Send to Kitchen"
                  : "Verify Table & Send to Kitchen"}
              </button>
            )}

            <button
              type="button"
              disabled={busyId === order.id}
              onClick={() => {
                setRejectReason(QUICK_REJECT_REASONS[0]);
                setRejectingOrderId(order.id);
              }}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-extrabold text-red-700 hover:bg-red-100 disabled:opacity-50"
            >
              <XCircle className="h-4 w-4" />
              Reject
            </button>
          </div>
        )}

        {order.status === "ready" && (
          <div className="mt-3">
            <button
              type="button"
              disabled={busyId === order.id}
              onClick={() =>
                runOrderAction({
                  orderId: order.id,
                  action: "mark_served",
                  successMsg: `Order #${order.orderNumber} marked Served!`,
                })
              }
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Mark Served
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* LIVE STATUS + SOUND CONTROLS BAR */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              realtimeConnected
                ? "bg-emerald-100 text-emerald-800"
                : "bg-blue-100 text-blue-800"
            }`}
          >
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            {realtimeConnected ? "REALTIME LIVE" : "LIVE SYNC (5s)"}
          </span>
          <span className="text-xs font-semibold text-slate-500">
            Action Queue:{" "}
            <strong className="text-orange-600">{queueOrders.length}</strong> &bull;
            Open Bills:{" "}
            <strong className="text-emerald-700">{unbilledTableCount}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              soundEnabled
                ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
            {soundEnabled ? "Sound Alerts ON" : "Sound Muted"}
          </button>

          <button
            type="button"
            onClick={testSound}
            className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Test Bell
          </button>

          <button
            type="button"
            onClick={() => refreshNow(false)}
            className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {/* STRICT TODAY-ONLY COUNTER COLLECTION */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-900">
            Today&apos;s Counter Collection Only ({todaySplit.todayBillsCount}{" "}
            settled bills)
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
            Today Only
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
              <span>Cash Received</span>
              <Banknote className="h-4 w-4" />
            </div>
            <p className="mt-1 text-xl font-extrabold text-emerald-900">
              {fmt(todaySplit.cash)}
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
              <span>Online / UPI</span>
              <QrCode className="h-4 w-4" />
            </div>
            <p className="mt-1 text-xl font-extrabold text-blue-900">
              {fmt(todaySplit.counter_upi)}
            </p>
          </div>
          <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-purple-800">
              <span>Card</span>
              <CreditCard className="h-4 w-4" />
            </div>
            <p className="mt-1 text-xl font-extrabold text-purple-900">
              {fmt(todaySplit.counter_card)}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
              <span>Today Total</span>
              <Wallet className="h-4 w-4" />
            </div>
            <p className="mt-1 text-xl font-extrabold text-slate-900">
              {fmt(todaySplit.todayTotal)}
            </p>
          </div>
        </div>
      </section>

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

      {/* ACTIVE TABLE OTPS (MODE 1) */}
      {feed.pendingOtps.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <div className="flex items-center gap-2 text-amber-950">
            <KeyRound className="h-5 w-5 text-amber-700" />
            <h3 className="text-sm font-extrabold">
              Active Table OTP Codes ({feed.pendingOtps.length})
            </h3>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {feed.pendingOtps.map((s) => (
              <div
                key={s.id}
                className="flex flex-col justify-between rounded-xl border border-amber-300 bg-white p-3 text-center shadow-2xs"
              >
                <div>
                  <p className="text-xs font-bold text-slate-600">
                    Table {s.tableNumber} &bull; {s.tableZone}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-amber-700">
                    {s.otpCode}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() =>
                    runOrderAction({
                      sessionId: s.id,
                      action: "verify_session_otp",
                      successMsg: `Table ${s.tableNumber} verified & orders sent to Kitchen!`,
                    })
                  }
                  className="mt-2.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  Verify &amp; Approve Directly
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* OPEN WAITER CALLS */}
      {feed.waiterCalls.length > 0 && (
        <section className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
          <div className="flex items-center gap-2 text-orange-950">
            <BellRing className="h-4 w-4 text-orange-600" />
            <h3 className="text-sm font-extrabold">
              Active Table Calls ({feed.waiterCalls.length})
            </h3>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {feed.waiterCalls.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-orange-200 bg-white px-3.5 py-2.5"
              >
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    Table {c.tableNumber} — {c.reason}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {formatElapsed(c.createdAt, nowMs)}{" "}
                    {c.status === "acknowledged" ? "• Waiter On Way" : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {c.reason.toLowerCase().includes("bill") && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("billing")}
                      className="rounded-lg bg-orange-600 px-2.5 py-1 text-[11px] font-bold text-white"
                    >
                      Open Bill
                    </button>
                  )}
                  {c.status === "open" && (
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => runCallAction(c.id, "acknowledge")}
                      className="rounded-lg bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900"
                    >
                      Ack
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => runCallAction(c.id, "resolve")}
                    className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                  >
                    Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* MAIN TABS: QUEUE | TABLE BILLING | KITCHEN | HISTORY */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "queue"
                ? "bg-orange-600 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            Needs Action ({queueOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("billing")}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "billing"
                ? "bg-emerald-600 text-white"
                : "border border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <Receipt className="h-3.5 w-3.5" />
            Table Billing &amp; Receipts ({unbilledTableCount})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("kitchen")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "kitchen"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            In Kitchen / Ready ({inProgressOrders.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("history")}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold transition ${
              activeTab === "history"
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            Served &amp; Cancelled ({completedOrders.length})
          </button>
        </div>

        {activeTab === "queue" &&
          (queueOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              All clear! New QR orders will pop in automatically with a sound
              alert.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {queueOrders.map(renderOrderCard)}
            </div>
          ))}

        {activeTab === "billing" && (
          <TableBillingPanel
            refreshTrigger={feed.fetchedAt}
            onBillSettled={() => refreshNow(true)}
          />
        )}

        {activeTab === "kitchen" &&
          (inProgressOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No orders currently cooking or waiting for pickup.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {inProgressOrders.map(renderOrderCard)}
            </div>
          ))}

        {activeTab === "history" &&
          (completedOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              No served or rejected orders in the last 18 hours.
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {completedOrders.map(renderOrderCard)}
            </div>
          ))}
      </section>
    </main>
  );
}
