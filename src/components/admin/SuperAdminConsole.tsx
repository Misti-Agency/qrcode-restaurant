"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CheckCircle2,
  PauseCircle,
  PlusCircle,
  ScrollText,
  SlidersHorizontal,
} from "lucide-react";
import { SalesAnalyticsSection } from "@/components/charts/SalesAnalyticsSection";
import type { SalesAnalyticsData } from "@/types/analytics";

export interface AdminRestaurantRow {
  id: string;
  name: string;
  slug: string;
  status: "active" | "suspended";
  phone: string | null;
  created_at: string;
  staffCount: number;
  ordersCount: number;
  revenueTotal: number;
  taxTotal: number;
}

export interface AdminAuditRow {
  id: string;
  action: string;
  entity_type: string;
  actor_role: string | null;
  created_at: string;
  metadata: Record<string, unknown>;
}

interface SuperAdminConsoleProps {
  restaurants: AdminRestaurantRow[];
  auditLogs: AdminAuditRow[];
  totalOrdersCount: number;
  totalStaffCount: number;
  platformAnalytics: SalesAnalyticsData;
}

export function SuperAdminConsole({
  restaurants,
  auditLogs,
  totalOrdersCount,
  totalStaffCount,
  platformAnalytics,
}: SuperAdminConsoleProps) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [ownerFullName, setOwnerFullName] = useState("");
  const [ownerUsername, setOwnerUsername] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const activeCount = restaurants.filter((r) => r.status === "active").length;
  const suspendedCount = restaurants.filter((r) => r.status === "suspended").length;

  function handleNameChange(value: string) {
    setName(value);
    const autoSlug = value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    setSlug(autoSlug);
  }

  async function handleCreateRestaurant(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/admin/restaurants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug,
          phone,
          address,
          ownerFullName,
          ownerUsername,
          ownerEmail,
          ownerPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Failed to add restaurant." });
      } else {
        setMessage({
          type: "ok",
          text: `Restaurant "${data.restaurant.name}" created! Owner can log in with username "${data.ownerUsername}" at /login.`,
        });
        setName("");
        setSlug("");
        setPhone("");
        setAddress("");
        setOwnerFullName("");
        setOwnerUsername("");
        setOwnerEmail("");
        setOwnerPassword("");
        router.refresh();
      }
    } catch {
      setMessage({ type: "err", text: "Network error while creating restaurant." });
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(restaurant: AdminRestaurantRow) {
    setTogglingId(restaurant.id);
    setMessage(null);
    const nextStatus = restaurant.status === "active" ? "suspended" : "active";

    try {
      const res = await fetch(`/api/admin/restaurants/${restaurant.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Status update failed." });
      } else {
        setMessage({
          type: "ok",
          text: `"${restaurant.name}" is now ${nextStatus.toUpperCase()}.`,
        });
        router.refresh();
      }
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      {/* Platform Overview Counts */}
      <div id="charts" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Cafes</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{restaurants.length}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Active / Suspended</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">
            {activeCount}
            <span className="text-sm font-semibold text-red-500"> / {suspendedCount}</span>
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Active Staff Across Cafes</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">{totalStaffCount}</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Total Platform Orders</p>
          <p className="mt-1 text-2xl font-bold text-orange-600">{totalOrdersCount}</p>
        </div>
      </div>

      {/* Live Platform Sales Charts */}
      <SalesAnalyticsSection
        title="Platform-Wide Live Sales Chart (All Cafes Combined)"
        subtitle="Today vs Yesterday vs Monthly revenue across all Misti Orders cafes"
        data={platformAnalytics}
      />

      {message && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Registered Restaurants Full Directory */}
      <section
        id="cafes"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <Building2 className="h-5 w-5 text-slate-700" />
          <h2 className="text-lg font-bold text-slate-900">
            All Registered Cafes &amp; Restaurants (Full Oversight &amp; Control)
          </h2>
        </div>

        {restaurants.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">
            No restaurants added yet. Create your first restaurant below.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {restaurants.map((rest) => (
              <div
                key={rest.id}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-base font-bold text-slate-900">{rest.name}</p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        rest.status === "active"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {rest.status}
                    </span>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    /r/{rest.slug} {rest.phone ? `• ${rest.phone}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2 text-xs text-slate-600">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                      Staff: {rest.staffCount}
                    </span>
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium">
                      Orders: {rest.ordersCount}
                    </span>
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
                      Revenue: ₹{rest.revenueTotal.toFixed(2)}
                    </span>
                    <span className="rounded-lg bg-blue-50 px-2.5 py-1 font-medium text-blue-800">
                      Tax/GST: ₹{rest.taxTotal.toFixed(2)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/admin/restaurants/${rest.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                    Charts, Edit &amp; Full Records
                  </Link>
                  <a href="/admin/locales" className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-extrabold text-orange-700 hover:bg-orange-100">Currency &amp; Gateway Keys</a>
                  <button
                    type="button"
                    disabled={togglingId === rest.id}
                    onClick={() => toggleStatus(rest)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                      rest.status === "active"
                        ? "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                        : "border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                    }`}
                  >
                    {rest.status === "active" ? (
                      <>
                        <PauseCircle className="h-4 w-4" />
                        Suspend
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        Restore
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Onboard New Restaurant */}
      <section
        id="add-cafe"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <PlusCircle className="h-5 w-5 text-orange-600" />
          <h2 className="text-lg font-bold text-slate-900">
            Add New Restaurant + Owner Account
          </h2>
        </div>

        <form onSubmit={handleCreateRestaurant} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Restaurant Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              placeholder="e.g., Spice Garden Surat"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              URL Slug * (used in QR links)
            </label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              placeholder="spice-garden-surat"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Restaurant Phone
            </label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Address
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Ring Road, Surat, Gujarat"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Owner Full Name *
            </label>
            <input
              type="text"
              required
              value={ownerFullName}
              onChange={(e) => setOwnerFullName(e.target.value)}
              placeholder="Rajesh Patel"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Owner Login Username * (unique forever)
            </label>
            <input
              type="text"
              required
              value={ownerUsername}
              onChange={(e) =>
                setOwnerUsername(e.target.value.toLowerCase().replace(/\s+/g, ""))
              }
              placeholder="e.g., rajesh.spice"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Owner Email (optional)
            </label>
            <input
              type="email"
              value={ownerEmail}
              onChange={(e) => setOwnerEmail(e.target.value)}
              placeholder="Optional — owner can log in with username"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Owner Initial Password * (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={ownerPassword}
              onChange={(e) => setOwnerPassword(e.target.value)}
              placeholder="Create a strong password"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm outline-none focus:border-orange-500"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {submitting ? "Creating Restaurant..." : "Create Restaurant & Owner"}
            </button>
          </div>
        </form>
      </section>

      {/* Recent Platform Audit Logs */}
      <section
        id="audits"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex items-center gap-2">
          <ScrollText className="h-5 w-5 text-slate-700" />
          <h2 className="text-lg font-bold text-slate-900">Recent Platform Audit Logs</h2>
        </div>

        {auditLogs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No audit activity yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Time (IST)</th>
                  <th className="py-2 pr-4">Action</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td className="whitespace-nowrap py-2.5 pr-4 text-slate-500">
                      {new Date(log.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}
                    </td>
                    <td className="py-2.5 pr-4 font-mono font-semibold text-slate-800">
                      {log.action}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {log.actor_role || "-"}
                    </td>
                    <td className="py-2.5 text-slate-600">{log.entity_type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
