"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Globe2,
  Link2,
  Palette,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";

export function DomainsWhiteLabelWorkspace() {
  const [tab, setTab] = useState<"domains" | "whitelabel">("domains");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [domains, setDomains] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [brandingList, setBrandingList] = useState<any[]>([]);
  const [restId, setRestId] = useState("");
  const [domainType, setDomainType] = useState<"custom_domain" | "subdomain">("custom_domain");
  const [hostname, setHostname] = useState("");
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/domains", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setDomains(d.domains || []);
    setBrandingList(d.brandingList || []);
    if (!restId && d.brandingList?.[0]?.restaurantId) {
      setRestId(d.brandingList[0].restaurantId);
    }
  }, [restId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function addDomain(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await fetch("/api/admin/domains", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "add_domain",
        restaurantId: restId,
        domainType,
        hostname,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setNotice({ type: "err", text: data.error || "Could not add domain." });
    } else {
      setNotice({
        type: "ok",
        text: `Domain ${hostname} added! Add TXT record "${data.domain.dns_verification_token}" to verify DNS.`,
      });
      setHostname("");
      await loadData();
    }
  }

  async function verifyDns(domainId: string) {
    setVerifyingId(domainId);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/domains/verify-dns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ domainId }),
      });
      const data = await res.json();
      setNotice({
        type: data.verified ? "ok" : "err",
        text: data.message || "DNS verification checked.",
      });
      await loadData();
    } finally {
      setVerifyingId(null);
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function saveWhiteLabel(item: any) {
    const res = await fetch("/api/admin/domains", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_whitelabel",
        ...item,
      }),
    });
    if (res.ok) {
      setNotice({
        type: "ok",
        text: `White-label & theme branding saved for ${item.name}!`,
      });
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Link2 className="h-6 w-6 text-blue-600" />
          Domains, DNS/SSL &amp; White-Label Branding
        </h1>
        <p className="text-xs text-slate-500">
          Manage restaurant subdomains, custom domains with live DNS TXT
          verification, SSL status, and theme/white-label controls.
        </p>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-900"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice.text}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setTab("domains")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
            tab === "domains"
              ? "bg-slate-900 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Globe2 className="h-3.5 w-3.5" />
          Subdomains &amp; Custom Domains ({domains.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("whitelabel")}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
            tab === "whitelabel"
              ? "bg-slate-900 text-white"
              : "border border-slate-200 bg-white text-slate-700"
          }`}
        >
          <Palette className="h-3.5 w-3.5" />
          Branding &amp; White-Label ({brandingList.length})
        </button>
      </div>

      {tab === "domains" && (
        <div className="space-y-4">
          <form
            onSubmit={addDomain}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4"
          >
            <select
              value={restId}
              onChange={(e) => setRestId(e.target.value)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              {brandingList.map((b) => (
                <option key={b.restaurantId} value={b.restaurantId}>
                  {b.restaurantCode} — {b.name}
                </option>
              ))}
            </select>
            <select
              value={domainType}
              onChange={(e) => setDomainType(e.target.value as typeof domainType)}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="custom_domain">Custom Domain</option>
              <option value="subdomain">Subdomain</option>
            </select>
            <input
              required
              value={hostname}
              onChange={(e) => setHostname(e.target.value.toLowerCase())}
              placeholder="menu.mycafe.com"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Attach Domain
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {domains.map((dom) => {
              const r = Array.isArray(dom.restaurants)
                ? dom.restaurants[0]
                : dom.restaurants;
              return (
                <div
                  key={dom.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {dom.hostname}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                        {dom.domain_type.replace("_", " ")}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                          dom.dns_verified
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        DNS: {dom.dns_verified ? "Verified" : "Pending"}
                      </span>
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
                        SSL: {dom.ssl_status}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500">
                      {r?.name} ({r?.restaurant_code}) &bull; TXT Token:{" "}
                      <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px]">
                        {dom.dns_verification_token}
                      </code>
                    </p>
                  </div>

                  {!dom.dns_verified && (
                    <button
                      type="button"
                      disabled={verifyingId === dom.id}
                      onClick={() => verifyDns(dom.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${verifyingId === dom.id ? "animate-spin" : ""}`}
                      />
                      Verify Live DNS
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "whitelabel" && (
        <div className="space-y-4">
          {brandingList.map((b) => (
            <div
              key={b.restaurantId}
              className="grid items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-xs sm:grid-cols-6"
            >
              <div>
                <p className="font-extrabold text-slate-900">{b.name}</p>
                <p className="font-mono text-[11px] text-slate-500">
                  {b.restaurantCode}
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Brand Color
                </label>
                <div className="mt-1 flex items-center gap-1.5">
                  <input
                    type="color"
                    value={b.primaryColor}
                    onChange={(e) =>
                      setBrandingList((prev) =>
                        prev.map((x) =>
                          x.restaurantId === b.restaurantId
                            ? { ...x, primaryColor: e.target.value }
                            : x
                        )
                      )
                    }
                    className="h-8 w-8 rounded border"
                  />
                  <input
                    value={b.primaryColor}
                    onChange={(e) =>
                      setBrandingList((prev) =>
                        prev.map((x) =>
                          x.restaurantId === b.restaurantId
                            ? { ...x, primaryColor: e.target.value }
                            : x
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Theme Mode
                </label>
                <select
                  value={b.themeMode}
                  onChange={(e) =>
                    setBrandingList((prev) =>
                      prev.map((x) =>
                        x.restaurantId === b.restaurantId
                          ? { ...x, themeMode: e.target.value }
                          : x
                      )
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                >
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                  <option value="warm">Warm Cafe</option>
                  <option value="modern">Modern</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Custom Brand Name
                </label>
                <input
                  value={b.customBrandName}
                  onChange={(e) =>
                    setBrandingList((prev) =>
                      prev.map((x) =>
                        x.restaurantId === b.restaurantId
                          ? { ...x, customBrandName: e.target.value }
                          : x
                      )
                    )
                  }
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                />
              </div>
              <label className="flex items-center gap-2 pb-1.5 font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={b.whiteLabelEnabled}
                  onChange={(e) =>
                    setBrandingList((prev) =>
                      prev.map((x) =>
                        x.restaurantId === b.restaurantId
                          ? { ...x, whiteLabelEnabled: e.target.checked }
                          : x
                      )
                    )
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                White-Label
              </label>
              <button
                type="button"
                onClick={() => saveWhiteLabel(b)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 py-2 font-extrabold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Save
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
