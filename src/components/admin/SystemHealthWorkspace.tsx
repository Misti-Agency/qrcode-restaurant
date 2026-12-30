"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  Wrench,
} from "lucide-react";

export function SystemHealthWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [maintEnabled, setMaintEnabled] = useState(false);
  const [maintMsg, setMaintMsg] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/system-health", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setData(d);
    setMaintEnabled(Boolean(d.maintenanceMode?.enabled));
    setMaintMsg(d.maintenanceMode?.message || "");
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveMaint() {
    const res = await fetch("/api/admin/system-health", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: maintEnabled, message: maintMsg }),
    });
    if (res.ok) {
      setNotice(
        maintEnabled
          ? "Maintenance Mode flag ENABLED & logged!"
          : "Maintenance Mode DISABLED — Platform operational!"
      );
      await load();
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <Server className="h-6 w-6 text-blue-600" />
            System Health &amp; Developer Center
          </h1>
          <p className="text-xs text-slate-500">
            Real-time server telemetry, database latency, storage buckets,
            gateway integrations, webhooks &amp; maintenance mode.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Ping Live Telemetry
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          {notice}
        </div>
      )}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              { k: "DB Latency", v: `${data.runtime.dbLatencyMs} ms`, icon: Database },
              { k: "API Response", v: `${data.runtime.apiLatencyMs} ms`, icon: Activity },
              { k: "Node Runtime", v: data.runtime.nodeVersion, icon: Server },
              { k: "Process Uptime", v: `${Math.floor(data.runtime.uptimeSeconds / 60)}m`, icon: Activity },
              { k: "Memory RSS", v: `${data.runtime.memoryRssMb} MB`, icon: Server },
            ].map((c) => {
              const Icon = c.icon;
              return (
                <div
                  key={c.k}
                  className="rounded-2xl border border-slate-200 bg-white p-4 text-xs"
                >
                  <p className="flex items-center justify-between font-bold text-slate-500">
                    {c.k}
                    <Icon className="h-3.5 w-3.5 text-blue-600" />
                  </p>
                  <p className="mt-1 font-mono text-lg font-black text-slate-900">
                    {c.v}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* MAINTENANCE MODE */}
            <section className="space-y-3 rounded-2xl border-2 border-amber-200 bg-white p-5 text-xs">
              <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Wrench className="h-4 w-4 text-amber-600" />
                Platform Maintenance Mode
              </h2>
              <label className="flex items-center gap-2 font-bold text-slate-800">
                <input
                  type="checkbox"
                  checked={maintEnabled}
                  onChange={(e) => setMaintEnabled(e.target.checked)}
                  className="h-4 w-4 accent-amber-600"
                />
                Enable Global Maintenance Flag
              </label>
              <input
                value={maintMsg}
                onChange={(e) => setMaintMsg(e.target.value)}
                placeholder="Maintenance banner message..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <button
                type="button"
                onClick={saveMaint}
                className="rounded-xl bg-slate-900 px-4 py-2 font-extrabold text-white"
              >
                Update Maintenance Setting
              </button>
            </section>

            {/* STORAGE & INTEGRATIONS */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900">
                Storage Buckets &amp; Gateway Integration Status
              </h2>
              <div className="flex flex-wrap gap-2">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.storageBuckets.map((b: any) => (
                  <span
                    key={b.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono font-bold"
                  >
                    {b.name} ({b.public ? "public" : "private"})
                  </span>
                ))}
              </div>
              <div className="divide-y divide-slate-100 pt-1">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.integrations.map((g: any) => (
                  <div key={g.provider} className="flex justify-between py-2">
                    <span className="font-bold uppercase">{g.display_name}</span>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase">
                      {g.connection_status.replace(/_/g, " ")} ({g.mode})
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900">
                Webhook Monitoring ({data.webhookLogs.length})
              </h3>
              {data.webhookLogs.length === 0 ? (
                <p className="mt-3 text-slate-500">
                  No incoming webhook deliveries recorded yet.
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {data.webhookLogs.map((w: any) => (
                    <div key={w.id} className="flex justify-between py-2">
                      <span className="font-mono font-bold">
                        {w.provider} — {w.event_type} ({w.http_status})
                      </span>
                      <span className="uppercase">{w.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                System Error Logs ({data.errorLogs.length})
              </h3>
              {data.errorLogs.length === 0 ? (
                <p className="mt-3 text-emerald-700 font-semibold">
                  Zero recorded runtime errors!
                </p>
              ) : (
                <div className="mt-2 divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {data.errorLogs.map((e: any) => (
                    <div key={e.id} className="py-2">
                      <p className="font-mono font-bold text-red-700">{e.route}</p>
                      <p className="text-slate-600">{e.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
