"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, ShieldCheck } from "lucide-react";

const OWNER_REPORTS = [
  { id: "orders_report", label: "Orders Report" },
  { id: "sales_report", label: "Sales Summary Report" },
  { id: "financial_report", label: "Financial & Settlement Report" },
  { id: "payment_history", label: "Payment History" },
  { id: "tax_invoice_records", label: "Tax & Invoice Records" },
  { id: "menu_history", label: "Menu & Price History" },
  { id: "staff_history", label: "Staff Directory" },
] as const;

export function OwnerExportWorkspace({ restaurantName }: { restaurantName: string }) {
  const [reportType, setReportType] = useState<string>("sales_report");
  const [format, setFormat] = useState<"pdf" | "xlsx" | "csv" | "json">("xlsx");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleExport(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/owner/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reportType,
          format,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create export.");
      } else {
        window.location.href = data.downloadUrl;
      }
    } catch {
      setError("Network error preparing export.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-extrabold text-emerald-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          Tenant-Isolated Export ({restaurantName} Only)
        </span>
        <h1 className="mt-1 text-xl font-black text-slate-900">
          Export Your Restaurant Records (PDF, Excel, CSV, JSON)
        </h1>
        <p className="text-xs text-slate-500">
          Download your orders, GST/tax invoices, payments, menu history, and
          staff list anytime.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      <form
        onSubmit={handleExport}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Select Report
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
            >
              {OWNER_REPORTS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Format
            </label>
            <div className="mt-1 grid grid-cols-4 gap-2">
              {(["pdf", "xlsx", "csv", "json"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFormat(f)}
                  className={`rounded-xl py-2 text-xs font-extrabold uppercase ${
                    format === f
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              From Date (Optional)
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              To Date (Optional)
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-orange-700 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {busy ? "Preparing File..." : `Download ${format.toUpperCase()} Report`}
        </button>
      </form>
    </main>
  );
}
