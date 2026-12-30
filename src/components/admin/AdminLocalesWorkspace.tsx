"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Eye,
  EyeOff,
  Globe2,
  KeyRound,
  QrCode,
  Save,
  ShieldCheck,
} from "lucide-react";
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
  // Owner Payment Gateway & UPI Oversight (Super Admin View)
  paymentGateway: string;
  gatewayMode: string;
  gatewayKeyId: string | null;
  gatewayKeySecret: string | null;
  payFirstEnabled: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
  allowTableOnlinePay: boolean;
  allowTableCashPay: boolean;
}

export function AdminLocalesWorkspace({
  initialRows,
}: {
  initialRows: AdminRestaurantLocaleRow[];
}) {
  const [rows, setRows] = useState<AdminRestaurantLocaleRow[]>(initialRows);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [revealedSecrets, setRevealedSecrets] = useState<Record<string, boolean>>(
    {}
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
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

  function toggleRevealSecret(restaurantId: string) {
    setRevealedSecrets((prev) => ({
      ...prev,
      [restaurantId]: !prev[restaurantId],
    }));
  }

  function copyText(tag: string, value: string) {
    if (!value || typeof navigator === "undefined") return;
    navigator.clipboard?.writeText(value).catch(() => {});
    setCopiedKey(tag);
    setTimeout(() => {
      setCopiedKey((curr) => (curr === tag ? null : curr));
    }, 1800);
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
          text: `${row.name} updated to ${row.countryCode} (${row.currencyCode} ${row.currencySymbol}, ${row.taxLabel}, ${row.timezone})!`,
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
            Global Country, Currency &amp; Owner Payment Gateways
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            Assign each cafe&apos;s country, currency &amp; tax rules and monitor
            the Razorpay / Stripe / UPI keys connected by every cafe owner.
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

      <div className="space-y-5">
        {rows.map((row) => {
          const secretShown = Boolean(revealedSecrets[row.restaurantId]);
          const hasGateway =
            row.paymentGateway && row.paymentGateway !== "none";

          return (
            <div
              key={row.restaurantId}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
            >
              {/* HEADER + COUNTRY QUICK PRESETS */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-slate-900">
                      {row.name}
                    </h2>
                    <span className="font-mono text-xs text-slate-500">
                      /r/{row.slug}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                      {row.status}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {COUNTRY_LOCALE_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset.countryCode}
                      type="button"
                      onClick={() =>
                        applyPreset(row.restaurantId, preset.countryCode)
                      }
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

              {/* COUNTRY, CURRENCY, TAX & TIMEZONE EDITOR */}
              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    Country Preset
                  </label>
                  <select
                    value={row.countryCode}
                    onChange={(e) =>
                      applyPreset(row.restaurantId, e.target.value)
                    }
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
                      updateField(
                        row.restaurantId,
                        "currencySymbol",
                        e.target.value
                      )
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

              <div className="flex justify-end">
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

              {/* OWNER CONNECTED PAYMENT GATEWAY & UPI KEYS (SUPER ADMIN OVERSIGHT) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CreditCard className="h-4 w-4 text-emerald-700" />
                    <h3 className="text-xs font-extrabold text-slate-900">
                      Owner Connected Payment Gateway &amp; UPI Keys
                    </h3>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                        hasGateway
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-200 text-slate-700"
                      }`}
                    >
                      {hasGateway
                        ? `${row.paymentGateway} (${row.gatewayMode} mode)`
                        : "No Gateway Connected Yet"}
                    </span>
                    {row.payFirstEnabled && (
                      <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-[10px] font-extrabold text-violet-900">
                        Pay-First UPI ON
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                    <span>
                      Online Pay:{" "}
                      <strong
                        className={
                          row.allowTableOnlinePay
                            ? "text-emerald-700"
                            : "text-slate-400"
                        }
                      >
                        {row.allowTableOnlinePay ? "ON" : "OFF"}
                      </strong>
                    </span>
                    <span>&bull;</span>
                    <span>
                      Cash Option:{" "}
                      <strong
                        className={
                          row.allowTableCashPay
                            ? "text-emerald-700"
                            : "text-slate-400"
                        }
                      >
                        {row.allowTableCashPay ? "ON" : "OFF"}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  {/* KEY ID */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                      <KeyRound className="h-3.5 w-3.5" />
                      {row.paymentGateway === "stripe"
                        ? "Stripe Publishable Key"
                        : "Gateway Key ID"}
                    </p>
                    {row.gatewayKeyId ? (
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <code className="truncate font-mono text-xs font-bold text-slate-900">
                          {row.gatewayKeyId}
                        </code>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`id-${row.restaurantId}`, row.gatewayKeyId!)
                          }
                          className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-bold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedKey === `id-${row.restaurantId}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-400">Not added by owner</p>
                    )}
                  </div>

                  {/* KEY SECRET (DECRYPTED FOR SUPER ADMIN WITH SHOW/HIDE) */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                      {row.paymentGateway === "stripe"
                        ? "Stripe Secret Key"
                        : "Gateway Key Secret"}
                    </p>
                    {row.gatewayKeySecret ? (
                      <div className="mt-1.5 flex items-center justify-between gap-1.5">
                        <code className="truncate font-mono text-xs font-bold text-slate-900">
                          {secretShown
                            ? row.gatewayKeySecret
                            : `••••••••••••${row.gatewayKeySecret.slice(-4)}`}
                        </code>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => toggleRevealSecret(row.restaurantId)}
                            title={secretShown ? "Hide Secret" : "Show Secret"}
                            className="rounded-lg border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                          >
                            {secretShown ? (
                              <EyeOff className="h-3 w-3" />
                            ) : (
                              <Eye className="h-3 w-3" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                `sec-${row.restaurantId}`,
                                row.gatewayKeySecret!
                              )
                            }
                            title="Copy Secret"
                            className="rounded-lg border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                          >
                            {copiedKey === `sec-${row.restaurantId}` ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-400">Not added by owner</p>
                    )}
                  </div>

                  {/* CAFE UPI ID */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="flex items-center gap-1 text-[11px] font-bold text-slate-500">
                      <QrCode className="h-3.5 w-3.5 text-violet-600" />
                      Cafe UPI ID (Direct / Fallback)
                    </p>
                    {row.upiId ? (
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <code className="block truncate font-mono text-xs font-bold text-slate-900">
                            {row.upiId}
                          </code>
                          {row.upiPayeeName && (
                            <span className="text-[10px] text-slate-500">
                              {row.upiPayeeName}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`upi-${row.restaurantId}`, row.upiId!)
                          }
                          className="shrink-0 rounded-lg border border-slate-200 px-2 py-1 text-slate-700 hover:bg-slate-50"
                        >
                          {copiedKey === `upi-${row.restaurantId}` ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <p className="mt-1.5 text-xs text-slate-400">Not configured</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
