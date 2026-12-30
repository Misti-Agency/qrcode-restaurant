"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  ShieldCheck,
} from "lucide-react";

const REPORT_TYPES = [
  { id: "complete_profile", label: "Complete Restaurant Profile" },
  { id: "complete_business_history", label: "Complete Business History (Timeline)" },
  { id: "orders_report", label: "Orders Report" },
  { id: "sales_report", label: "Sales Summary Report" },
  { id: "financial_report", label: "Financial & Reconciliation Report" },
  { id: "payment_history", label: "Payment History" },
  { id: "refund_history", label: "Refund History" },
  { id: "menu_history", label: "Menu & Price Change History" },
  { id: "branch_history", label: "Branch History" },
  { id: "staff_history", label: "Staff History" },
  { id: "subscription_history", label: "Subscription & Plan History" },
  { id: "support_history", label: "Support Ticket History" },
  { id: "audit_logs", label: "Audit & Security Logs" },
  { id: "tax_invoice_records", label: "Tax & Invoice Records" },
] as const;

interface RestaurantOption {
  id: string;
  restaurant_code: string | null;
  name: string;
}

interface ExportJobRow {
  id: string;
  restaurant_id: string;
  requester_name: string | null;
  requester_role: string;
  report_type: string;
  export_format: string;
  export_reason: string;
  status: string;
  row_count: number;
  download_count: number;
  expires_at: string;
  created_at: string;
  restaurants?: { name?: string; restaurant_code?: string } | Array<{ name?: string; restaurant_code?: string }>;
}

export function ExportCenterWorkspace({
  restaurants,
  initialRestaurantId,
}: {
  restaurants: RestaurantOption[];
  initialRestaurantId: string;
}) {
  const [restaurantId, setRestaurantId] = useState(
    initialRestaurantId || restaurants[0]?.id || ""
  );
  const [reportType, setReportType] = useState<string>("orders_report");
  const [format, setFormat] = useState<"pdf" | "xlsx" | "csv" | "json">("xlsx");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [exportReason, setExportReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [jobs, setJobs] = useState<ExportJobRow[]>([]);

  const loadJobs = useCallback(async () => {
    const res = await fetch("/api/admin/exports", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setJobs(data.jobs || []);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId,
          reportType,
          format,
          exportReason,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
          status: statusFilter === "all" ? null : statusFilter,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create export." });
      } else {
        setNotice({
          type: "ok",
          text: `Authorized ${format.toUpperCase()} export created (${data.job.row_count} rows). Downloading now...`,
        });
        setExportReason("");
        await loadJobs();
        // Trigger immediate secure download
        window.location.href = data.downloadUrl;
      }
    } catch {
      setNotice({ type: "err", text: "Network error generating export." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
          <ShieldCheck className="h-3 w-3" />
          Audited Enterprise Data Export System
        </span>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Authorized Data Export Center (PDF, Excel, CSV &amp; JSON)
        </h1>
        <p className="text-xs text-slate-500">
          Every export requires a logged reason, generates a 24-hour expiring
          download link, and records access in the tamper-resistant audit log.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice.text}
        </div>
      )}

      {/* EXPORT BUILDER FORM */}
      <form
        onSubmit={handleGenerate}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              1. Select Restaurant *
            </label>
            <select
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.restaurant_code || "ID"} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              2. Report Type *
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {REPORT_TYPES.map((rt) => (
                <option key={rt.id} value={rt.id}>
                  {rt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              3. File Format *
            </label>
            <div className="mt-1 grid grid-cols-4 gap-1.5">
              {(["pdf", "xlsx", "csv", "json"] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setFormat(fmt)}
                  className={`rounded-xl py-2 text-xs font-extrabold uppercase ${
                    format === fmt
                      ? "bg-slate-900 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-700"
                  }`}
                >
                  {fmt}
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

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Order Status Filter
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="all">All Statuses</option>
              <option value="served">Served</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected / Cancelled</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-700">
              Export Reason (Required for Compliance Audit Log) *
            </label>
            <input
              required
              minLength={4}
              value={exportReason}
              onChange={(e) => setExportReason(e.target.value)}
              placeholder="e.g., Monthly GST reconciliation requested by restaurant owner"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700 disabled:opacity-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            {submitting
              ? "Generating Export..."
              : `Generate & Download ${format.toUpperCase()}`}
          </button>
        </div>
      </form>

      {/* EXPORT HISTORY & ACCESS LOG */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <History className="h-4 w-4 text-blue-600" />
          Export History &amp; Secure Download Access Logs ({jobs.length})
        </h2>

        {jobs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No exports generated yet.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {jobs.map((job) => {
              const rest = Array.isArray(job.restaurants)
                ? job.restaurants[0]
                : job.restaurants;
              const isExpired = new Date(job.expires_at).getTime() < Date.now();
              return (
                <div
                  key={job.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
                        {rest?.restaurant_code || "REST"}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {rest?.name || "Restaurant"} —{" "}
                        {job.report_type.replace(/_/g, " ")}
                      </span>
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
                        {job.export_format}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {job.row_count} rows &bull; {job.download_count} download
                        {job.download_count === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      By <strong>{job.requester_name || job.requester_role}</strong> &bull;
                      Reason: &ldquo;{job.export_reason}&rdquo; &bull;{" "}
                      {new Date(job.created_at).toLocaleString()}
                    </p>
                  </div>

                  {isExpired ? (
                    <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-500">
                      Link Expired
                    </span>
                  ) : (
                    <a
                      href={`/api/admin/exports/${job.id}/download`}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </a>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
