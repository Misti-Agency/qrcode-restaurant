"use client";

import { useEffect, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Clock,
  KeyRound,
  Radio,
  RefreshCw,
  ShieldCheck,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLiveOperations } from "@/hooks/useLiveOperations";
import type { LiveOperationsPayload } from "@/types/liveOps";

interface WaiterLiveBoardProps {
  initialData: LiveOperationsPayload;
}

function formatAgo(iso: string, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "Just now";
  return `${mins}m ago`;
}

export function WaiterLiveBoard({ initialData }: WaiterLiveBoardProps) {
  const {
    feed,
    soundEnabled,
    toggleSound,
    testSound,
    syncing,
    realtimeConnected,
    refreshNow,
  } = useLiveOperations(initialData, "waiter");

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  const readyToServe = feed.orders.filter((o) => o.status === "ready");
  const needsCheckOrders = feed.orders.filter((o) => o.status === "needs_check");
  const cookingOrders = feed.orders.filter((o) =>
    ["approved", "preparing"].includes(o.status)
  );

  async function runOrderAction(params: {
    orderId?: string;
    sessionId?: string;
    action: "mark_served" | "verify_and_approve" | "verify_session_otp";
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
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Action failed." });
      } else {
        setNotice({ type: "ok", text: params.successMsg });
        await refreshNow(true);
      }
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

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 py-6">
      {/* Live Status & Sound Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white p-3.5">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
            realtimeConnected
              ? "bg-emerald-100 text-emerald-800"
              : "bg-blue-100 text-blue-800"
          }`}
        >
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          {realtimeConnected ? "FLOOR REALTIME LIVE" : "LIVE SYNC (5s)"}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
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
            {soundEnabled ? "Bell ON" : "Muted"}
          </button>
          <button
            type="button"
            onClick={testSound}
            className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            Test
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

      {/* PRIORITY 1: READY TO SERVE */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <UtensilsCrossed className="h-5 w-5 text-emerald-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Ready to Serve ({readyToServe.length})
          </h2>
        </div>

        {readyToServe.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
            No orders ready at the kitchen pass right now.
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {readyToServe.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-col justify-between rounded-2xl border-2 border-emerald-400 bg-emerald-50/40 p-4 shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-lg bg-emerald-600 px-3 py-1 text-base font-black text-white">
                      Table {ord.tableNumber}
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-600">
                      #{ord.orderNumber} &bull; {formatAgo(ord.createdAt, nowMs)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-slate-500">
                    {ord.tableZone}
                  </p>
                  <ul className="mt-2.5 space-y-1 text-sm font-bold text-slate-900">
                    {ord.items.map((it) => (
                      <li key={it.id}>
                        {it.quantity}× {it.itemName}
                        {it.variantName ? ` (${it.variantName})` : ""}
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={busyId === ord.id}
                  onClick={() =>
                    runOrderAction({
                      orderId: ord.id,
                      action: "mark_served",
                      successMsg: `Order #${ord.orderNumber} served to Table ${ord.tableNumber}!`,
                    })
                  }
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Mark Served
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PRIORITY 2: OPEN TABLE CALLS */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex items-center gap-2">
          <BellRing className="h-5 w-5 text-orange-600" />
          <h2 className="text-base font-extrabold text-slate-900">
            Open Table Calls ({feed.waiterCalls.length})
          </h2>
        </div>

        {feed.waiterCalls.length === 0 ? (
          <p className="text-xs text-slate-500">
            No active waiter calls right now.
          </p>
        ) : (
          <div className="space-y-2.5">
            {feed.waiterCalls.map((c) => (
              <div
                key={c.id}
                className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                  c.status === "acknowledged"
                    ? "border-blue-200 bg-blue-50/50"
                    : "border-orange-200 bg-orange-50/60"
                }`}
              >
                <div>
                  <p className="text-sm font-extrabold text-slate-900">
                    Table {c.tableNumber} — {c.reason}
                  </p>
                  <p className="text-xs text-slate-500">
                    {c.tableZone} &bull; {formatAgo(c.createdAt, nowMs)}
                    {c.status === "acknowledged" ? " • On My Way" : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {c.status === "open" && (
                    <button
                      type="button"
                      disabled={busyId === c.id}
                      onClick={() => runCallAction(c.id, "acknowledge")}
                      className="rounded-xl border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50"
                    >
                      On My Way
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busyId === c.id}
                    onClick={() => runCallAction(c.id, "resolve")}
                    className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                  >
                    Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* PRIORITY 3: ACTIVE TABLE OTPS */}
      {feed.pendingOtps.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
          <div className="flex items-center gap-2 text-amber-950">
            <KeyRound className="h-5 w-5 text-amber-700" />
            <h2 className="text-base font-extrabold">
              Active Table OTPs ({feed.pendingOtps.length})
            </h2>
          </div>
          <p className="mt-1 text-xs text-amber-800">
            Read this 4-digit code to the guest seated at the table, or tap Verify
            if you are standing at their table.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {feed.pendingOtps.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-amber-300 bg-white p-3 text-center"
              >
                <p className="text-xs font-bold text-slate-600">
                  Table {s.tableNumber}
                </p>
                <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-amber-700">
                  {s.otpCode}
                </p>
                <button
                  type="button"
                  disabled={busyId === s.id}
                  onClick={() =>
                    runOrderAction({
                      sessionId: s.id,
                      action: "verify_session_otp",
                      successMsg: `Table ${s.tableNumber} verified!`,
                    })
                  }
                  className="mt-2 w-full rounded-lg bg-slate-900 py-1.5 text-[11px] font-bold text-white"
                >
                  Verify Seated Guest
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PRIORITY 4: NEEDS TABLE CHECK (MODE 2 GPS FALLBACK) */}
      {needsCheckOrders.length > 0 && (
        <section className="space-y-3 rounded-2xl border-2 border-amber-300 bg-white p-5">
          <div className="flex items-center gap-2 text-amber-900">
            <ShieldCheck className="h-5 w-5 text-amber-600" />
            <h2 className="text-base font-extrabold">
              Tables Needing Physical Check ({needsCheckOrders.length})
            </h2>
          </div>
          <div className="space-y-2.5">
            {needsCheckOrders.map((ord) => (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/50 p-3.5"
              >
                <div>
                  <p className="text-sm font-extrabold text-slate-900">
                    Table {ord.tableNumber} &bull; Order #{ord.orderNumber}
                  </p>
                  <p className="text-xs text-slate-600">
                    {ord.items
                      .map((i) => `${i.quantity}× ${i.itemName}`)
                      .join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busyId === ord.id}
                  onClick={() =>
                    runOrderAction({
                      orderId: ord.id,
                      action: "verify_and_approve",
                      successMsg: `Table ${ord.tableNumber} confirmed & Order #${ord.orderNumber} sent to Kitchen!`,
                    })
                  }
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                >
                  Confirm Guest Seated → Kitchen
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* IN KITCHEN STATUS OVERVIEW */}
      {cookingOrders.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-slate-500">
            <Clock className="h-3.5 w-3.5" />
            Currently Cooking in Kitchen ({cookingOrders.length})
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {cookingOrders.map((o) => (
              <span
                key={o.id}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
              >
                Table {o.tableNumber} (#{o.orderNumber}) —{" "}
                <span className="uppercase text-orange-600">{o.status}</span>
              </span>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
