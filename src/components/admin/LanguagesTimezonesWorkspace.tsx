"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  GitBranch,
  Languages,
  Save,
} from "lucide-react";

const COMMON_IANA_TIMEZONES = [
  "UTC",
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Riyadh",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Asia/Shanghai",
  "Europe/London",
  "Europe/Berlin",
  "Europe/Paris",
  "Europe/Moscow",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "America/Toronto",
  "America/Sao_Paulo",
  "Australia/Sydney",
  "Africa/Johannesburg",
];

function formatInTimezone(tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      dateStyle: "medium",
      timeStyle: "medium",
      timeZoneName: "short",
    }).format(new Date());
  } catch {
    return tz;
  }
}

export function LanguagesTimezonesWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [languages, setLanguages] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [branches, setBranches] = useState<any[]>([]);
  const [adminTz, setAdminTz] = useState("Asia/Kolkata");
  const [adminLang, setAdminLang] = useState("en");
  const [adminRtl, setAdminRtl] = useState(false);
  const [tick, setTick] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    const res = await fetch("/api/admin/languages-timezones", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const d = await res.json();
    setLanguages(d.languages || []);
    setBranches(d.branches || []);
    if (d.adminLocale) {
      setAdminTz(d.adminLocale.timezone || "Asia/Kolkata");
      setAdminLang(d.adminLocale.language || "en");
      setAdminRtl(Boolean(d.adminLocale.rtl));
    }
  }, []);

  useEffect(() => {
    loadAll();
    const id = setInterval(() => setTick((t) => t + 1), 10000);
    return () => clearInterval(id);
  }, [loadAll]);

  async function toggleLang(langCode: string, isEnabled: boolean) {
    await fetch("/api/admin/languages-timezones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "toggle_language", langCode, isEnabled }),
    });
    setLanguages((prev) =>
      prev.map((l) =>
        l.lang_code === langCode ? { ...l, is_enabled: isEnabled } : l
      )
    );
  }

  async function saveAdminPrefs() {
    const langObj = languages.find((l) => l.lang_code === adminLang);
    const isRtl = Boolean(langObj?.is_rtl);
    setAdminRtl(isRtl);
    const res = await fetch("/api/admin/languages-timezones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_admin_locale",
        timezone: adminTz,
        language: adminLang,
        rtl: isRtl,
      }),
    });
    if (res.ok) {
      setNotice(
        `Super Admin locale saved (${adminTz} • ${adminLang.toUpperCase()}${isRtl ? " • RTL" : ""}).`
      );
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async function saveBranch(b: any) {
    const res = await fetch("/api/admin/languages-timezones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_branch_global",
        branchId: b.id,
        timezone: b.timezone,
        managerName: b.manager_name,
        openingHours: b.opening_hours,
        status: b.status,
      }),
    });
    if (res.ok) {
      setNotice(`Branch ${b.branch_code} timezone & status updated!`);
    }
  }

  void tick;

  return (
    <div className="mx-auto max-w-7xl space-y-6" dir={adminRtl ? "rtl" : "ltr"}>
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Languages className="h-6 w-6 text-blue-600" />
          Multi-Language (RTL), UTC/DST Timezones &amp; Global Branches
        </h1>
        <p className="text-xs text-slate-500">
          All timestamps are stored in UTC and automatically rendered using
          IANA DST-aware timezones for every restaurant branch and admin view.
        </p>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {notice}
        </div>
      )}

      {/* ADMIN TIMEZONE & RTL PREVIEW */}
      <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 lg:grid-cols-3">
        <div>
          <label className="block text-xs font-bold text-slate-700">
            Super Admin Display Timezone (DST Aware)
          </label>
          <select
            value={adminTz}
            onChange={(e) => setAdminTz(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs font-bold"
          >
            {COMMON_IANA_TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700">
            Admin Preferred Language (Arabic triggers RTL)
          </label>
          <select
            value={adminLang}
            onChange={(e) => setAdminLang(e.target.value)}
            className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
          >
            {languages.map((l) => (
              <option key={l.lang_code} value={l.lang_code}>
                {l.lang_name} ({l.native_name}){l.is_rtl ? " [RTL]" : ""}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-col justify-between rounded-xl bg-slate-900 p-3 text-white">
          <div className="flex items-center justify-between text-[11px] text-cyan-300">
            <span className="flex items-center gap-1 font-bold">
              <Clock className="h-3.5 w-3.5" />
              Live Converted Clock
            </span>
            <button
              type="button"
              onClick={saveAdminPrefs}
              className="rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-extrabold text-white"
            >
              Save
            </button>
          </div>
          <p className="mt-1 font-mono text-xs font-bold">
            {formatInTimezone(adminTz)}
          </p>
        </div>
      </section>

      {/* 12+ INTERNATIONAL LANGUAGES */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="text-sm font-extrabold text-slate-900">
          Supported International Languages ({languages.length})
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {languages.map((l) => (
            <div
              key={l.lang_code}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
            >
              <div>
                <p className="font-extrabold text-slate-900">
                  {l.lang_name}{" "}
                  {l.is_rtl && (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] text-amber-900">
                      RTL
                    </span>
                  )}
                </p>
                <p className="text-slate-500">
                  {l.native_name} ({l.lang_code})
                </p>
              </div>
              <input
                type="checkbox"
                checked={l.is_enabled}
                onChange={(e) => toggleLang(l.lang_code, e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </div>
          ))}
        </div>
      </section>

      {/* GLOBAL MULTI-BRANCH MANAGEMENT */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <GitBranch className="h-4 w-4 text-blue-600" />
          Global Restaurant Branches &amp; Timezone Schedule ({branches.length})
        </h2>
        <div className="mt-3 space-y-2.5">
          {branches.map((b) => {
            const rest = Array.isArray(b.restaurants)
              ? b.restaurants[0]
              : b.restaurants;
            return (
              <div
                key={b.id}
                className="grid items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs sm:grid-cols-12"
              >
                <div className="sm:col-span-3">
                  <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
                    {b.branch_code}
                  </span>
                  <p className="mt-0.5 font-extrabold text-slate-900">
                    {b.branch_name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {rest?.name || "Restaurant"} ({rest?.restaurant_code})
                  </p>
                </div>

                <div className="sm:col-span-3">
                  <select
                    value={b.timezone}
                    onChange={(e) =>
                      setBranches((prev) =>
                        prev.map((x) =>
                          x.id === b.id ? { ...x, timezone: e.target.value } : x
                        )
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px]"
                  >
                    {COMMON_IANA_TIMEZONES.map((tz) => (
                      <option key={tz} value={tz}>
                        {tz}
                      </option>
                    ))}
                  </select>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                    Now: {formatInTimezone(b.timezone)}
                  </p>
                </div>

                <input
                  value={b.manager_name || ""}
                  onChange={(e) =>
                    setBranches((prev) =>
                      prev.map((x) =>
                        x.id === b.id ? { ...x, manager_name: e.target.value } : x
                      )
                    )
                  }
                  placeholder="Manager"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
                />

                <input
                  value={b.opening_hours || ""}
                  onChange={(e) =>
                    setBranches((prev) =>
                      prev.map((x) =>
                        x.id === b.id ? { ...x, opening_hours: e.target.value } : x
                      )
                    )
                  }
                  placeholder="Hours"
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 sm:col-span-2"
                />

                <div className="flex items-center gap-1.5 sm:col-span-2">
                  <select
                    value={b.status}
                    onChange={(e) =>
                      setBranches((prev) =>
                        prev.map((x) =>
                          x.id === b.id ? { ...x, status: e.target.value } : x
                        )
                      )
                    }
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="closed">Closed</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => saveBranch(b)}
                    className="rounded-lg bg-slate-900 p-2 text-white"
                    title="Save Branch"
                  >
                    <Save className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
