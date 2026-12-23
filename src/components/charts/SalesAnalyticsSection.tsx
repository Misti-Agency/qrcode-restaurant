"use client";

import { useState } from "react";
import { BarChart3, Calendar, IndianRupee, TrendingUp, Wallet } from "lucide-react";
import type { SalesAnalyticsData } from "@/types/analytics";

interface SalesAnalyticsSectionProps {
  title: string;
  subtitle?: string;
  data: SalesAnalyticsData;
  currencySymbol?: string;
}

export function SalesAnalyticsSection({
  title,
  subtitle,
  data,
  currencySymbol = "₹",
}: SalesAnalyticsSectionProps) {
  const [chartMode, setChartMode] = useState<"7d" | "6m">("7d");

  const points =
    chartMode === "7d"
      ? data.last7Days.map((p) => ({
          key: p.dateKey,
          label: p.label,
          total: p.total,
          billsCount: p.billsCount,
        }))
      : data.last6Months.map((p) => ({
          key: p.monthKey,
          label: p.label,
          total: p.total,
          billsCount: p.billsCount,
        }));

  const maxVal = Math.max(...points.map((p) => p.total), 1);

  const growthDiff = data.todaySales - data.yesterdaySales;
  const growthLabel =
    data.yesterdaySales > 0
      ? `${growthDiff >= 0 ? "+" : ""}${Math.round((growthDiff / data.yesterdaySales) * 100)}% vs yesterday`
      : data.todaySales > 0
        ? "New sales today"
        : "No paid bills yet";

  const splitTotal = Math.max(
    data.monthlyPaymentSplit.cash +
      data.monthlyPaymentSplit.counter_upi +
      data.monthlyPaymentSplit.counter_card,
    1
  );

  const fmt = (n: number) =>
    `${currencySymbol}${n.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <section className="space-y-4">
      {/* KPI Cards: Today, Yesterday, Monthly, All-Time */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Today Sales</p>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700">
            {fmt(data.todaySales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {data.todayBillsCount} bills &bull; {growthLabel}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">Yesterday Sales</p>
            <Calendar className="h-4 w-4 text-slate-500" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {fmt(data.yesterdaySales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {data.yesterdayBillsCount} paid bills
          </p>
        </div>

        <div className="rounded-2xl border border-orange-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">This Month Sales</p>
            <BarChart3 className="h-4 w-4 text-orange-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-orange-600">
            {fmt(data.monthlySales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Net: {fmt(data.monthlyNet)} &bull; Tax: {fmt(data.monthlyTax)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-slate-500">All-Time Sales</p>
            <IndianRupee className="h-4 w-4 text-slate-700" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900">
            {fmt(data.allTimeSales)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Monthly bills: {data.monthlyBillsCount}
          </p>
        </div>
      </div>

      {/* Interactive Bar Chart + Payment Method Split */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">{title}</h3>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setChartMode("7d")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  chartMode === "7d"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Last 7 Days
              </button>
              <button
                type="button"
                onClick={() => setChartMode("6m")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  chartMode === "6m"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Last 6 Months
              </button>
            </div>
          </div>

          {/* Responsive Bar Chart */}
          <div className="mt-6 flex h-52 items-end justify-between gap-2 border-b border-slate-200 pb-2 sm:gap-4">
            {points.map((pt) => {
              const heightPct =
                pt.total > 0 ? Math.max(Math.round((pt.total / maxVal) * 100), 8) : 3;
              return (
                <div
                  key={pt.key}
                  className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span className="text-[10px] font-semibold text-slate-700">
                    {pt.total > 0 ? `${currencySymbol}${Math.round(pt.total)}` : "0"}
                  </span>
                  <div className="flex h-40 w-full items-end justify-center">
                    <div
                      title={`${pt.label}: ${fmt(pt.total)} (${pt.billsCount} bills)`}
                      className={`w-full max-w-11 rounded-t-xl transition-all ${
                        pt.total > 0
                          ? "bg-orange-500 group-hover:bg-orange-600"
                          : "bg-slate-200"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-center sm:gap-4">
            {points.map((pt) => (
              <div key={pt.key} className="flex-1 truncate text-[11px] font-medium text-slate-500">
                {pt.label}
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-slate-400">
            Note: Sales figures update automatically from paid bills (IST timezone). True net profit requires expense tracking (planned post-MVP).
          </p>
        </div>

        {/* Monthly Payment Method Breakdown */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Payment Split (This Month)
            </h3>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Cash vs Counter UPI vs Card breakdown.
          </p>

          <div className="mt-5 space-y-4">
            {[
              {
                label: "Cash",
                value: data.monthlyPaymentSplit.cash,
                todayVal: data.todayPaymentSplit.cash,
                barColor: "bg-emerald-500",
              },
              {
                label: "Counter UPI",
                value: data.monthlyPaymentSplit.counter_upi,
                todayVal: data.todayPaymentSplit.counter_upi,
                barColor: "bg-blue-500",
              },
              {
                label: "Counter Card",
                value: data.monthlyPaymentSplit.counter_card,
                todayVal: data.todayPaymentSplit.counter_card,
                barColor: "bg-purple-500",
              },
            ].map((row) => {
              const pct =
                data.monthlySales > 0
                  ? Math.round((row.value / splitTotal) * 100)
                  : 0;
              return (
                <div key={row.label}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">{row.label}</span>
                    <span className="font-bold text-slate-900">
                      {fmt(row.value)} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${row.barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    Today: {fmt(row.todayVal)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
