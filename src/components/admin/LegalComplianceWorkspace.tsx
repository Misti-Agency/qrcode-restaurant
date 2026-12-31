"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Scale, Save } from "lucide-react";

interface LegalDoc {
  slug: "privacy" | "terms" | "refund-policy" | "contact";
  title: string;
  version: string;
  content_markdown: string;
  is_published: boolean;
  updated_at: string;
}

export function LegalComplianceWorkspace() {
  const [docs, setDocs] = useState<LegalDoc[]>([]);
  const [activeSlug, setActiveSlug] = useState<string>("privacy");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/legal", { cache: "no-store" });
    if (!res.ok) return;
    const d = await res.json();
    setDocs(d.documents || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeDoc = docs.find((d) => d.slug === activeSlug);

  function patchActive(patch: Partial<LegalDoc>) {
    setDocs((prev) =>
      prev.map((d) => (d.slug === activeSlug ? { ...d, ...patch } : d))
    );
  }

  async function saveDoc(e: React.FormEvent) {
    e.preventDefault();
    if (!activeDoc) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/legal", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: activeDoc.slug,
          title: activeDoc.title,
          version: activeDoc.version,
          contentMarkdown: activeDoc.content_markdown,
          isPublished: activeDoc.is_published,
        }),
      });
      const data = await res.json();
      setNotice({
        type: res.ok ? "ok" : "err",
        text: res.ok
          ? `Published "${activeDoc.title}" (v${activeDoc.version})! Live at /legal/${activeDoc.slug}.`
          : data.error || "Could not save legal document.",
      });
      if (res.ok) await load();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-emerald-900">
          Razorpay &amp; Stripe Live KYC Ready
        </span>
        <h1 className="mt-1 flex items-center gap-2 text-2xl font-black text-slate-900">
          <Scale className="h-6 w-6 text-blue-600" />
          Legal &amp; Compliance Policy Publisher
        </h1>
        <p className="text-xs text-slate-500">
          Publicly hosted Privacy Policy, Terms of Service, Refund &amp;
          Cancellation Policy, and Contact page required for live payment
          gateway verification.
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
        {docs.map((d) => (
          <button
            key={d.slug}
            type="button"
            onClick={() => setActiveSlug(d.slug)}
            className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
              activeSlug === d.slug
                ? "bg-slate-900 text-white"
                : "border border-slate-200 bg-white text-slate-700"
            }`}
          >
            {d.title} (v{d.version})
          </button>
        ))}
      </div>

      {activeDoc && (
        <form
          onSubmit={saveDoc}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <a
              href={`/legal/${activeDoc.slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-600 hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open Public URL: /legal/{activeDoc.slug}
            </a>

            <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <input
                type="checkbox"
                checked={activeDoc.is_published}
                onChange={(e) => patchActive({ is_published: e.target.checked })}
                className="h-4 w-4 accent-emerald-600"
              />
              Published Publicly
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700">
                Document Title
              </label>
              <input
                required
                value={activeDoc.title}
                onChange={(e) => patchActive({ title: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Version
              </label>
              <input
                required
                value={activeDoc.version}
                onChange={(e) => patchActive({ version: e.target.value })}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700">
              Policy Content (Supports `## Headings` and `- Bullet points`)
            </label>
            <textarea
              required
              rows={14}
              value={activeDoc.content_markdown}
              onChange={(e) => patchActive({ content_markdown: e.target.value })}
              className="mt-1 w-full rounded-xl border border-slate-300 p-3 font-mono text-xs"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Publishing..." : "Save & Publish Legal Document"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
