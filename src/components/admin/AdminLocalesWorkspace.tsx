"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Globe2, Save } from "lucide-react";
import { COUNTRY_LOCALE_PRESETS } from "@/lib/billing/countryPresets";

export interface AdminRestaurantLocaleRow {
  restaurantId: string;
  name: string;
  slug: string;
  status: string;
  countryCode: string;
  currencyCode: string;
  currencySymbol: string;
  timezone: string;
  taxLabel: string;
  taxIdLabel: string;
  taxPercent: number;
  paymentGateway: string;
}

export function AdminLocalesWorkspace({
  initialRows,
}: {
  initialRows: AdminRestaurantLocaleRow[];
}) {
  const [rows, setRows] = useState<AdminRestaurantLocaleRow[]>(initialRows);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  function applyPreset(restaurantId: string, countryCode: string) {
    const preset = COUNTRY_LOCALE_PRESETS.find(
      (c) => c.countryCode === countryCode
    );
    if (!preset) return;
    setRows((prev) =>
      prev.map((r) =>
        r.restaurantId === restaurantId
          ? {
              ...r,
              countryCode: preset.countryCode,
              currencyCode: preset.currencyCode,
              currencySymbol: preset.currencySymbol,
              timezone: preset.timezone,
              taxLabel: preset.taxLabel,
              taxIdLabel: preset.taxIdLabel,
              taxPercent: preset.defaultTaxPercent,
            }
          : r
      )
    );
  }

  function updateField(
    restaurantId: string,
    field: keyof AdminRestaurantLocaleRow,
    value: string | number
  ) {
    setRows((prev) =>
      prev.map((r) =>
        r.restaurantId === restaurantId ? { ...r, [field]: value } : r
      )
    );
  }

  async function saveRow(row: AdminRestaurantLocaleRow) {
    setSavingId(row.restaurantId);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/restaurants/locale", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: row.restaurantId,
          countryCode: row.countryCode,
          currencyCode: row.currencyCode,
          currencySymbol: row.currencySymbol,
          timezone: row.timezone,
          taxLabel: row.taxLabel,
          taxIdLabel: row.taxIdLabel,
          taxPercent: Number(row.taxPercent) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not update locale." });
      } else {
        setNotice({
          type: "ok",
          text: `${row.name} updated to ${row.countryCode} (${row.currencyCode} ${row.currencySymbol}, ${row.taxLabel}, ${row.timezone})! Menu, Excel, QR Menu & Billing now use this currency automatically.`,
        });
      }
    } catch {
      setNotice({ type: "err", text: "Network error while saving locale." });
    } finally {
      setSavingId(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-600 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Super Admin Dashboard
          </Link>
          <h1 className="mt-1 flex items-center gap-2 text-xl font-extrabold text-slate-900">
            <Globe2 className="h-6 w-6 text-orange-600" />
            Global Country, Currency &amp; Tax Settings (Per Restaurant)
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Set each client&apos;s country &amp; currency once. Their Owner Menu,
            Excel Templates, Customer QR Menu, Thermal Receipts &amp; BYOK Gateway
            (Razorpay/Stripe) automatically adapt — zero manual conversion needed.
          </p>
        </div>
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

      <div className="space-y-4">
        {rows.map((row) => (
          <div
            key={row.restaurantId}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {row.name}{" "}
                  <span className="font-mono text-xs font-normal text-slate-500">
                    /r/{row.slug}
                  </span>
                </h2>
                <p className="text-xs text-slate-500">
                  Active Gateway:{" "}
                  <strong className="uppercase text-slate-800">
                    {row.paymentGateway}
                  </strong>{" "}
                  &bull; Status: <strong>{row.status}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {COUNTRY_LOCALE_PRESETS.slice(0, 6).map((preset) => (
                  <button
                    key={preset.countryCode}
                    type="button"
                    onClick={() => applyPreset(row.restaurantId, preset.countryCode)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                      row.countryCode === preset.countryCode
                        ? "bg-orange-600 text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    {preset.countryCode} ({preset.currencySymbol.trim()})
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Country Preset
                </label>
                <select
                  value={row.countryCode}
                  onChange={(e) => applyPreset(row.restaurantId, e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
                >
                  {COUNTRY_LOCALE_PRESETS.map((p) => (
                    <option key={p.countryCode} value={p.countryCode}>
                      {p.countryName} ({p.currencyCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Currency Code
                </label>
                <input
                  type="text"
                  value={row.currencyCode}
                  onChange={(e) =>
                    updateField(
                      row.restaurantId,
                      "currencyCode",
                      e.target.value.toUpperCase()
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Symbol
                </label>
                <input
                  type="text"
                  value={row.currencySymbol}
                  onChange={(e) =>
                    updateField(row.restaurantId, "currencySymbol", e.target.value)
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Tax Label
                </label>
                <input
                  type="text"
                  value={row.taxLabel}
                  onChange={(e) =>
                    updateField(row.restaurantId, "taxLabel", e.target.value)
                  }
                  placeholder="GST / Sales Tax / VAT"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Default Tax %
                </label>
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={40}
                  value={row.taxPercent}
                  onChange={(e) =>
                    updateField(
                      row.restaurantId,
                      "taxPercent",
                      Number(e.target.value) || 0
                    )
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Timezone
                </label>
                <input
                  type="text"
                  value={row.timezone}
                  onChange={(e) =>
                    updateField(row.restaurantId, "timezone", e.target.value)
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                disabled={savingId === row.restaurantId}
                onClick={() => saveRow(row)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {savingId === row.restaurantId
                  ? "Saving..."
                  : `Save ${row.currencyCode} Settings`}
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
