"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileClock,
  Rocket,
  Save,
} from "lucide-react";
import { COUNTRY_LOCALE_PRESETS } from "@/lib/billing/countryPresets";

const STEPS = [
  "1. Business Info",
  "2. Owner & Contact",
  "3. Country & Currency",
  "4. Primary Branch",
  "5. Subscription",
  "6. Tax & Legal",
  "7. Payment Gateway",
  "8. Review & Activate",
];

interface DraftSummary {
  id: string;
  draft_name: string | null;
  current_step: number;
  payload: Record<string, unknown>;
  updated_at: string;
}

export function AddRestaurantWizard() {
  const [step, setStep] = useState(1);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftSummary[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdResult, setCreatedResult] = useState<{
    restaurantId: string;
    restaurantCode: string;
    branchCode: string;
    ownerUsername: string;
    passwordSetupLink: string | null;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [form, setForm] = useState({
    name: "",
    legalBusinessName: "",
    slug: "",
    businessType: "restaurant",
    categoryDescription: "",
    websiteUrl: "",
    registrationNumber: "",
    establishmentYear: "",
    instagramUrl: "",
    ownerFullName: "",
    ownerDesignation: "Owner",
    ownerUsername: "",
    ownerEmail: "",
    countryCallingCode: "+91",
    ownerMobile: "",
    ownerWhatsapp: "",
    preferredContactMethod: "whatsapp",
    preferredLanguage: "en",
    countryCode: "IN",
    stateProvince: "",
    city: "",
    address: "",
    postalCode: "",
    currencyCode: "INR",
    currencySymbol: "₹",
    timezone: "Asia/Kolkata",
    primaryBranchName: "Main Branch",
    branchManagerName: "",
    branchPhone: "",
    openingHours: "10:00 AM - 11:00 PM",
    planCode: "free_trial",
    planName: "Free Trial (14 Days)",
    billingCurrency: "INR",
    planPrice: "0",
    trialDays: "14",
    gstEnabled: true,
    taxLabel: "GST",
    taxIdLabel: "GSTIN",
    taxPercent: "5",
    serviceChargePercent: "0",
    taxRegistrationNumber: "",
    paymentGateway: "none",
    gatewayMode: "test",
    gatewayKeyId: "",
    gatewayKeySecret: "",
    upiId: "",
    initialStatus: "active",
  });

  useEffect(() => {
    fetch("/api/admin/restaurants/drafts")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.drafts)) setDrafts(d.drafts);
      })
      .catch(() => {});
  }, []);

  function update<K extends keyof typeof form>(key: K, val: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: val }));
  }

  function selectCountry(code: string) {
    const p =
      COUNTRY_LOCALE_PRESETS.find((c) => c.countryCode === code) ||
      COUNTRY_LOCALE_PRESETS[0];
    setForm((prev) => ({
      ...prev,
      countryCode: p.countryCode,
      currencyCode: p.currencyCode,
      currencySymbol: p.currencySymbol,
      timezone: p.timezone,
      taxLabel: p.taxLabel,
      taxIdLabel: p.taxIdLabel,
      taxPercent: String(p.defaultTaxPercent),
      billingCurrency: p.currencyCode,
    }));
  }

  async function saveDraft() {
    setSavingDraft(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/restaurants/drafts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          draftId,
          draftName: form.name || "Untitled Restaurant Draft",
          currentStep: step,
          payload: form,
        }),
      });
      const data = await res.json();
      if (res.ok && data.draft?.id) {
        setDraftId(data.draft.id);
      }
    } finally {
      setSavingDraft(false);
    }
  }

  function resumeDraft(d: DraftSummary) {
    setDraftId(d.id);
    setStep(d.current_step || 1);
    setForm((prev) => ({ ...prev, ...(d.payload as typeof prev) }));
  }

  async function handleActivate() {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/restaurants/wizard", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          establishmentYear: form.establishmentYear
            ? Number(form.establishmentYear)
            : null,
          planPrice: Number(form.planPrice) || 0,
          trialDays: Number(form.trialDays) || 14,
          taxPercent: Number(form.taxPercent) || 0,
          serviceChargePercent: Number(form.serviceChargePercent) || 0,
          draftId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not create restaurant.");
      } else {
        setCreatedResult({
          restaurantId: data.restaurant.id,
          restaurantCode: data.restaurant.restaurant_code,
          branchCode: data.branch?.branch_code || "MST-BR-000001",
          ownerUsername: data.ownerUsername,
          passwordSetupLink: data.passwordSetupLink,
        });
      }
    } catch {
      setError("Network error creating restaurant.");
    } finally {
      setSubmitting(false);
    }
  }

  if (createdResult) {
    return (
      <div className="mx-auto max-w-2xl space-y-5 rounded-3xl border-2 border-emerald-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>
        <h1 className="text-2xl font-black text-slate-900">
          Restaurant Registered &amp; Activated!
        </h1>
        <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-left text-xs sm:grid-cols-3">
          <div>
            <p className="font-bold text-slate-500">Permanent ID</p>
            <p className="mt-0.5 font-mono text-sm font-black text-slate-900">
              {createdResult.restaurantCode}
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-500">Primary Branch</p>
            <p className="mt-0.5 font-mono text-sm font-black text-slate-900">
              {createdResult.branchCode}
            </p>
          </div>
          <div>
            <p className="font-bold text-slate-500">Owner Login ID</p>
            <p className="mt-0.5 font-mono text-sm font-black text-blue-700">
              {createdResult.ownerUsername}
            </p>
          </div>
        </div>

        {createdResult.passwordSetupLink && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-left">
            <p className="text-xs font-extrabold text-blue-950">
              One-Time Secure Password Setup Link (Share with Owner)
            </p>
            <div className="mt-2 flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg bg-white px-2.5 py-2 font-mono text-[11px]">
                {createdResult.passwordSetupLink}
              </code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdResult.passwordSetupLink!);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1 rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-center gap-3 pt-2">
          <Link
            href={`/admin/restaurants/${createdResult.restaurantId}`}
            className="rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-extrabold text-white"
          >
            Open Restaurant Profile
          </Link>
          <Link
            href="/admin/restaurants"
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700"
          >
            All Restaurants
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900">
            8-Step Restaurant Registration Wizard
          </h1>
          <p className="text-xs text-slate-500">
            Onboard global restaurants with permanent ID, branch, currency,
            subscription, and direct BYOK gateway.
          </p>
        </div>

        <button
          type="button"
          disabled={savingDraft}
          onClick={saveDraft}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Save className="h-3.5 w-3.5" />
          {savingDraft ? "Saving Draft..." : draftId ? "Update Draft" : "Save Draft"}
        </button>
      </div>

      {/* SAVED DRAFTS BAR */}
      {drafts.length > 0 && !draftId && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-950">
            <FileClock className="h-4 w-4 text-amber-700" />
            Resume Incomplete Registration Drafts ({drafts.length})
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {drafts.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => resumeDraft(d)}
                className="rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-amber-100"
              >
                {d.draft_name || "Draft"} (Step {d.current_step}/8)
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STEP PROGRESS PILLS */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
        {STEPS.map((label, idx) => {
          const num = idx + 1;
          const active = step === num;
          const done = step > num;
          return (
            <button
              key={label}
              type="button"
              onClick={() => setStep(num)}
              className={`rounded-xl px-2 py-2 text-[11px] font-extrabold transition ${
                active
                  ? "bg-blue-600 text-white"
                  : done
                    ? "bg-emerald-100 text-emerald-900"
                    : "border border-slate-200 bg-white text-slate-500"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          {error}
        </div>
      )}

      {/* WIZARD CARD */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Restaurant Name *
              </label>
              <input
                value={form.name}
                onChange={(e) => {
                  const v = e.target.value;
                  update("name", v);
                  if (!form.slug) {
                    update(
                      "slug",
                      v
                        .toLowerCase()
                        .replace(/[^a-z0-9]+/g, "-")
                        .replace(/^-|-$/g, "")
                    );
                  }
                }}
                placeholder="e.g., Royal Spice Kitchen"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                URL Slug (QR Namespace) *
              </label>
              <input
                value={form.slug}
                onChange={(e) => update("slug", e.target.value.toLowerCase())}
                placeholder="royal-spice-kitchen"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Legal Business Name
              </label>
              <input
                value={form.legalBusinessName}
                onChange={(e) => update("legalBusinessName", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Business Type
              </label>
              <select
                value={form.businessType}
                onChange={(e) => update("businessType", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="restaurant">Restaurant</option>
                <option value="cafe">Cafe</option>
                <option value="fast_food">Fast Food</option>
                <option value="bakery">Bakery</option>
                <option value="fine_dining">Fine Dining</option>
                <option value="cloud_kitchen">Cloud Kitchen</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Business Registration No.
              </label>
              <input
                value={form.registrationNumber}
                onChange={(e) => update("registrationNumber", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Establishment Year
              </label>
              <input
                type="number"
                value={form.establishmentYear}
                onChange={(e) => update("establishmentYear", e.target.value)}
                placeholder="2025"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Owner Full Name *
              </label>
              <input
                value={form.ownerFullName}
                onChange={(e) => update("ownerFullName", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Owner Login Username (Permanent &amp; Unique) *
              </label>
              <input
                value={form.ownerUsername}
                onChange={(e) => update("ownerUsername", e.target.value)}
                placeholder="e.g., rajesh.spice"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Owner Email (Recommended for Activation Link)
              </label>
              <input
                type="email"
                value={form.ownerEmail}
                onChange={(e) => update("ownerEmail", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Mobile &amp; WhatsApp Number
              </label>
              <div className="mt-1 flex gap-2">
                <input
                  value={form.countryCallingCode}
                  onChange={(e) => update("countryCallingCode", e.target.value)}
                  className="w-20 rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
                <input
                  value={form.ownerMobile}
                  onChange={(e) => {
                    update("ownerMobile", e.target.value);
                    if (!form.ownerWhatsapp) update("ownerWhatsapp", e.target.value);
                  }}
                  placeholder="9876543210"
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700">
                Country Preset (Auto-fills Currency, Tax Label &amp; Timezone)
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {COUNTRY_LOCALE_PRESETS.map((p) => (
                  <button
                    key={p.countryCode}
                    type="button"
                    onClick={() => selectCountry(p.countryCode)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-bold ${
                      form.countryCode === p.countryCode
                        ? "bg-blue-600 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {p.countryName} ({p.currencySymbol.trim()})
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Currency Code &amp; Symbol
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  value={form.currencyCode}
                  onChange={(e) => update("currencyCode", e.target.value.toUpperCase())}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                <input
                  value={form.currencySymbol}
                  onChange={(e) => update("currencySymbol", e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Timezone
              </label>
              <input
                value={form.timezone}
                onChange={(e) => update("timezone", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                City / State
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  placeholder="City"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  value={form.stateProvince}
                  onChange={(e) => update("stateProvince", e.target.value)}
                  placeholder="State"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold text-slate-700">
                Full Address
              </label>
              <input
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Primary Branch Name *
              </label>
              <input
                value={form.primaryBranchName}
                onChange={(e) => update("primaryBranchName", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Branch Manager Name
              </label>
              <input
                value={form.branchManagerName}
                onChange={(e) => update("branchManagerName", e.target.value)}
                placeholder={form.ownerFullName || "Manager Name"}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Branch Phone
              </label>
              <input
                value={form.branchPhone}
                onChange={(e) => update("branchPhone", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Opening Hours
              </label>
              <input
                value={form.openingHours}
                onChange={(e) => update("openingHours", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        )}

        {step === 5 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Misti Agency SaaS Plan
              </label>
              <select
                value={form.planCode}
                onChange={(e) => update("planCode", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              >
                <option value="free_trial">Free Trial</option>
                <option value="monthly">Monthly Subscription</option>
                <option value="yearly">Yearly Subscription</option>
                <option value="custom">Custom Enterprise Plan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Plan Display Name
              </label>
              <input
                value={form.planName}
                onChange={(e) => update("planName", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Subscription Billing Currency
              </label>
              <input
                value={form.billingCurrency}
                onChange={(e) => update("billingCurrency", e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Subscription Fee ({form.billingCurrency})
              </label>
              <input
                type="number"
                min={0}
                value={form.planPrice}
                onChange={(e) => update("planPrice", e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold">
              <input
                type="checkbox"
                checked={form.gstEnabled}
                onChange={(e) => update("gstEnabled", e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
              Enable {form.taxLabel} on Food Bills
            </label>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Tax Label &amp; %
              </label>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  value={form.taxLabel}
                  onChange={(e) => update("taxLabel", e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
                <input
                  type="number"
                  step="0.25"
                  value={form.taxPercent}
                  onChange={(e) => update("taxPercent", e.target.value)}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                {form.taxIdLabel} (Optional)
              </label>
              <input
                value={form.taxRegistrationNumber}
                onChange={(e) => update("taxRegistrationNumber", e.target.value.toUpperCase())}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <p className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">
              Restaurant food-order payments go <strong>100% directly</strong>{" "}
              to the restaurant&apos;s own connected gateway account. You can
              leave keys blank now and let the Owner connect them later inside
              their dashboard.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Direct Payment Gateway Provider
                </label>
                <select
                  value={form.paymentGateway}
                  onChange={(e) => update("paymentGateway", e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                >
                  <option value="none">Pending / Counter Only</option>
                  <option value="razorpay">Razorpay (India)</option>
                  <option value="stripe">Stripe (Global)</option>
                  <option value="paypal">PayPal (Global)</option>
                  <option value="adyen">Adyen (Enterprise)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Cafe UPI ID (Optional — India)
                </label>
                <input
                  value={form.upiId}
                  onChange={(e) => update("upiId", e.target.value)}
                  placeholder="cafe@okaxis"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
              {form.paymentGateway !== "none" && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Public Key / Key ID (Optional now)
                    </label>
                    <input
                      value={form.gatewayKeyId}
                      onChange={(e) => update("gatewayKeyId", e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700">
                      Secret Key (AES-256 Encrypted)
                    </label>
                    <input
                      type="password"
                      value={form.gatewayKeySecret}
                      onChange={(e) => update("gatewayKeySecret", e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900">
              Review &amp; Activate Restaurant
            </h3>
            <div className="grid gap-3 rounded-2xl bg-slate-50 p-4 text-xs sm:grid-cols-2">
              <p><strong>Business:</strong> {form.name || "-"} (/r/{form.slug || "-"})</p>
              <p><strong>Owner:</strong> {form.ownerFullName || "-"} ({form.ownerUsername || "-"})</p>
              <p><strong>Region:</strong> {form.countryCode} &bull; {form.currencyCode} ({form.currencySymbol}) &bull; {form.timezone}</p>
              <p><strong>Primary Branch:</strong> {form.primaryBranchName}</p>
              <p><strong>Subscription:</strong> {form.planName} ({form.billingCurrency} {form.planPrice})</p>
              <p><strong>Tax &amp; Gateway:</strong> {form.taxLabel} {form.taxPercent}% &bull; Gateway: {form.paymentGateway.toUpperCase()}</p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">
                Initial Account Status
              </label>
              <select
                value={form.initialStatus}
                onChange={(e) => update("initialStatus", e.target.value)}
                className="mt-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="active">Activate Immediately (Active)</option>
                <option value="trial">Activate as Free Trial (Trial)</option>
                <option value="pending_approval">Keep as Pending Approval</option>
              </select>
            </div>
          </div>
        )}

        {/* FOOTER NAVIGATION */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={step === 1}
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Previous
          </button>

          {step < 8 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(8, s + 1))}
              className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-5 py-2 text-xs font-extrabold text-white"
            >
              Next Step
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={handleActivate}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-blue-700 disabled:opacity-50"
            >
              <Rocket className="h-4 w-4" />
              {submitting ? "Creating Restaurant..." : "Register & Activate Now"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
