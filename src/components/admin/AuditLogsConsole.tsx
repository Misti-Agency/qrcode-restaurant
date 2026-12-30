"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Search, ShieldCheck } from "lucide-react";

export function AuditLogsConsole() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [logs, setLogs] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [role, setRole] = useState("all");
  const [restaurantId, setRestaurantId] = useState("all");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ role, restaurantId, q });
      const res = await fetch(`/api/admin/audit-logs?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) return;
      const d = await res.json();
      setLogs(d.logs || []);
      setRestaurants(d.restaurants || []);
    } finally {
      setLoading(false);
    }
  }, [role, restaurantId, q]);

  useEffect(() => {
    load();
  }, [role, restaurantId, load]);

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-emerald-900">
            <ShieldCheck className="h-3 w-3" />
            Tamper-Resistant Append-Only Trail
          </span>
          <h1 className="mt-1 text-2xl font-black text-slate-900">
            Global Platform Audit Logs ({logs.length})
          </h1>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search action, entity, IP, metadata..."
            className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-8 text-xs"
          />
        </div>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="all">All Actor Roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="owner">Owner</option>
          <option value="cashier">Cashier</option>
          <option value="kitchen">Kitchen</option>
          <option value="waiter">Waiter</option>
          <option value="customer">Customer</option>
        </select>
        <select
          value={restaurantId}
          onChange={(e) => setRestaurantId(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
        >
          <option value="all">All Restaurants + Platform</option>
          {restaurants.map((r) => (
            <option key={r.id} value={r.id}>
              {r.restaurant_code} — {r.name}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor Role</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Scope</th>
                <th className="px-4 py-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => {
                const rest = Array.isArray(l.restaurants)
                  ? l.restaurants[0]
                  : l.restaurants;
                return (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {new Date(l.created_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5 font-extrabold uppercase text-slate-700">
                      {l.actor_role}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                      {l.action}
                      <span className="ml-2 font-sans text-[10px] font-normal text-slate-400">
                        ({l.entity_type})
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {rest ? `${rest.restaurant_code} ${rest.name}` : "Platform"}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                      {l.ip_address || "-"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
