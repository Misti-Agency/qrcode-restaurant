"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Save, ShieldCheck, User } from "lucide-react";

export function AdminProfileWorkspace() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [profile, setProfile] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [fullName, setFullName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/profile", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) {
          setProfile(d.profile);
          setFullName(d.profile.fullName || "");
        }
        setRecentActivity(d.recentActivity || []);
      })
      .catch(() => {});
  }, []);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, newPassword }),
      });
      const d = await res.json();
      setNotice({
        type: res.ok ? "ok" : "err",
        text: res.ok
          ? newPassword
            ? "Admin profile and password updated securely!"
            : "Admin profile updated!"
          : d.error || "Could not update profile.",
      });
      if (res.ok) setNewPassword("");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <User className="h-6 w-6 text-blue-600" />
          Admin Profile &amp; Account Security
        </h1>
        <p className="text-xs text-slate-500">
          Manage your Misti Agency admin identity, password rotation, and
          personal audit activity.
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

      {profile && (
        <div className="grid gap-5 lg:grid-cols-3">
          <form
            onSubmit={saveProfile}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-3 py-1 font-mono text-[10px] font-extrabold uppercase text-cyan-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                {profile.roleCode.replace(/_/g, " ")}
              </span>
              <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[10px] font-extrabold text-blue-900">
                Region: {profile.regionScope}
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Full Name *
                </label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Login Email
                </label>
                <input
                  disabled
                  value={profile.email}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 font-mono text-sm text-slate-600"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="flex items-center gap-1 text-xs font-bold text-slate-700">
                  <KeyRound className="h-3.5 w-3.5 text-blue-600" />
                  Rotate Password (Optional — min 10 characters)
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Leave blank to keep current password"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white"
              >
                <Save className="h-4 w-4" />
                {saving ? "Updating..." : "Update Profile"}
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
            <h2 className="text-sm font-extrabold text-slate-900">
              Your Recent Audit Activity
            </h2>
            <div className="mt-3 divide-y divide-slate-100">
              {recentActivity.length === 0 ? (
                <p className="text-slate-500">No actions recorded yet.</p>
              ) : (
                recentActivity.map((a) => (
                  <div key={a.id} className="py-2">
                    <p className="font-mono font-bold text-slate-900">{a.action}</p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(a.created_at).toLocaleString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
