"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileText,
  Plus,
  Receipt,
  Save,
  ShieldCheck,
} from "lucide-react";

interface RestaurantTaxRow {
  restaurantId: string;
  restaurantCode: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  gstEnabled: boolean;
  taxLabel: string;
  taxIdLabel: string;
  taxPercent: number;
  stateTaxLabel: string;
  stateTaxPercent: number;
  taxPricingMode: "exclusive" | "inclusive";
  gstin: string;
  invoicePrefix: string;
}

export function TaxInvoicesWorkspace() {
  const [tab, setTab] = useState<"overview" | "restaurant_rules" | "tax_history">(
    "overview"
  );
  const [restaurants, setRestaurants] = useState<RestaurantTaxRow[]>([]);
  const [restTaxSummary, setRestTaxSummary] = useState<
    Record<string, { taxable: number; taxCollected: number; gross: number; invoices: number }>
  >({});
  const [mistiTaxSummary, setMistiTaxSummary] = useState<
    Record<string, { taxable: number; taxCollected: number; gross: number; invoices: number }>
  >({});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [taxRecords, setTaxRecords] = useState<any[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Record tax filing form
  const [recDomain, setRecDomain] = useState<"restaurant_order_tax" | "misti_subscription_tax">("misti_subscription_tax");
  const [recRestId, setRecRestId] = useState("");
  const [recCountry, setRecCountry] = useState("IN");
  const [recLabel, setRecLabel] = useState("GST");
  const [recCurrency, setRecCurrency] = useState("INR");
  const [recTaxable, setRecTaxable] = useState("0");
  const [recTaxAmt, setRecTaxAmt] = useState("0");
  const [recStart, setRecStart] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1)
      .toISOString()
      .slice(0, 10)
  );
  const [recEnd, setRecEnd] = useState(new Date().toISOString().slice(0, 10));

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/tax-invoices", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setRestaurants(d.restaurants || []);
    setRestTaxSummary(d.restaurantTaxByCurrency || {});
    setMistiTaxSummary(d.mistiTaxByCurrency || {});
    setTaxRecords(d.taxRecords || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function patchRow(id: string, patch: Partial<RestaurantTaxRow>) {
    setRestaurants((prev) =>
      prev.map((r) => (r.restaurantId === id ? { ...r, ...patch } : r))
    );
  }

  async function saveRestaurantTax(row: RestaurantTaxRow) {
    setSavingId(row.restaurantId);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/tax-invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_restaurant_tax",
          ...row,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not update tax rules." });
      } else {
        setNotice({
          type: "ok",
          text: `${row.name} tax rules saved (${row.taxLabel} ${row.taxPercent}%, ${row.taxPricingMode}, prefix ${row.invoicePrefix})!`,
        });
      }
    } finally {
      setSavingId(null);
    }
  }

  async function addTaxRecord(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/tax-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_tax_record",
        taxDomain: recDomain,
        restaurantId: recDomain === "restaurant_order_tax" ? recRestId || null : null,
        countryCode: recCountry,
        taxLabel: recLabel,
        currencyCode: recCurrency,
        taxableAmount: Number(recTaxable) || 0,
        taxAmount: Number(recTaxAmt) || 0,
        periodStart: recStart,
        periodEnd: recEnd,
        filingStatus: "recorded",
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not log tax record." });
    } else {
      setNotice({ type: "ok", text: "Immutable tax record saved!" });
      await loadData();
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
          <ShieldCheck className="h-3 w-3" />
          Global Country-Dependent Tax Compliance
        </span>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Tax &amp; Invoice Management (GST / VAT / Sales Tax)
        </h1>
        <p className="text-xs text-slate-500">
          Restaurant food-order taxes and Misti Agency SaaS subscription taxes
          are tracked in completely separate tax ledgers.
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

      <div className="flex flex-wrap gap-2">
        {[
          { id: "overview", label: "Separate Tax Reports", icon: Receipt },
          { id: "restaurant_rules", label: `Per-Restaurant Tax Rules (${restaurants.length})`, icon: FileText },
          { id: "tax_history", label: `Tax Filing History (${taxRecords.length})`, icon: ShieldCheck },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* MISTI AGENCY SUBSCRIPTION TAX LEDGER */}
          <section className="space-y-3 rounded-2xl border-2 border-blue-200 bg-white p-5">
            <div>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
                Ledger A — Misti Agency Tax Liability
              </span>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">
                Misti Agency Subscription Tax Report
              </h2>
            </div>
            {Object.keys(mistiTaxSummary).length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                No paid Misti Agency subscription tax invoices recorded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {Object.entries(mistiTaxSummary).map(([curr, info]) => (
                  <div
                    key={curr}
                    className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 text-xs"
                  >
                    <div className="flex justify-between font-mono font-extrabold text-slate-900">
                      <span>{curr} ({info.invoices} invoices)</span>
                      <span className="text-blue-700">
                        Tax: {curr} {info.taxCollected.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Taxable: {curr} {info.taxable.toFixed(2)} &bull; Gross Collected:{" "}
                      {curr} {info.gross.toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* RESTAURANT FOOD-ORDER TAX LEDGER */}
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
            <div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-900">
                Ledger B — Restaurant Liability (Metadata Only)
              </span>
              <h2 className="mt-1 text-base font-extrabold text-slate-900">
                Restaurant Food-Order Tax Report
              </h2>
            </div>
            {Object.keys(restTaxSummary).length === 0 ? (
              <p className="rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                No settled restaurant order tax bills yet.
              </p>
            ) : (
              <div className="space-y-2">
                {Object.entries(restTaxSummary).map(([curr, info]) => (
                  <div
                    key={curr}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs"
                  >
                    <div className="flex justify-between font-mono font-extrabold text-slate-900">
                      <span>{curr} ({info.invoices} bills)</span>
                      <span className="text-emerald-700">
                        Tax: {curr} {info.taxCollected.toFixed(2)}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-600">
                      Taxable: {curr} {info.taxable.toFixed(2)} &bull; Gross Food Bills:{" "}
                      {curr} {info.gross.toFixed(2)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === "restaurant_rules" && (
        <div className="space-y-4">
          {restaurants.map((r) => (
            <div
              key={r.restaurantId}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div>
                  <span className="mr-2 rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
                    {r.restaurantCode}
                  </span>
                  <strong className="text-sm text-slate-900">{r.name}</strong>
                  <span className="ml-2 text-xs text-slate-500">
                    {r.countryCode} &bull; {r.currencyCode}
                  </span>
                </div>
                <label className="flex items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={r.gstEnabled}
                    onChange={(e) =>
                      patchRow(r.restaurantId, { gstEnabled: e.target.checked })
                    }
                    className="h-4 w-4 accent-blue-600"
                  />
                  Tax Enabled
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    Tax Label
                  </label>
                  <input
                    value={r.taxLabel}
                    onChange={(e) =>
                      patchRow(r.restaurantId, { taxLabel: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    Tax %
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={r.taxPercent}
                    onChange={(e) =>
                      patchRow(r.restaurantId, {
                        taxPercent: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    State/Prov Tax %
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={r.stateTaxPercent}
                    onChange={(e) =>
                      patchRow(r.restaurantId, {
                        stateTaxPercent: Number(e.target.value) || 0,
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    Pricing Mode
                  </label>
                  <select
                    value={r.taxPricingMode}
                    onChange={(e) =>
                      patchRow(r.restaurantId, {
                        taxPricingMode: e.target.value as "exclusive" | "inclusive",
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
                  >
                    <option value="exclusive">Tax Exclusive (+Tax)</option>
                    <option value="inclusive">Tax Inclusive</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    {r.taxIdLabel || "Tax Reg No."}
                  </label>
                  <input
                    value={r.gstin}
                    onChange={(e) =>
                      patchRow(r.restaurantId, { gstin: e.target.value.toUpperCase() })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600">
                    Invoice Prefix
                  </label>
                  <input
                    value={r.invoicePrefix}
                    onChange={(e) =>
                      patchRow(r.restaurantId, {
                        invoicePrefix: e.target.value.toUpperCase(),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingId === r.restaurantId}
                  onClick={() => saveRestaurantTax(r)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Save className="h-3.5 w-3.5" />
                  {savingId === r.restaurantId ? "Saving..." : "Save Tax Rules"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "tax_history" && (
        <div className="space-y-4">
          <form
            onSubmit={addTaxRecord}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <select
              value={recDomain}
              onChange={(e) =>
                setRecDomain(e.target.value as typeof recDomain)
              }
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="misti_subscription_tax">Misti Subscription Tax</option>
              <option value="restaurant_order_tax">Restaurant Order Tax</option>
            </select>
            {recDomain === "restaurant_order_tax" ? (
              <select
                value={recRestId}
                onChange={(e) => setRecRestId(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="">Select Restaurant...</option>
                {restaurants.map((r) => (
                  <option key={r.restaurantId} value={r.restaurantId}>
                    {r.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={recCountry}
                onChange={(e) => setRecCountry(e.target.value.toUpperCase())}
                placeholder="Country (IN/US)"
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
              />
            )}
            <div className="grid grid-cols-2 gap-1.5">
              <input
                value={recLabel}
                onChange={(e) => setRecLabel(e.target.value)}
                placeholder="GST/VAT"
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                value={recCurrency}
                onChange={(e) => setRecCurrency(e.target.value.toUpperCase())}
                placeholder="INR"
                className="rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                value={recTaxable}
                onChange={(e) => setRecTaxable(e.target.value)}
                placeholder="Taxable"
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
              <input
                type="number"
                value={recTaxAmt}
                onChange={(e) => setRecTaxAmt(e.target.value)}
                placeholder="Tax Amt"
                className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
              />
            </div>
            <input
              type="date"
              value={recStart}
              onChange={(e) => setRecStart(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={recEnd}
              onChange={(e) => setRecEnd(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white sm:col-span-2"
            >
              <Plus className="h-3.5 w-3.5" />
              Log Tax Filing Record
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {taxRecords.length === 0 ? (
              <p className="py-4 text-center text-slate-500">
                No manual tax filing snapshots logged yet.
              </p>
            ) : (
              taxRecords.map((tr) => (
                <div key={tr.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <div>
                    <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-extrabold uppercase text-cyan-300">
                      {tr.tax_domain.replace(/_/g, " ")}
                    </span>
                    <span className="ml-2 font-bold text-slate-900">
                      {tr.country_code} {tr.tax_label} ({tr.period_start} → {tr.period_end})
                    </span>
                  </div>
                  <div className="font-mono font-extrabold">
                    Tax: {tr.currency_code} {Number(tr.tax_amount).toFixed(2)} (Taxable:{" "}
                    {Number(tr.taxable_amount).toFixed(2)})
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
