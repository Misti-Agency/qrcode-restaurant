"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Save, Settings } from "lucide-react";

export function GeneralSettingsWorkspace() {
  const [form, setForm] = useState({
    companyName: "Misti Agency",
    productName: "Misti Orders",
    supportEmail: "agencymisti@gmail.com",
    supportPhone: "",
    supportWhatsapp: "",
    registeredAddress: "Surat, Gujarat, India",
    websiteUrl: "",
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/settings", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.profile) setForm((prev) => ({ ...prev, ...d.profile }));
      })
      .catch(() => {});
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      setNotice({
        type: res.ok ? "ok" : "err",
        text: res.ok
          ? "General platform settings updated! Reflected on public Legal & Contact pages."
          : d.error || "Could not save settings.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Settings className="h-6 w-6 text-blue-600" />
          General Platform Settings
        </h1>
        <p className="text-xs text-slate-500">
          Official Misti Agency company details displayed across invoices,
          support emails, and public legal/merchant verification pages.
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

      <form
        onSubmit={save}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Company Legal Name *
            </label>
            <input
              required
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              SaaS Product Name *
            </label>
            <input
              required
              value={form.productName}
              onChange={(e) => setForm({ ...form, productName: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Official Support Email *
            </label>
            <input
              required
              type="email"
              value={form.supportEmail}
              onChange={(e) => setForm({ ...form, supportEmail: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Support Phone
            </label>
            <input
              value={form.supportPhone}
              onChange={(e) => setForm({ ...form, supportPhone: e.target.value })}
              placeholder="+91 ..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              WhatsApp Business Number
            </label>
            <input
              value={form.supportWhatsapp}
              onChange={(e) =>
                setForm({ ...form, supportWhatsapp: e.target.value })
              }
              placeholder="+91 ..."
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700">
              Official Website URL
            </label>
            <input
              value={form.websiteUrl}
              onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
              placeholder="https://mistiagency.com"
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-700">
              Registered Business Address
            </label>
            <input
              value={form.registeredAddress}
              onChange={(e) =>
                setForm({ ...form, registeredAddress: e.target.value })
              }
              className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "Saving..." : "Save General Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
