"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  CheckCircle2,
  CreditCard,
  KeyRound,
  Lock,
  Save,
  ShieldCheck,
} from "lucide-react";

interface PlatformGateway {
  provider: "stripe" | "razorpay" | "paypal" | "adyen";
  displayName: string;
  supportedRegions: string;
  isEnabled: boolean;
  mode: "test" | "live";
  publicKey: string;
  hasSecretKey: boolean;
  maskedSecretKey: string | null;
  hasWebhookSecret: boolean;
  maskedWebhookSecret: string | null;
  connectionStatus: string;
}

interface RestaurantGatewayRow {
  restaurantId: string;
  restaurantCode: string;
  name: string;
  countryCode: string;
  currencyCode: string;
  currencySymbol: string;
  paymentGateway: string;
  gatewayMode: string;
  gatewayKeyId: string | null;
  connectionStatus: string;
  upiId: string | null;
  onlineCount: number;
  onlineVolume: number;
  totalBills: number;
  totalVolume: number;
  refundCount: number;
  refundVolume: number;
}

export function DualPaymentGatewaysWorkspace() {
  const [domain, setDomain] = useState<"misti_subscription" | "restaurant_orders">(
    "misti_subscription"
  );
  const [platformGateways, setPlatformGateways] = useState<PlatformGateway[]>([]);
  const [restaurantRows, setRestaurantRows] = useState<RestaurantGatewayRow[]>([]);
  const [secretDrafts, setSecretDrafts] = useState<
    Record<string, { secretKey: string; webhookSecret: string }>
  >({});
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadBoth = useCallback(async () => {
    const [pRes, rRes] = await Promise.all([
      fetch("/api/admin/gateways/platform", { cache: "no-store" }),
      fetch("/api/admin/gateways/restaurants", { cache: "no-store" }),
    ]);
    if (pRes.ok) {
      const pd = await pRes.json();
      setPlatformGateways(pd.gateways || []);
    }
    if (rRes.ok) {
      const rd = await rRes.json();
      setRestaurantRows(rd.restaurants || []);
    }
  }, []);

  useEffect(() => {
    loadBoth();
  }, [loadBoth]);

  function updateGw(
    provider: string,
    patch: Partial<PlatformGateway>
  ) {
    setPlatformGateways((prev) =>
      prev.map((g) => (g.provider === provider ? { ...g, ...patch } : g))
    );
  }

  async function savePlatformGateway(gw: PlatformGateway) {
    setSavingProvider(gw.provider);
    setNotice(null);
    const sec = secretDrafts[gw.provider] || { secretKey: "", webhookSecret: "" };
    try {
      const res = await fetch("/api/admin/gateways/platform", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: gw.provider,
          isEnabled: gw.isEnabled,
          mode: gw.mode,
          publicKey: gw.publicKey || null,
          secretKey: sec.secretKey || null,
          webhookSecret: sec.webhookSecret || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Failed to save gateway." });
      } else {
        setNotice({
          type: "ok",
          text: `${gw.displayName} saved (Status: ${data.connectionStatus}). Secrets are AES-256-GCM encrypted.`,
        });
        setSecretDrafts((prev) => ({
          ...prev,
          [gw.provider]: { secretKey: "", webhookSecret: "" },
        }));
        await loadBoth();
      }
    } finally {
      setSavingProvider(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-emerald-900">
          <ShieldCheck className="h-3 w-3" />
          Strict Dual Payment Domain Isolation
        </span>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Payment Gateway Management (Misti Subscriptions vs Restaurant Orders)
        </h1>
        <p className="text-xs text-slate-500">
          Misti Agency subscription billing and restaurant food-order payments
          are strictly isolated. Food payments settle 100% directly into each
          restaurant&apos;s own merchant bank account.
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

      {/* DOMAIN SWITCHER */}
      <div className="grid gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setDomain("misti_subscription")}
          className={`rounded-2xl border-2 p-4 text-left transition ${
            domain === "misti_subscription"
              ? "border-blue-600 bg-blue-50/70"
              : "border-slate-200 bg-white"
          }`}
        >
          <p className="flex items-center gap-2 text-sm font-black text-slate-900">
            <CreditCard className="h-4 w-4 text-blue-600" />
            Domain A: Misti Agency Subscription Gateways
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Used exclusively to collect monthly/yearly SaaS subscription fees
            from restaurant owners.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setDomain("restaurant_orders")}
          className={`rounded-2xl border-2 p-4 text-left transition ${
            domain === "restaurant_orders"
              ? "border-emerald-600 bg-emerald-50/70"
              : "border-slate-200 bg-white"
          }`}
        >
          <p className="flex items-center gap-2 text-sm font-black text-slate-900">
            <Building2 className="h-4 w-4 text-emerald-600" />
            Domain B: Restaurant Direct Order Gateways ({restaurantRows.length})
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Direct-to-restaurant merchant gateways (0% Misti Agency commission,
            zero fund mixing).
          </p>
        </button>
      </div>

      {/* DOMAIN A: MISTI AGENCY SUBSCRIPTION GATEWAYS */}
      {domain === "misti_subscription" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {platformGateways.map((gw) => {
            const draft = secretDrafts[gw.provider] || {
              secretKey: "",
              webhookSecret: "",
            };
            return (
              <div
                key={gw.provider}
                className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-black text-slate-900">
                      {gw.displayName}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {gw.supportedRegions}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      gw.connectionStatus === "configured" ||
                      gw.connectionStatus === "verified"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-900"
                    }`}
                  >
                    {gw.connectionStatus.replace(/_/g, " ")}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold">
                    <input
                      type="checkbox"
                      checked={gw.isEnabled}
                      onChange={(e) =>
                        updateGw(gw.provider, { isEnabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-blue-600"
                    />
                    Enable for SaaS Billing
                  </label>

                  <select
                    value={gw.mode}
                    onChange={(e) =>
                      updateGw(gw.provider, {
                        mode: e.target.value as "test" | "live",
                      })
                    }
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold uppercase"
                  >
                    <option value="test">Test / Sandbox Mode</option>
                    <option value="live">Live Production Mode</option>
                  </select>

                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <KeyRound className="h-3 w-3" />
                      Public Key / Client ID / Key ID
                    </label>
                    <input
                      value={gw.publicKey}
                      onChange={(e) =>
                        updateGw(gw.provider, { publicKey: e.target.value })
                      }
                      placeholder={
                        gw.provider === "stripe"
                          ? "pk_test_... or pk_live_..."
                          : gw.provider === "razorpay"
                            ? "rzp_test_... or rzp_live_..."
                            : "Client ID / Public Key"
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <Lock className="h-3 w-3 text-emerald-600" />
                      Secret Key{" "}
                      {gw.hasSecretKey && (
                        <span className="text-[10px] text-emerald-700">
                          ({gw.maskedSecretKey})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={draft.secretKey}
                      onChange={(e) =>
                        setSecretDrafts((prev) => ({
                          ...prev,
                          [gw.provider]: { ...draft, secretKey: e.target.value },
                        }))
                      }
                      placeholder={
                        gw.hasSecretKey
                          ? "Leave blank to keep encrypted key"
                          : "Enter Secret Key"
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600">
                      Webhook Signing Secret{" "}
                      {gw.hasWebhookSecret && (
                        <span className="text-[10px] text-emerald-700">
                          ({gw.maskedWebhookSecret})
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      value={draft.webhookSecret}
                      onChange={(e) =>
                        setSecretDrafts((prev) => ({
                          ...prev,
                          [gw.provider]: {
                            ...draft,
                            webhookSecret: e.target.value,
                          },
                        }))
                      }
                      placeholder="whsec_..."
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingProvider === gw.provider}
                    onClick={() => savePlatformGateway(gw)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {savingProvider === gw.provider
                      ? "Encrypting & Saving..."
                      : `Save ${gw.provider.toUpperCase()}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DOMAIN B: RESTAURANT CUSTOMER ORDER GATEWAYS (DIRECT SETTLEMENT MONITOR) */}
      {domain === "restaurant_orders" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs font-semibold text-emerald-950">
            <span>
              Zero-Commingling Guarantee: Every connected restaurant gateway below
              settles customer food-order funds directly into that restaurant&apos;s
              own bank account.
            </span>
            <Link
              href="/admin/locales"
              className="rounded-lg bg-emerald-700 px-3 py-1 font-extrabold text-white"
            >
              Inspect Masked Credentials &rarr;
            </Link>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Restaurant</th>
                    <th className="px-4 py-3">Connected Gateway</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Online / UPI Volume</th>
                    <th className="px-4 py-3">Total Food Sales</th>
                    <th className="px-4 py-3">Refunds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {restaurantRows.map((r) => (
                    <tr key={r.restaurantId} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-extrabold text-slate-900">
                          {r.name}{" "}
                          <span className="font-mono text-[10px] text-blue-700">
                            {r.restaurantCode}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {r.countryCode} &bull; {r.currencyCode}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-extrabold uppercase text-slate-900">
                          {r.paymentGateway} ({r.gatewayMode})
                        </p>
                        {r.upiId && (
                          <p className="font-mono text-[11px] text-slate-500">
                            UPI: {r.upiId}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                            r.connectionStatus === "connected_direct"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {r.connectionStatus.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-blue-800">
                        {r.currencySymbol}
                        {r.onlineVolume.toFixed(2)} ({r.onlineCount})
                      </td>
                      <td className="px-4 py-3 font-mono font-extrabold text-slate-900">
                        {r.currencySymbol}
                        {r.totalVolume.toFixed(2)} ({r.totalBills} bills)
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        {r.currencySymbol}
                        {r.refundVolume.toFixed(2)} ({r.refundCount})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
