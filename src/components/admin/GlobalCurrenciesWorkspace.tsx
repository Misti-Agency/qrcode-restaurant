"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  CheckCircle2,
  Coins,
  Globe2,
  History,
  Plus,
  RefreshCw,
  Save,
} from "lucide-react";

interface CurrencyRow {
  currency_code: string;
  currency_name: string;
  symbol: string;
  decimal_places: number;
  thousand_separator: string;
  decimal_separator: string;
  symbol_position: "before" | "after";
  is_active: boolean;
}

interface CountryRow {
  country_code: string;
  country_name: string;
  calling_code: string;
  default_currency_code: string;
  default_timezone: string;
  default_language: string;
  default_tax_label: string;
  default_tax_id_label: string;
  default_tax_percent: number;
  recommended_gateway: string;
  is_active: boolean;
}

interface RateRow {
  id: string;
  base_currency: string;
  target_currency: string;
  rate: number;
  source: string;
  notes: string | null;
  effective_at: string;
}

export function GlobalCurrenciesWorkspace() {
  const [tab, setTab] = useState<"countries" | "currencies" | "rates" | "history">(
    "countries"
  );
  const [countries, setCountries] = useState<CountryRow[]>([]);
  const [currencies, setCurrencies] = useState<CurrencyRow[]>([]);
  const [latestRates, setLatestRates] = useState<RateRow[]>([]);
  const [rateHistory, setRateHistory] = useState<RateRow[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [changeHistory, setChangeHistory] = useState<any[]>([]);
  const [reportingCurrency, setReportingCurrency] = useState({
    currencyCode: "USD",
    symbol: "$",
  });

  const [loading, setLoading] = useState(true);
  const [syncingRates, setSyncingRates] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  // Manual override form
  const [manualBase, setManualBase] = useState("USD");
  const [manualTarget, setManualTarget] = useState("INR");
  const [manualRate, setManualRate] = useState("");
  const [manualNotes, setManualNotes] = useState("");

  // Live converter calculator
  const [convAmount, setConvAmount] = useState("100");
  const [convTarget, setConvTarget] = useState("INR");

  // Add new currency form
  const [newCurrCode, setNewCurrCode] = useState("");
  const [newCurrName, setNewCurrName] = useState("");
  const [newCurrSymbol, setNewCurrSymbol] = useState("");
  const [newCurrDecimals, setNewCurrDecimals] = useState("2");

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/countries-currencies", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const d = await res.json();
      setCountries(d.countries || []);
      setCurrencies(d.currencies || []);
      setLatestRates(d.latestRates || []);
      setRateHistory(d.rateHistory || []);
      setChangeHistory(d.currencyChangeHistory || []);
      if (d.reportingCurrency) setReportingCurrency(d.reportingCurrency);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function syncLiveRates() {
    setSyncingRates(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/currencies/sync", { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Sync failed." });
      } else {
        setNotice({
          type: "ok",
          text: `Synced ${data.syncedCount} live USD exchange rates!`,
        });
        await loadAll();
      }
    } finally {
      setSyncingRates(false);
    }
  }

  async function saveManualRate(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/countries-currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "manual_rate",
        baseCurrency: manualBase,
        targetCurrency: manualTarget,
        rate: Number(manualRate),
        notes: manualNotes,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Failed to save rate." });
    } else {
      setNotice({
        type: "ok",
        text: `Manual exchange rate ${manualBase} → ${manualTarget} = ${manualRate} saved!`,
      });
      setManualRate("");
      setManualNotes("");
      await loadAll();
    }
  }

  async function saveReportingCurrency(code: string) {
    const found = currencies.find((c) => c.currency_code === code);
    if (!found) return;
    const res = await fetch("/api/admin/countries-currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "set_reporting_currency",
        currencyCode: found.currency_code,
        symbol: found.symbol,
      }),
    });
    if (res.ok) {
      setReportingCurrency({
        currencyCode: found.currency_code,
        symbol: found.symbol,
      });
      setNotice({
        type: "ok",
        text: `Super Admin Reporting Currency updated to ${found.currency_code} (${found.symbol}).`,
      });
    }
  }

  async function addCurrency(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/countries-currencies", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "upsert_currency",
        currencyCode: newCurrCode.toUpperCase(),
        currencyName: newCurrName,
        symbol: newCurrSymbol,
        decimalPlaces: Number(newCurrDecimals) || 2,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not add currency." });
    } else {
      setNotice({ type: "ok", text: `Currency ${newCurrCode.toUpperCase()} saved!` });
      setNewCurrCode("");
      setNewCurrName("");
      setNewCurrSymbol("");
      await loadAll();
    }
  }

  const matchedRate = latestRates.find(
    (r) => r.base_currency === "USD" && r.target_currency === convTarget
  );
  const convertedValue =
    matchedRate && Number(convAmount) > 0
      ? (Number(convAmount) * Number(matchedRate.rate)).toFixed(2)
      : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <Globe2 className="h-6 w-6 text-blue-600" />
            Global Country, ISO 4217 Currency &amp; Exchange Rate Engine
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            3 separate currency layers: (1) Restaurant Menu/Order Currency, (2)
            Misti Agency Subscription Currency, (3) Super Admin Reporting Currency.
            Historical invoices are never mutated.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs">
            <span className="font-bold text-slate-500">Reporting Currency:</span>
            <select
              value={reportingCurrency.currencyCode}
              onChange={(e) => saveReportingCurrency(e.target.value)}
              className="font-mono font-extrabold text-slate-900 outline-none"
            >
              {currencies.map((c) => (
                <option key={c.currency_code} value={c.currency_code}>
                  {c.currency_code} ({c.symbol.trim()})
                </option>
              ))}
            </select>
          </div>
          <Link
            href="/admin/locales"
            className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white"
          >
            Assign Per-Restaurant Currency &rarr;
          </Link>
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

      {/* TABS */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "countries", label: `Countries (${countries.length})`, icon: Globe2 },
          { id: "currencies", label: `ISO 4217 Currencies (${currencies.length})`, icon: Coins },
          { id: "rates", label: `Exchange Rates (${latestRates.length})`, icon: ArrowLeftRight },
          { id: "history", label: `Change History (${changeHistory.length})`, icon: History },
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

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
          Loading global currency registry...
        </div>
      ) : (
        <>
          {/* COUNTRIES */}
          {tab === "countries" && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Country</th>
                      <th className="px-4 py-3">Currency</th>
                      <th className="px-4 py-3">Timezone</th>
                      <th className="px-4 py-3">Default Tax</th>
                      <th className="px-4 py-3">Recommended Gateway</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {countries.map((c) => (
                      <tr key={c.country_code} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-extrabold text-slate-900">
                          <span className="mr-2 rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
                            {c.country_code}
                          </span>
                          {c.country_name}{" "}
                          <span className="font-normal text-slate-400">({c.calling_code})</span>
                        </td>
                        <td className="px-4 py-3 font-mono font-bold">
                          {c.default_currency_code}
                        </td>
                        <td className="px-4 py-3 font-mono text-slate-600">
                          {c.default_timezone}
                        </td>
                        <td className="px-4 py-3">
                          {c.default_tax_label} ({c.default_tax_percent}%) &bull; {c.default_tax_id_label}
                        </td>
                        <td className="px-4 py-3 uppercase font-bold text-blue-700">
                          {c.recommended_gateway}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* CURRENCIES */}
          {tab === "currencies" && (
            <div className="space-y-4">
              <form
                onSubmit={addCurrency}
                className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-5"
              >
                <input
                  required
                  maxLength={5}
                  value={newCurrCode}
                  onChange={(e) => setNewCurrCode(e.target.value.toUpperCase())}
                  placeholder="ISO Code (e.g. MXN)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
                <input
                  required
                  value={newCurrName}
                  onChange={(e) => setNewCurrName(e.target.value)}
                  placeholder="Currency Name"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  required
                  value={newCurrSymbol}
                  onChange={(e) => setNewCurrSymbol(e.target.value)}
                  placeholder="Symbol (e.g. MX$)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={newCurrDecimals}
                  onChange={(e) => setNewCurrDecimals(e.target.value)}
                  placeholder="Decimals (2)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add / Update
                </button>
              </form>

              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {currencies.map((c) => (
                  <div
                    key={c.currency_code}
                    className="rounded-2xl border border-slate-200 bg-white p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {c.currency_code}
                      </span>
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 font-extrabold text-blue-700">
                        {c.symbol}
                      </span>
                    </div>
                    <p className="mt-1 font-semibold text-slate-700">{c.currency_name}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Decimals: {c.decimal_places} &bull; Pos: {c.symbol_position}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* EXCHANGE RATES */}
          {tab === "rates" && (
            <div className="space-y-5">
              <div className="grid gap-4 lg:grid-cols-3">
                {/* AUTO SYNC + CONVERTER */}
                <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Automatic Live Exchange Rate Sync
                  </h3>
                  <p className="text-xs text-slate-600">
                    Pulls current USD market exchange rates for all active ISO
                    4217 currencies and logs a new historical snapshot.
                  </p>
                  <button
                    type="button"
                    disabled={syncingRates}
                    onClick={syncLiveRates}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${syncingRates ? "animate-spin" : ""}`} />
                    {syncingRates ? "Syncing Live Rates..." : "Sync Live USD Rates Now"}
                  </button>

                  {/* CONVERTER */}
                  <div className="space-y-2 border-t border-blue-200 pt-3">
                    <p className="text-[11px] font-extrabold uppercase text-blue-900">
                      Quick Converter (From USD)
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        value={convAmount}
                        onChange={(e) => setConvAmount(e.target.value)}
                        className="w-24 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold"
                      />
                      <select
                        value={convTarget}
                        onChange={(e) => setConvTarget(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-bold"
                      >
                        {currencies
                          .filter((c) => c.currency_code !== "USD")
                          .map((c) => (
                            <option key={c.currency_code} value={c.currency_code}>
                              {c.currency_code}
                            </option>
                          ))}
                      </select>
                    </div>
                    <p className="font-mono text-sm font-black text-slate-900">
                      {convertedValue
                        ? `USD ${convAmount} = ${convTarget} ${convertedValue}`
                        : "Sync rates or set manual override first"}
                    </p>
                  </div>
                </div>

                {/* MANUAL OVERRIDE */}
                <form
                  onSubmit={saveManualRate}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 lg:col-span-2"
                >
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Manual Exchange Rate Override
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600">
                        Base Currency
                      </label>
                      <select
                        value={manualBase}
                        onChange={(e) => setManualBase(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold"
                      >
                        {currencies.map((c) => (
                          <option key={c.currency_code} value={c.currency_code}>
                            {c.currency_code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600">
                        Target Currency
                      </label>
                      <select
                        value={manualTarget}
                        onChange={(e) => setManualTarget(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold"
                      >
                        {currencies.map((c) => (
                          <option key={c.currency_code} value={c.currency_code}>
                            {c.currency_code}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600">
                        Exchange Rate *
                      </label>
                      <input
                        required
                        type="number"
                        step="0.000001"
                        value={manualRate}
                        onChange={(e) => setManualRate(e.target.value)}
                        placeholder="e.g. 84.50"
                        className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      value={manualNotes}
                      onChange={(e) => setManualNotes(e.target.value)}
                      placeholder="Reason / note for manual rate override"
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white"
                    >
                      <Save className="h-3.5 w-3.5" />
                      Save Override
                    </button>
                  </div>
                </form>
              </div>

              {/* LATEST EXCHANGE RATES TABLE */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <h3 className="text-xs font-extrabold uppercase text-slate-600">
                  Active Rates &amp; Recent Rate History ({rateHistory.length})
                </h3>
                {latestRates.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500">
                    No exchange rates recorded yet. Click &ldquo;Sync Live USD
                    Rates Now&rdquo; above.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {latestRates.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-extrabold text-slate-900">
                            1 {r.base_currency} → {r.target_currency}
                          </span>
                          <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-700">
                            {r.source === "auto_api" ? "API" : "Manual"}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-base font-black text-slate-900">
                          {Number(r.rate).toFixed(4)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          {new Date(r.effective_at).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* RESTAURANT CURRENCY CHANGE HISTORY */}
          {tab === "history" && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
              <h3 className="text-sm font-extrabold text-slate-900">
                Restaurant Currency Change Audit Trail ({changeHistory.length})
              </h3>
              <p className="mt-0.5 text-slate-500">
                Historical orders &amp; invoices always retain their original
                transaction currency and amount.
              </p>
              {changeHistory.length === 0 ? (
                <p className="mt-4 text-slate-500">
                  No restaurant currency changes recorded yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {changeHistory.map((h: any) => {
                    const r = Array.isArray(h.restaurants)
                      ? h.restaurants[0]
                      : h.restaurants;
                    return (
                      <div key={h.id} className="flex justify-between py-2.5">
                        <div>
                          <p className="font-extrabold text-slate-900">
                            {r?.name || "Restaurant"}: {h.previous_currency} &rarr;{" "}
                            {h.new_currency}
                          </p>
                          <p className="text-[11px] text-slate-500">{h.reason}</p>
                        </div>
                        <span className="text-slate-400">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
