"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Building2,
  Clock,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Plus,
  Sparkles,
  User,
} from "lucide-react";

export interface OwnerBranchItem {
  id: string;
  branchCode: string | null;
  branchName: string;
  address: string | null;
  city: string | null;
  stateProvince: string | null;
  contactPhone: string | null;
  managerName: string | null;
  openingHours: string | null;
  isPrimary: boolean;
  status: string;
  createdAt: string;
}

interface OwnerBranchesWorkspaceProps {
  initialBranches: OwnerBranchItem[];
  planName: string;
  canAddBranches: boolean;
  maxBranches: number | null;
}

export function OwnerBranchesWorkspace({
  initialBranches,
  planName,
  canAddBranches,
  maxBranches,
}: OwnerBranchesWorkspaceProps) {
  const [branches, setBranches] = useState<OwnerBranchItem[]>(initialBranches);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [branchName, setBranchName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [managerName, setManagerName] = useState("");
  const [openingHours, setOpeningHours] = useState("10:00 AM - 11:00 PM");

  async function refreshBranches() {
    const res = await fetch("/api/owner/branches", { cache: "no-store" });
    const data = await res.json();
    if (res.ok && Array.isArray(data.branches)) {
      setBranches(data.branches);
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch("/api/owner/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branchName,
          address,
          city,
          contactPhone,
          managerName,
          openingHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create branch.");
        return;
      }
      setBranchName("");
      setAddress("");
      setCity("");
      setContactPhone("");
      setManagerName("");
      setShowForm(false);
      setSuccess("New restaurant branch created successfully!");
      await refreshBranches();
    } finally {
      setSaving(false);
    }
  }

  async function toggleBranchStatus(branch: OwnerBranchItem) {
    const nextStatus = branch.status === "active" ? "inactive" : "active";
    const res = await fetch("/api/owner/branches", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: branch.id, status: nextStatus }),
    });
    if (res.ok) {
      await refreshBranches();
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <Building2 className="h-5 w-5 text-blue-600" />
            Restaurant Branches ({branches.length}
            {maxBranches ? ` / ${maxBranches}` : " • Unlimited"})
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Active Subscription: <strong className="text-slate-800">{planName}</strong>
          </p>
        </div>

        {canAddBranches ? (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 sm:text-sm"
          >
            <Plus className="h-4 w-4" />
            {showForm ? "Close Form" : "Open New Branch"}
          </button>
        ) : (
          <Link
            href="/#pricing"
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-white hover:bg-amber-600 sm:text-sm"
          >
            <Lock className="h-4 w-4" />
            Upgrade to Enterprise for Multi-Branch
          </Link>
        )}
      </div>

      {!canAddBranches && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-semibold">
              <Sparkles className="h-4 w-4 text-amber-600" />
              Your {planName} supports 1 Restaurant Branch. Upgrade to Enterprise Plan to open &amp; manage multiple branches from one dashboard.
            </div>
            <Link
              href="/owner/support"
              className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
            >
              Request Enterprise Upgrade
            </Link>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700">
          {success}
        </div>
      )}

      {showForm && canAddBranches && (
        <form
          onSubmit={handleCreateBranch}
          className="rounded-2xl border border-blue-200 bg-white p-6 shadow-xs space-y-4"
        >
          <h3 className="text-base font-black text-slate-900">
            Add New Restaurant Branch
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Branch Name *
              </label>
              <input
                type="text"
                required
                value={branchName}
                onChange={(e) => setBranchName(e.target.value)}
                placeholder="e.g., Vesu Branch / City Light Outlet"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                City
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g., Surat"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Full Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Shop / Street / Landmark"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Branch Phone / WhatsApp
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 ..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Branch Manager Name
              </label>
              <input
                type="text"
                value={managerName}
                onChange={(e) => setManagerName(e.target.value)}
                placeholder="Manager full name"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                Opening Hours
              </label>
              <input
                type="text"
                value={openingHours}
                onChange={(e) => setOpeningHours(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Create Branch
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {branches.map((b) => (
          <div
            key={b.id}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black text-slate-900">
                    {b.branchName}
                  </h3>
                  {b.isPrimary && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-blue-700">
                      Main Branch
                    </span>
                  )}
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                      b.status === "active"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-500"
                    }`}
                  >
                    {b.status}
                  </span>
                </div>
                {b.branchCode && (
                  <p className="mt-0.5 font-mono text-[11px] font-bold text-slate-400">
                    Code: {b.branchCode}
                  </p>
                )}
              </div>

              {canAddBranches && !b.isPrimary && (
                <button
                  type="button"
                  onClick={() => toggleBranchStatus(b)}
                  className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  {b.status === "active" ? "Pause" : "Activate"}
                </button>
              )}
            </div>

            <div className="mt-4 space-y-1.5 text-xs text-slate-600">
              {(b.address || b.city) && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {[b.address, b.city, b.stateProvince].filter(Boolean).join(", ")}
                </p>
              )}
              {b.contactPhone && (
                <p className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {b.contactPhone}
                </p>
              )}
              {b.managerName && (
                <p className="flex items-center gap-2">
                  <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  Manager: {b.managerName}
                </p>
              )}
              {b.openingHours && (
                <p className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {b.openingHours}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
