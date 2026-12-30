"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Clock,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  GitBranch,
  History,
  LifeBuoy,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Users,
  Utensils,
} from "lucide-react";

interface RestaurantOption {
  id: string;
  restaurant_code: string | null;
  name: string;
  slug: string;
  status: string;
}

const VAULT_TABS = [
  { id: "timeline", label: "Timeline", icon: History },
  { id: "profile", label: "A. Profile", icon: Building2 },
  { id: "orders", label: "B. Orders", icon: ShoppingBag },
  { id: "financials", label: "C. Financials", icon: CreditCard },
  { id: "menu", label: "D. Menu History", icon: Utensils },
  { id: "branches", label: "E. Branches", icon: GitBranch },
  { id: "qr", label: "F. Tables & QR", icon: QrCode },
  { id: "staff", label: "G. Staff", icon: Users },
  { id: "customers", label: "H. Customers", icon: Users },
  { id: "subscriptions", label: "I. Subscriptions", icon: CreditCard },
  { id: "support", label: "J. Support", icon: LifeBuoy },
  { id: "audit", label: "K. Audit Logs", icon: ShieldCheck },
] as const;

export function RestaurantDataVaultWorkspace({
  restaurants,
  initialRestaurantId,
  initialTab,
}: {
  restaurants: RestaurantOption[];
  initialRestaurantId: string;
  initialTab?: string;
}) {
  const [selectedId, setSelectedId] = useState(
    initialRestaurantId || restaurants[0]?.id || ""
  );
  const [tab, setTab] = useState<string>(initialTab || "timeline");
  const [search, setSearch] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [loading, setLoading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [vault, setVault] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const loadVault = useCallback(async () => {
    if (!selectedId) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (dateFrom) qs.set("dateFrom", dateFrom);
      if (dateTo) qs.set("dateTo", dateTo);

      const res = await fetch(`/api/admin/vault/${selectedId}?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not load restaurant vault.");
      } else {
        setVault(data.vault);
      }
    } catch {
      setError("Network error loading Data Vault.");
    } finally {
      setLoading(false);
    }
  }, [selectedId, search, dateFrom, dateTo]);

  useEffect(() => {
    loadVault();
  }, [selectedId, dateFrom, dateTo, loadVault]);

  const sym = vault?.financial?.currencySymbol || "₹";

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      {/* HEADER */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-cyan-300">
            <Database className="h-3 w-3" />
            MISTI AGENCY — RESTAURANT DATA VAULT
          </span>
          <h1 className="mt-1.5 text-2xl font-black text-slate-900">
            Complete A–Z Digital Business History
          </h1>
          <p className="text-xs text-slate-500">
            Searchable, immutable business records from registration to closure.
          </p>
        </div>

        <Link
          href={`/admin/exports?restaurantId=${selectedId}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700"
        >
          <Download className="h-4 w-4" />
          Export Vault Records (PDF / Excel / CSV / JSON)
        </Link>
      </div>

      {/* RESTAURANT PICKER & FILTERS */}
      <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label className="block text-[11px] font-bold text-slate-600">
            Select Restaurant
          </label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold"
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.restaurant_code || "ID"} — {r.name} ({r.status})
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-3">
          <label className="block text-[11px] font-bold text-slate-600">
            Search Inside Vault
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute top-2.5 left-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadVault()}
              placeholder="Order #, dish, invoice, action..."
              className="w-full rounded-xl border border-slate-300 py-2 pr-3 pl-8 text-xs"
            />
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600">
            From Date
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="block text-[11px] font-bold text-slate-600">
            To Date
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
          />
        </div>

        <div className="flex items-end sm:col-span-1">
          <button
            type="button"
            onClick={loadVault}
            className="inline-flex w-full items-center justify-center rounded-xl bg-slate-900 py-2 text-xs font-extrabold text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* SECTION TABS */}
      <div className="flex flex-wrap gap-1.5">
        {VAULT_TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold transition ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {vault && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          {/* TIMELINE */}
          {tab === "timeline" && (
            <div className="space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">
                Chronological Business Timeline ({vault.timeline.length} events)
              </h2>
              <div className="divide-y divide-slate-100">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {vault.timeline.map((ev: any) => (
                  <div
                    key={ev.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-slate-700">
                        {ev.category}
                      </span>
                      <div>
                        <p className="font-bold text-slate-900">{ev.title}</p>
                        <p className="text-[11px] text-slate-500">{ev.detail}</p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                      <Clock className="h-3 w-3" />
                      {new Date(ev.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* A. PROFILE & DOCS */}
          {tab === "profile" && (
            <div className="space-y-4 text-xs">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-bold text-slate-500">Permanent ID</p>
                  <p className="mt-1 font-mono text-sm font-black text-slate-900">
                    {vault.restaurant.restaurant_code}
                  </p>
                  <p className="mt-0.5 text-slate-600">{vault.restaurant.legal_business_name || vault.restaurant.name}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-bold text-slate-500">Owner Contact</p>
                  <p className="mt-1 font-extrabold text-slate-900">
                    {vault.owner?.full_name || "-"}
                  </p>
                  <p className="text-slate-600">
                    {vault.owner?.mobile_number || vault.owner?.email || "-"}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <p className="font-bold text-slate-500">Region &amp; Gateway</p>
                  <p className="mt-1 font-extrabold text-slate-900">
                    {vault.settings?.country_code || "IN"} &bull; {vault.settings?.currency_code || "INR"} ({sym})
                  </p>
                  <p className="text-slate-600 uppercase">
                    Gateway: {vault.settings?.payment_gateway || "none"} ({vault.settings?.gateway_mode || "test"})
                  </p>
                </div>
              </div>
              <h3 className="font-extrabold text-slate-900">
                Registration Documents ({vault.documents.length})
              </h3>
              {vault.documents.length === 0 ? (
                <p className="text-slate-500">No documents uploaded yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.documents.map((d: any) => (
                    <div key={d.id} className="flex justify-between py-2">
                      <span className="font-bold uppercase">{d.document_type.replace(/_/g, " ")} — {d.document_number || "-"}</span>
                      <span className="font-extrabold uppercase text-emerald-700">{d.verification_status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* B. ORDERS HISTORY */}
          {tab === "orders" && (
            <div className="space-y-3">
              <h2 className="text-sm font-extrabold text-slate-900">
                Orders History ({vault.orders.length})
              </h2>
              {vault.orders.length === 0 ? (
                <p className="text-xs text-slate-500">No orders in this range.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Order</th>
                        <th className="py-2 pr-3">Table</th>
                        <th className="py-2 pr-3">Items Snapshot</th>
                        <th className="py-2 pr-3">Subtotal</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Payment</th>
                        <th className="py-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                      {vault.orders.map((o: any) => {
                        const tbl = Array.isArray(o.restaurant_tables)
                          ? o.restaurant_tables[0]
                          : o.restaurant_tables;
                        return (
                          <tr key={o.id}>
                            <td className="py-2.5 pr-3 font-mono font-extrabold">#{o.order_number}</td>
                            <td className="py-2.5 pr-3">Table {tbl?.table_number || "-"}</td>
                            <td className="py-2.5 pr-3 text-slate-600">
                              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                              {(o.order_items || []).map((i: any) => `${i.quantity}x ${i.item_name_snapshot}`).join(", ")}
                            </td>
                            <td className="py-2.5 pr-3 font-bold">{sym}{Number(o.subtotal).toFixed(2)}</td>
                            <td className="py-2.5 pr-3 uppercase font-bold">{o.status}</td>
                            <td className="py-2.5 pr-3 uppercase">{o.payment_status}</td>
                            <td className="py-2.5 text-slate-500">{new Date(o.created_at).toLocaleString()}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* C. FINANCIAL HISTORY */}
          {tab === "financials" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
                Restaurant Food-Order Financials Only — Strictly separated from
                Misti Agency SaaS subscription fees.
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { k: "Total Food Sales", v: `${sym}${vault.financial.totalSales.toFixed(2)}` },
                  { k: "Monthly Sales", v: `${sym}${vault.financial.monthlySales.toFixed(2)}` },
                  { k: "Taxes Collected", v: `${sym}${vault.financial.totalTaxes.toFixed(2)}` },
                  { k: "Discounts / Refunds", v: `${sym}${vault.financial.totalDiscounts.toFixed(2)} / ${sym}${vault.financial.totalRefunds.toFixed(2)}` },
                ].map((c) => (
                  <div key={c.k} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] font-bold text-slate-500">{c.k}</p>
                    <p className="mt-1 text-lg font-black text-slate-900">{c.v}</p>
                  </div>
                ))}
              </div>

              <h3 className="text-xs font-extrabold uppercase text-slate-600">
                Settled Invoices &amp; Gateway References ({vault.bills.length})
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {vault.bills.map((b: any) => (
                  <div key={b.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                    <div>
                      <span className="font-mono font-extrabold text-slate-900">{b.bill_number}</span>
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase">
                        {b.payment_method}
                      </span>
                      {b.payment_reference && (
                        <span className="ml-2 font-mono text-[11px] text-slate-500">
                          Ref: {b.payment_reference}
                        </span>
                      )}
                    </div>
                    <div className="font-mono font-extrabold text-slate-900">
                      {b.currency_code || vault.financial.currencyCode} {Number(b.grand_total).toFixed(2)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* D. MENU & PRICE HISTORY */}
          {tab === "menu" && (
            <div className="space-y-4 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900">
                Menu Catalog ({vault.menuItems.length} items) &amp; Price Change History ({vault.menuVersions.length})
              </h2>
              {vault.menuVersions.length > 0 && (
                <div className="space-y-1.5 rounded-xl bg-amber-50/60 p-3">
                  <p className="font-extrabold text-amber-900">Recent Menu Version / Price Changes</p>
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.menuVersions.slice(0, 20).map((v: any) => (
                    <div key={v.id} className="flex justify-between py-1">
                      <span>
                        <strong className="uppercase">{v.change_type.replace(/_/g, " ")}:</strong> {v.item_name}{" "}
                        {v.previous_price !== null ? `(${sym}${v.previous_price} → ${sym}${v.new_price})` : `(${sym}${v.new_price})`}
                      </span>
                      <span className="text-slate-500">{new Date(v.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="divide-y divide-slate-100">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {vault.menuItems.map((m: any) => (
                  <div key={m.id} className="flex justify-between py-2">
                    <span className="font-bold text-slate-900">
                      {m.name_en} <span className="text-slate-500">({m.dietary_type})</span>
                    </span>
                    <span className="font-mono font-bold">
                      {sym}{Number(m.base_price).toFixed(2)} &bull; {m.is_active ? (m.is_available ? "In Stock" : "Out of Stock") : "Archived"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* E. BRANCHES */}
          {tab === "branches" && (
            <div className="divide-y divide-slate-100 text-xs">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {vault.branches.map((b: any) => (
                <div key={b.id} className="flex flex-wrap justify-between gap-2 py-3">
                  <div>
                    <p className="font-extrabold text-slate-900">
                      <span className="mr-2 font-mono text-blue-700">{b.branch_code}</span>
                      {b.branch_name}
                    </p>
                    <p className="text-slate-500">
                      {b.city || b.address || "-"} &bull; Manager: {b.manager_name || "-"} &bull; {b.timezone}
                    </p>
                  </div>
                  <span className="font-extrabold uppercase text-emerald-700">{b.status}</span>
                </div>
              ))}
            </div>
          )}

          {/* F. TABLES & QR HISTORY */}
          {tab === "qr" && (
            <div className="space-y-4 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900">
                Tables ({vault.tables.length}) &amp; QR Replacement History ({vault.qrHistory.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-3">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {vault.tables.map((t: any) => (
                  <div key={t.id} className="rounded-xl border border-slate-200 p-3">
                    <p className="font-extrabold text-slate-900">Table {t.table_number} ({t.zone})</p>
                    <p className="text-slate-500">QR v{t.qr_version || 1} &bull; {t.is_active ? "Active" : "Inactive"}</p>
                  </div>
                ))}
              </div>
              {vault.qrHistory.length > 0 && (
                <div className="divide-y divide-slate-100 pt-2">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.qrHistory.map((h: any) => (
                    <div key={h.id} className="flex justify-between py-2">
                      <span>Table {h.table_number} — <strong className="uppercase">{h.event_type}</strong> (v{h.qr_version})</span>
                      <span className="text-slate-500">{new Date(h.created_at).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* G. STAFF HISTORY */}
          {tab === "staff" && (
            <div className="divide-y divide-slate-100 text-xs">
              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
              {vault.staff.map((s: any) => (
                <div key={s.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                  <div>
                    <p className="font-extrabold text-slate-900">
                      {s.fullName} <span className="font-mono text-blue-700">@{s.username}</span>
                    </p>
                    <p className="text-slate-500 uppercase">{s.roleCode}</p>
                  </div>
                  <span className="font-bold">{s.isActive ? "ACTIVE" : "INACTIVE"}</span>
                </div>
              ))}
            </div>
          )}

          {/* H. CUSTOMERS */}
          {tab === "customers" && (
            <div className="space-y-2 text-xs">
              <p className="text-slate-500">
                Displays only lawfully collected guest details provided during billing.
              </p>
              {vault.customers.length === 0 ? (
                <p className="py-4 text-slate-500">No named customer billing records yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.customers.map((c: any) => (
                    <div key={c.customerKey} className="flex justify-between py-2.5">
                      <div>
                        <p className="font-extrabold text-slate-900">{c.customerName}</p>
                        <p className="text-slate-500">{c.customerPhone || "-"} &bull; {c.visits} visits</p>
                      </div>
                      <span className="font-mono font-extrabold">{sym}{Number(c.totalSpent).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* I. SUBSCRIPTIONS */}
          {tab === "subscriptions" && (
            <div className="space-y-3 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900">
                Misti Agency SaaS Subscription History ({vault.subscriptions.length})
              </h2>
              {vault.subscriptions.length === 0 ? (
                <p className="text-slate-500">No subscription records assigned yet.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.subscriptions.map((s: any) => (
                    <div key={s.id} className="flex justify-between py-2.5">
                      <div>
                        <p className="font-extrabold text-slate-900">{s.plan_name} ({s.billing_cycle})</p>
                        <p className="text-slate-500">
                          Start: {new Date(s.starts_at).toLocaleDateString()}
                          {s.current_period_end ? ` • Renews/Ends: ${new Date(s.current_period_end).toLocaleDateString()}` : ""}
                        </p>
                      </div>
                      <span className="font-mono font-extrabold uppercase">
                        {s.billing_currency} {(Number(s.price_minor || 0) / 100).toFixed(2)} &bull; {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* J. SUPPORT TICKETS */}
          {tab === "support" && (
            <div className="space-y-2 text-xs">
              <h2 className="text-sm font-extrabold text-slate-900">
                Support Ticket History ({vault.supportTickets.length})
              </h2>
              {vault.supportTickets.length === 0 ? (
                <p className="py-4 text-slate-500">No support tickets logged for this restaurant.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {vault.supportTickets.map((t: any) => (
                    <div key={t.id} className="flex justify-between py-2.5">
                      <div>
                        <p className="font-extrabold text-slate-900">{t.ticket_code} — {t.subject}</p>
                        <p className="text-slate-500 uppercase">{t.category} &bull; {t.priority}</p>
                      </div>
                      <span className="font-extrabold uppercase">{t.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* K. AUDIT LOGS */}
          {tab === "audit" && (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Tamper-Resistant Audit &amp; Security Logs ({vault.auditLogs.length})
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  <ShieldCheck className="h-3 w-3" />
                  Append-Only Protected
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {vault.auditLogs.map((a: any) => (
                  <div key={a.id} className="flex flex-wrap justify-between gap-2 py-2.5">
                    <div>
                      <p className="font-mono font-extrabold text-slate-900">{a.action}</p>
                      <p className="text-slate-500">
                        Role: <strong>{a.actor_role}</strong> &bull; Entity: {a.entity_type}
                        {a.ip_address ? ` • IP: ${a.ip_address}` : ""}
                      </p>
                    </div>
                    <span className="text-slate-400">{new Date(a.created_at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* QUICK LINK TO EXPORT */}
      <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-900 px-5 py-3.5 text-xs text-slate-200">
        <span className="flex items-center gap-2 font-semibold">
          <FileSpreadsheet className="h-4 w-4 text-cyan-400" />
          Need a legal, tax, or compliance backup of this restaurant?
        </span>
        <Link
          href={`/admin/exports?restaurantId=${selectedId}`}
          className="rounded-xl bg-cyan-500 px-3.5 py-1.5 font-extrabold text-slate-950 hover:bg-cyan-400"
        >
          Open Export Center &rarr;
        </Link>
      </div>
    </div>
  );
}
