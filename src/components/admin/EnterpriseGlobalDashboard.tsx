"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  Database,
  Globe2,
  PlusCircle,
  QrCode,
  RefreshCw,
  Server,
  ShieldCheck,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";

const DATE_RANGES = [
  { id: "today", label: "Today" },
  { id: "yesterday", label: "Yesterday" },
  { id: "last_7_days", label: "Last 7 Days" },
  { id: "last_30_days", label: "Last 30 Days" },
  { id: "this_month", label: "This Month" },
  { id: "last_month", label: "Last Month" },
  { id: "this_year", label: "This Year" },
  { id: "custom", label: "Custom" },
] as const;

interface DashboardResponse {
  range: string;
  kpis: {
    restaurants: {
      total: number;
      active: number;
      inactive: number;
      suspended: number;
      closed: number;
      trial: number;
      pending_approval: number;
    };
    totalCountries: number;
    totalBranches: number;
    totalTables: number;
    totalQrCodes: number;
    totalOrders: number;
    todayOrders: number;
    monthlyOrders: number;
    rangeOrders: number;
    newRegistrations: number;
  };
  mistiSubscriptionMetrics: {
    rangeRevenue: number;
    mrr: number;
    arr: number;
    pendingPayments: number;
    failedPayments: number;
    expiringSubscriptions: number;
  };
  restaurantFoodVolumeByCurrency: Record<
    string,
    { amount: number; bills: number }
  >;
  health: {
    platformStatus: string;
    databaseStatus: string;
    databaseLatencyMs: number;
    apiLatencyMs: number;
    checkedAt: string;
  };
  recentAdminActivities: Array<{
    id: string;
    action: string;
    actor_role: string;
    entity_type: string;
    created_at: string;
  }>;
  recentRestaurantActivities: Array<{
    id: string;
    action: string;
    actor_role: string;
    entity_type: string;
    created_at: string;
  }>;
}

export function EnterpriseGlobalDashboard() {
  const [range, setRange] = useState<string>("this_month");
  const [customFrom, setCustomFrom] = useState<string>("");
  const [customTo, setCustomTo] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadMetrics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range });
      if (range === "custom" && customFrom) qs.set("from", customFrom);
      if (range === "custom" && customTo) qs.set("to", customTo);

      const res = await fetch(`/api/admin/dashboard?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Could not load dashboard metrics.");
      } else {
        setData(json);
      }
    } catch {
      setError("Network error loading dashboard metrics.");
    } finally {
      setLoading(false);
    }
  }, [range, customFrom, customTo]);

  useEffect(() => {
    if (range === "custom" && (!customFrom || !customTo)) return;
    loadMetrics();
  }, [range, customFrom, customTo, loadMetrics]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* HEADER + DATE RANGE FILTER BAR */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">
            Global Super Admin Dashboard
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Live database metrics across all restaurants, branches, QR orders, and
            Misti Agency subscriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DATE_RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                range === r.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {r.label}
            </button>
          ))}
          <button
            type="button"
            onClick={loadMetrics}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {range === "custom" && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-3 text-xs">
          <Calendar className="h-4 w-4 text-blue-700" />
          <label className="font-bold text-slate-700">
            From:
            <input
              type="date"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="ml-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1"
            />
          </label>
          <label className="font-bold text-slate-700">
            To:
            <input
              type="date"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="ml-2 rounded-lg border border-slate-300 bg-white px-2.5 py-1"
            />
          </label>
          <button
            type="button"
            onClick={loadMetrics}
            className="rounded-lg bg-blue-600 px-3 py-1.5 font-extrabold text-white"
          >
            Apply Range
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {data && (
        <>
          {/* LIVE PLATFORM, API & DATABASE HEALTH BAR */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                <div>
                  <p className="text-[11px] font-bold uppercase text-emerald-800">
                    Platform Health
                  </p>
                  <p className="text-sm font-black uppercase text-emerald-950">
                    {data.health.platformStatus}
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-200/70 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-900">
                LIVE
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Database className="h-5 w-5 text-blue-600" />
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    Database Health
                  </p>
                  <p className="text-sm font-black uppercase text-slate-900">
                    {data.health.databaseStatus}
                  </p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600">
                {data.health.databaseLatencyMs} ms
              </span>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3">
              <div className="flex items-center gap-2.5">
                <Server className="h-5 w-5 text-cyan-600" />
                <div>
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    API Response Time
                  </p>
                  <p className="text-sm font-black text-slate-900">Healthy</p>
                </div>
              </div>
              <span className="font-mono text-xs font-bold text-slate-600">
                {data.health.apiLatencyMs} ms
              </span>
            </div>
          </div>

          {/* SECTION 1: RESTAURANT REGISTRY STATUSES */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-slate-700">
                <Building2 className="h-4 w-4 text-blue-600" />
                Restaurant Portfolio Status
              </h2>
              <Link
                href="/admin/restaurants"
                className="text-xs font-extrabold text-blue-600 hover:underline"
              >
                Manage All Restaurants &rarr;
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
              {[
                { label: "Registered", val: data.kpis.restaurants.total, cls: "text-slate-900" },
                { label: "Active", val: data.kpis.restaurants.active, cls: "text-emerald-700" },
                { label: "Trial", val: data.kpis.restaurants.trial, cls: "text-cyan-700" },
                { label: "Pending", val: data.kpis.restaurants.pending_approval, cls: "text-amber-700" },
                { label: "Inactive", val: data.kpis.restaurants.inactive, cls: "text-slate-500" },
                { label: "Suspended", val: data.kpis.restaurants.suspended, cls: "text-red-600" },
                { label: "Closed", val: data.kpis.restaurants.closed, cls: "text-slate-400" },
                { label: "New (Range)", val: data.kpis.newRegistrations, cls: "text-blue-700" },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                >
                  <p className="text-[11px] font-bold text-slate-500">{card.label}</p>
                  <p className={`mt-1 text-2xl font-black ${card.cls}`}>{card.val}</p>
                </div>
              ))}
            </div>
          </section>

          {/* SECTION 2: GLOBAL INFRASTRUCTURE & ORDERS */}
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {[
              { label: "Countries", val: data.kpis.totalCountries, icon: Globe2 },
              { label: "Branches", val: data.kpis.totalBranches, icon: Building2 },
              { label: "Tables", val: data.kpis.totalTables, icon: QrCode },
              { label: "Active QR Codes", val: data.kpis.totalQrCodes, icon: QrCode },
              { label: "Total Orders", val: data.kpis.totalOrders, icon: ShoppingBag },
              { label: "Today's Orders", val: data.kpis.todayOrders, icon: ShoppingBag },
              { label: "Monthly Orders", val: data.kpis.monthlyOrders, icon: ShoppingBag },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-2xl border border-slate-200 bg-white p-3.5"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>{item.label}</span>
                    <Icon className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                  <p className="mt-1.5 text-xl font-black text-slate-900">
                    {item.val}
                  </p>
                </div>
              );
            })}
          </section>

          {/* SECTION 3: STRICT FINANCIAL SEPARATION (MISTI SUBSCRIPTIONS VS RESTAURANT FOOD SALES) */}
          <div className="grid gap-5 lg:grid-cols-3">
            {/* MISTI AGENCY SUBSCRIPTION REVENUE */}
            <section className="space-y-3 rounded-2xl border-2 border-blue-200 bg-white p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
                    <TrendingUp className="h-3 w-3" />
                    Misti Agency Revenue Only
                  </span>
                  <h2 className="mt-1 text-base font-extrabold text-slate-900">
                    SaaS Subscription Revenue &amp; Billing Health
                  </h2>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  100% separate from restaurant food orders
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                  <p className="text-[11px] font-bold text-blue-800">
                    Subscription Revenue (Range)
                  </p>
                  <p className="mt-1 text-xl font-black text-blue-950">
                    {data.mistiSubscriptionMetrics.rangeRevenue.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-cyan-100 bg-cyan-50/50 p-3">
                  <p className="text-[11px] font-bold text-cyan-800">
                    Monthly Recurring (MRR)
                  </p>
                  <p className="mt-1 text-xl font-black text-cyan-950">
                    {data.mistiSubscriptionMetrics.mrr.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-bold text-slate-600">
                    Annual Recurring (ARR)
                  </p>
                  <p className="mt-1 text-xl font-black text-slate-900">
                    {data.mistiSubscriptionMetrics.arr.toFixed(2)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                  <p className="text-[11px] font-bold text-amber-800">
                    Pending Sub Payments
                  </p>
                  <p className="mt-1 text-lg font-black text-amber-950">
                    {data.mistiSubscriptionMetrics.pendingPayments}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/50 p-3">
                  <p className="text-[11px] font-bold text-red-700">
                    Failed Sub Payments
                  </p>
                  <p className="mt-1 text-lg font-black text-red-900">
                    {data.mistiSubscriptionMetrics.failedPayments}
                  </p>
                </div>
                <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-3">
                  <p className="text-[11px] font-bold text-orange-800">
                    Expiring (Next 14d)
                  </p>
                  <p className="mt-1 text-lg font-black text-orange-950">
                    {data.mistiSubscriptionMetrics.expiringSubscriptions}
                  </p>
                </div>
              </div>
            </section>

            {/* RESTAURANT FOOD-ORDER GMV METADATA (DIRECT TO RESTAURANTS) */}
            <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-900">
                  <ShieldCheck className="h-3 w-3" />
                  Direct to Restaurant Banks
                </span>
                <h2 className="mt-1 text-base font-extrabold text-slate-900">
                  Restaurant Food Sales (Metadata)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Not Misti Agency revenue. Preserved in each restaurant&apos;s
                  original transaction currency.
                </p>
              </div>

              {Object.keys(data.restaurantFoodVolumeByCurrency).length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No settled restaurant bills in this date range.
                </p>
              ) : (
                <div className="space-y-2">
                  {Object.entries(data.restaurantFoodVolumeByCurrency).map(
                    ([curr, info]) => (
                      <div
                        key={curr}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                      >
                        <div>
                          <p className="font-mono text-xs font-extrabold text-slate-900">
                            {curr}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {info.bills} paid bill{info.bills === 1 ? "" : "s"}
                          </p>
                        </div>
                        <p className="font-mono text-base font-black text-emerald-800">
                          {curr} {info.amount.toFixed(2)}
                        </p>
                      </div>
                    )
                  )}
                </div>
              )}

              <Link
                href="/admin/locales"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                <Globe2 className="h-3.5 w-3.5" />
                Inspect Currencies &amp; Owner Gateways
              </Link>
            </section>
          </div>

          {/* SECTION 4: RECENT ADMIN & RESTAURANT ACTIVITIES */}
          <div id="activities" className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Activity className="h-4 w-4 text-blue-600" />
                Recent Super Admin Activities
              </h3>
              {data.recentAdminActivities.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">No admin activity logged yet.</p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {data.recentAdminActivities.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div>
                        <p className="font-mono font-bold text-slate-900">
                          {log.action}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {log.entity_type}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
                Recent Restaurant &amp; Staff Activities
              </h3>
              {data.recentRestaurantActivities.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">
                  No restaurant activity logged yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 text-xs">
                  {data.recentRestaurantActivities.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <div>
                        <p className="font-mono font-bold text-slate-900">
                          {log.action}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Role: <strong>{log.actor_role}</strong> &bull;{" "}
                          {log.entity_type}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-400">
                        {new Date(log.created_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {/* QUICK ACTIONS FOOTER */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
        <div className="text-xs text-slate-600">
          Ready to onboard a new restaurant in India, USA, UAE, UK, Europe or
          worldwide?
        </div>
        <Link
          href="/admin/restaurants/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
        >
          <PlusCircle className="h-4 w-4" />
          Launch 8-Step Restaurant Registration Wizard
        </Link>
      </div>
    </div>
  );
}
