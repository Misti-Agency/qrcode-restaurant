"use client";

import { useEffect, useState } from "react";
import { BarChart3, Globe2 } from "lucide-react";

export function GlobalAnalyticsWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch("/api/admin/analytics", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.ok) setData(d);
      })
      .catch(() => {});
  }, []);

  if (!data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
        Computing real-time platform analytics...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <BarChart3 className="h-6 w-6 text-blue-600" />
          Global SaaS Analytics &amp; Operational Intelligence
        </h1>
        <p className="text-xs text-slate-500">
          100% live database metrics — zero synthetic statistics. Subscription
          revenue and restaurant food volume stay strictly separated.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <Globe2 className="h-4 w-4 text-blue-600" />
            Restaurants by Country
          </h2>
          <div className="mt-3 space-y-2">
            {Object.entries(
              data.byCountry as Record<string, { restaurants: number; active: number }>
            ).map(([cc, v]) => (
              <div
                key={cc}
                className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5"
              >
                <span className="font-mono font-extrabold text-slate-900">{cc}</span>
                <span>
                  <strong>{v.restaurants}</strong> total ({v.active} active/trial)
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="text-sm font-extrabold text-slate-900">
            Orders Lifecycle Breakdown ({data.totalOrders} total orders)
          </h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {Object.entries(data.ordersByStatus as Record<string, number>).map(
              ([st, cnt]) => (
                <div key={st} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {st.replace(/_/g, " ")}
                  </p>
                  <p className="mt-1 text-lg font-black text-slate-900">{cnt}</p>
                </div>
              )
            )}
          </div>
        </section>

        <section className="rounded-2xl border-2 border-blue-200 bg-white p-5 text-xs">
          <h2 className="text-sm font-extrabold text-blue-950">
            Misti Agency Subscription Revenue (By Currency)
          </h2>
          {Object.keys(data.mistiSubRevenueByCurrency).length === 0 ? (
            <p className="mt-3 text-slate-500">No paid SaaS subscription invoices yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {Object.entries(
                data.mistiSubRevenueByCurrency as Record<string, number>
              ).map(([curr, amt]) => (
                <div
                  key={curr}
                  className="flex justify-between rounded-xl bg-blue-50 px-3.5 py-2.5 font-mono font-extrabold text-blue-950"
                >
                  <span>{curr}</span>
                  <span>
                    {curr} {amt.toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="text-sm font-extrabold text-slate-900">
            Restaurant Direct Food-Order Volume (Metadata Only)
          </h2>
          {Object.keys(data.foodByCurrency).length === 0 ? (
            <p className="mt-3 text-slate-500">No settled food bills yet.</p>
          ) : (
            <div className="mt-3 space-y-2">
              {Object.entries(data.foodByCurrency as Record<string, number>).map(
                ([curr, amt]) => (
                  <div
                    key={curr}
                    className="flex justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 font-mono font-extrabold text-emerald-950"
                  >
                    <span>{curr}</span>
                    <span>
                      {curr} {amt.toFixed(2)}
                    </span>
                  </div>
                )
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
