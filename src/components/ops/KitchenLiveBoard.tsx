"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Radio,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useLiveOperations } from "@/hooks/useLiveOperations";
import type { LiveOperationsPayload, LiveOrderCard } from "@/types/liveOps";

interface KitchenLiveBoardProps {
  initialData: LiveOperationsPayload;
}

function getMinutesElapsed(iso: string, nowMs: number): number {
  return Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 60000));
}

export function KitchenLiveBoard({ initialData }: KitchenLiveBoardProps) {
  const {
    feed,
    soundEnabled,
    toggleSound,
    testSound,
    syncing,
    realtimeConnected,
    refreshNow,
  } = useLiveOperations(initialData, "kitchen");

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15000);
    return () => clearInterval(id);
  }, []);

  // Oldest orders first for Kitchen FIFO discipline
  const toCookOrders = [...feed.orders]
    .filter((o) => o.status === "approved")
    .sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

  const preparingOrders = [...feed.orders]
    .filter((o) => o.status === "preparing")
    .sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

  const readyOrders = feed.orders.filter((o) => o.status === "ready");

  async function updateKitchenOrder(
    order: LiveOrderCard,
    action: "start_preparing" | "mark_ready"
  ) {
    setBusyId(order.id);
    setNotice(null);
    try {
      const res = await fetch("/api/staff/orders/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.id, action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.error || "Could not update ticket.");
      } else {
        await refreshNow(true);
      }
    } finally {
      setBusyId(null);
    }
  }

  function renderTicket(order: LiveOrderCard) {
    const mins = getMinutesElapsed(order.createdAt, nowMs);
    const isDelayed = mins >= 18;
    const isWarming = mins >= 10 && mins < 18;
    const isPreparing = order.status === "preparing";

    return (
      <div
        key={order.id}
        className={`flex flex-col justify-between rounded-2xl border-2 p-4 shadow-lg transition ${
          isDelayed
            ? "border-red-500 bg-slate-900"
            : isPreparing
              ? "border-orange-500 bg-slate-900"
              : "border-indigo-400 bg-slate-900"
        }`}
      >
        <div>
          {/* Ticket Header */}
          <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-xl bg-white px-3 py-1 text-lg font-black text-slate-950">
                  Table {order.tableNumber}
                </span>
                <span className="font-mono text-base font-extrabold text-slate-300">
                  #{order.orderNumber}
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-400">
                {order.tableZone}
              </p>
            </div>

            <span
              className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1 font-mono text-xs font-extrabold ${
                isDelayed
                  ? "animate-pulse bg-red-600 text-white"
                  : isWarming
                    ? "bg-amber-500 text-slate-950"
                    : "bg-slate-800 text-slate-200"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              {mins === 0 ? "<1m" : `${mins}m`}
            </span>
          </div>

          {/* Ticket Dishes (Large High-Contrast Kitchen Font) */}
          <div className="mt-3 space-y-2.5">
            {order.items.map((it) => (
              <div
                key={it.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-orange-500 text-sm font-black text-white">
                    {it.quantity}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-extrabold leading-snug text-white">
                      {it.itemName}
                      {it.variantName && (
                        <span className="ml-1.5 rounded bg-orange-500/20 px-1.5 py-0.5 text-xs font-bold text-orange-300">
                          {it.variantName}
                        </span>
                      )}
                    </p>
                    {it.addons.length > 0 && (
                      <p className="mt-1 text-xs font-bold text-cyan-300">
                        + {it.addons.map((a) => a.name).join(", ")}
                      </p>
                    )}
                    {it.itemNotes && (
                      <p className="mt-1.5 rounded-lg bg-amber-400 px-2.5 py-1 text-xs font-black text-slate-950">
                        NOTE: {it.itemNotes}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {order.customerNotes && (
              <div className="rounded-xl border border-amber-400 bg-amber-400/20 px-3 py-2 text-xs font-extrabold text-amber-200">
                ORDER NOTE: {order.customerNotes}
              </div>
            )}
          </div>
        </div>

        {/* Big Touch-Friendly KDS Action Buttons */}
        <div className="mt-4 pt-2">
          {!isPreparing ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() => updateKitchenOrder(order, "start_preparing")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-orange-500 py-3 text-sm font-black text-white hover:bg-orange-600 disabled:opacity-50"
              >
                <Flame className="h-4 w-4" />
                Start Cooking
              </button>
              <button
                type="button"
                disabled={busyId === order.id}
                onClick={() => updateKitchenOrder(order, "mark_ready")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-black text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Ready
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={busyId === order.id}
              onClick={() => updateKitchenOrder(order, "mark_ready")}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3.5 text-sm font-black text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" />
              Mark Ready for Waiter
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 text-white">
      {/* Dark KDS Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
              realtimeConnected
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                : "bg-blue-500/20 text-blue-300 ring-1 ring-blue-500/40"
            }`}
          >
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            {realtimeConnected ? "KDS REALTIME LIVE" : "KDS LIVE SYNC (5s)"}
          </span>

          <div className="flex items-center gap-3 text-xs font-bold">
            <span className="text-indigo-300">
              New Tickets: {toCookOrders.length}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-orange-400">
              Cooking: {preparingOrders.length}
            </span>
            <span className="text-slate-600">|</span>
            <span className="text-emerald-400">
              Ready at Pass: {readyOrders.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleSound}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
              soundEnabled
                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                : "bg-slate-800 text-slate-400"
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
            className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            Test Bell
          </button>
          <button
            type="button"
            onClick={() => refreshNow(false)}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-slate-950"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-red-500/50 bg-red-500/20 px-4 py-3 text-sm font-bold text-red-200">
          {notice}
        </div>
      )}

      {/* ACTIVE TICKETS COLUMNS */}
      {toCookOrders.length === 0 && preparingOrders.length === 0 ? (
        <div className="rounded-3xl border border-slate-800 bg-slate-900 p-14 text-center">
          <ChefHat className="mx-auto h-12 w-12 text-slate-600" />
          <h2 className="mt-3 text-lg font-extrabold text-white">
            Kitchen Queue Is Clear
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            As soon as Cashier approves a QR order, it will appear right here with
            a sound chime.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* COLUMN 1: NEW APPROVED ORDERS */}
          <section className="space-y-3">
            <h2 className="flex items-center justify-between text-sm font-extrabold uppercase tracking-wider text-indigo-300">
              <span>New Orders — Start Cooking ({toCookOrders.length})</span>
            </h2>
            {toCookOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-xs text-slate-500">
                No new tickets waiting.
              </div>
            ) : (
              <div className="space-y-4">{toCookOrders.map(renderTicket)}</div>
            )}
          </section>

          {/* COLUMN 2: CURRENTLY PREPARING */}
          <section className="space-y-3">
            <h2 className="flex items-center justify-between text-sm font-extrabold uppercase tracking-wider text-orange-400">
              <span>Cooking Now ({preparingOrders.length})</span>
            </h2>
            {preparingOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-800 bg-slate-900/50 p-8 text-center text-xs text-slate-500">
                No dishes currently marked preparing.
              </div>
            ) : (
              <div className="space-y-4">{preparingOrders.map(renderTicket)}</div>
            )}
          </section>
        </div>
      )}

      {/* READY AT PASS STRIP */}
      {readyOrders.length > 0 && (
        <section className="rounded-2xl border border-emerald-500/40 bg-emerald-950/40 p-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Ready for Waiter Pickup ({readyOrders.length})
          </h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {readyOrders.map((o) => (
              <div
                key={o.id}
                className="rounded-xl border border-emerald-500/40 bg-slate-900 px-3.5 py-2 text-xs font-bold text-emerald-200"
              >
                Table {o.tableNumber} &bull; #{o.orderNumber} (
                {o.items.reduce((s, i) => s + i.quantity, 0)} items)
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
