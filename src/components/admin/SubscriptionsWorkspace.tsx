"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Archive,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Gift,
  Globe2,
  Layers,
  Plus,
  Receipt,
  Save,
  Star,
  Tag,
} from "lucide-react";
import { downloadMistiSubscriptionInvoicePdf } from "@/lib/billing/subscriptionInvoicePdf";

const SUPPORTED_COUNTRIES = [
  { code: "IN", name: "India", defaultCurrency: "INR" },
  { code: "US", name: "USA", defaultCurrency: "USD" },
  { code: "GB", name: "UK", defaultCurrency: "GBP" },
  { code: "RU", name: "Russia", defaultCurrency: "RUB" },
  { code: "AE", name: "UAE", defaultCurrency: "AED" },
  { code: "CA", name: "Canada", defaultCurrency: "CAD" },
  { code: "AU", name: "Australia", defaultCurrency: "AUD" },
] as const;

interface CountryPriceRow {
  currency: string;
  monthlyMajor: string;
  yearlyMajor: string;
  isCustom: boolean;
}

export function SubscriptionsWorkspace() {
  const [tab, setTab] = useState<
    "plans" | "trial_offer" | "subscriptions" | "invoices"
  >("plans");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [plans, setPlans] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [planStats, setPlanStats] = useState<Record<string, any>>({});
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [coupons, setCoupons] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [couponUsage, setCouponUsage] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [payments, setPayments] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [restaurants, setRestaurants] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [priceHistory, setPriceHistory] = useState<any[]>([]);
  const [trialPolicy, setTrialPolicy] = useState({
    enabled: true,
    trialDays: 14,
    trialPlanCode: "growth",
    creditCardRequired: false,
    autoChargeAfterExpiry: false,
    eligibility: "new_restaurants_only" as
      | "new_restaurants_only"
      | "all_eligible"
      | "manual_only",
  });

  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  // Plan Editor Modal/Panel State
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editCycle, setEditCycle] = useState<"hybrid" | "custom" | "monthly" | "yearly">("hybrid");
  const [editBaseCurr, setEditBaseCurr] = useState("INR");
  const [editMonthly, setEditMonthly] = useState("699");
  const [editYearly, setEditYearly] = useState("6990");
  const [editMaxBranches, setEditMaxBranches] = useState("1");
  const [editMaxTables, setEditMaxTables] = useState("15");
  const [editMaxStaff, setEditMaxStaff] = useState("1");
  const [editPopular, setEditPopular] = useState(false);
  const [editPublic, setEditPublic] = useState(true);
  const [editCustom, setEditCustom] = useState(false);
  const [editActive, setEditActive] = useState(true);
  const [editArchived, setEditArchived] = useState(false);
  const [editOrder, setEditOrder] = useState("5");
  const [editFeaturesText, setEditFeaturesText] = useState("");
  const [editReason, setEditReason] = useState("");
  const [countryPricingState, setCountryPricingState] = useState<
    Record<string, CountryPriceRow>
  >({});

  // Assign Restaurant Subscription State
  const [assignRestId, setAssignRestId] = useState("");
  const [assignPlanId, setAssignPlanId] = useState("");
  const [assignCycle, setAssignCycle] = useState<"trial" | "monthly" | "yearly" | "custom">("yearly");
  const [assignEvent, setAssignEvent] = useState("upgraded");
  const [assignCurrency, setAssignCurrency] = useState("INR");
  const [assignPrice, setAssignPrice] = useState("14990");
  const [assignCoupon, setAssignCoupon] = useState("LAUNCH20");
  const [assignDays, setAssignDays] = useState("365");
  const [recordInvoice, setRecordInvoice] = useState(true);
  const [taxPercent, setTaxPercent] = useState("18");
  const [gatewayRef, setGatewayRef] = useState("");

  // New Coupon Form
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponCampaign, setNewCouponCampaign] = useState("");
  const [newCouponType, setNewCouponType] = useState<"percent" | "fixed">("percent");
  const [newCouponVal, setNewCouponVal] = useState("20");
  const [newCouponCycle, setNewCouponCycle] = useState<"any" | "monthly" | "yearly">("yearly");
  const [newCouponMax, setNewCouponMax] = useState("20");

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/subscriptions/plans", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const d = await res.json();
    setPlans(d.plans || []);
    setPlanStats(d.planStats || {});
    setCoupons(d.coupons || []);
    setCouponUsage(d.couponUsage || []);
    setSubscriptions(d.subscriptions || []);
    setPayments(d.payments || []);
    setRestaurants(d.restaurants || []);
    setPriceHistory(d.priceHistory || []);
    if (d.trialPolicy) setTrialPolicy(d.trialPolicy);

    if (!assignRestId && d.restaurants?.[0]?.id) setAssignRestId(d.restaurants[0].id);
    const activePlans = (d.plans || []).filter(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (p: any) => p.is_active && !p.is_archived
    );
    if (!assignPlanId && activePlans.length > 0) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const growth = activePlans.find((p: any) => p.plan_code === "growth") || activePlans[0];
      setAssignPlanId(growth.id);
    }
  }, [assignPlanId, assignRestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  function openPlanEditor(plan?: any) {
    if (plan) {
      setEditingPlanId(plan.id);
      setEditCode(plan.plan_code);
      setEditName(plan.name);
      setEditDesc(plan.description || "");
      setEditCycle(plan.billing_cycle === "custom" ? "custom" : "hybrid");
      setEditBaseCurr(plan.base_currency || "INR");
      setEditMonthly(String((plan.monthly_price_minor ?? plan.base_price_minor ?? 0) / 100));
      setEditYearly(
        plan.yearly_price_minor !== null && plan.yearly_price_minor !== undefined
          ? String(plan.yearly_price_minor / 100)
          : ""
      );
      setEditMaxBranches(plan.max_branches ? String(plan.max_branches) : "");
      setEditMaxTables(plan.max_tables ? String(plan.max_tables) : "");
      setEditMaxStaff(plan.max_staff ? String(plan.max_staff) : "");
      setEditPopular(Boolean(plan.is_most_popular));
      setEditPublic(plan.is_publicly_visible !== false);
      setEditCustom(Boolean(plan.is_custom_pricing));
      setEditActive(Boolean(plan.is_active));
      setEditArchived(Boolean(plan.is_archived));
      setEditOrder(String(plan.display_order || 1));
      setEditFeaturesText(
        Array.isArray(plan.features) ? plan.features.join("\n") : ""
      );

      const cp: Record<string, CountryPriceRow> = {};
      const existingMap = (plan.country_pricing || {}) as Record<
        string,
        { currency: string; monthly_minor?: number; yearly_minor?: number | null; is_custom?: boolean }
      >;
      for (const c of SUPPORTED_COUNTRIES) {
        const entry = existingMap[c.code];
        cp[c.code] = {
          currency: entry?.currency || c.defaultCurrency,
          monthlyMajor:
            entry?.monthly_minor !== undefined
              ? String(entry.monthly_minor / 100)
              : "0",
          yearlyMajor:
            entry?.yearly_minor !== null && entry?.yearly_minor !== undefined
              ? String(entry.yearly_minor / 100)
              : "",
          isCustom: Boolean(entry?.is_custom),
        };
      }
      setCountryPricingState(cp);
    } else {
      setEditingPlanId(null);
      setEditCode("");
      setEditName("");
      setEditDesc("");
      setEditCycle("hybrid");
      setEditBaseCurr("INR");
      setEditMonthly("999");
      setEditYearly("9990");
      setEditMaxBranches("1");
      setEditMaxTables("");
      setEditMaxStaff("");
      setEditPopular(false);
      setEditPublic(true);
      setEditCustom(false);
      setEditActive(true);
      setEditArchived(false);
      setEditOrder("5");
      setEditFeaturesText("1 Restaurant Branch\nUnlimited Tables / QR Codes");
      const cp: Record<string, CountryPriceRow> = {};
      for (const c of SUPPORTED_COUNTRIES) {
        cp[c.code] = {
          currency: c.defaultCurrency,
          monthlyMajor: "0",
          yearlyMajor: "",
          isCustom: false,
        };
      }
      setCountryPricingState(cp);
    }
    setEditReason("");
    setShowEditor(true);
  }

  async function savePlan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const formattedCountryPricing: Record<
        string,
        { currency: string; monthly_minor: number; yearly_minor: number | null; is_custom: boolean }
      > = {};
      for (const [code, row] of Object.entries(countryPricingState)) {
        formattedCountryPricing[code] = {
          currency: row.currency.toUpperCase(),
          monthly_minor: Math.round((Number(row.monthlyMajor) || 0) * 100),
          yearly_minor:
            row.yearlyMajor.trim() !== ""
              ? Math.round((Number(row.yearlyMajor) || 0) * 100)
              : null,
          is_custom: row.isCustom,
        };
      }

      const res = await fetch("/api/admin/subscriptions/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "upsert_plan",
          id: editingPlanId || undefined,
          planCode: editCode,
          name: editName,
          description: editDesc,
          billingCycle: editCycle,
          baseCurrency: editBaseCurr,
          monthlyPriceMajor: Number(editMonthly) || 0,
          yearlyPriceMajor: editYearly.trim() !== "" ? Number(editYearly) : null,
          countryPricing: formattedCountryPricing,
          maxBranches: editMaxBranches.trim() ? Number(editMaxBranches) : null,
          maxTables: editMaxTables.trim() ? Number(editMaxTables) : null,
          maxStaff: editMaxStaff.trim() ? Number(editMaxStaff) : null,
          isMostPopular: editPopular,
          isPubliclyVisible: editPublic,
          isCustomPricing: editCustom,
          isActive: editActive,
          isArchived: editArchived,
          displayOrder: Number(editOrder) || 1,
          features: editFeaturesText
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
          changeReason: editReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save plan." });
      } else {
        setNotice({
          type: "ok",
          text: `Plan "${editName}" saved in DB & logged in pricing history! Existing paid invoices remain untouched.`,
        });
        setShowEditor(false);
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function saveTrialPolicy(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/subscriptions/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_trial_policy", ...trialPolicy }),
      });
      const data = await res.json();
      setNotice({
        type: res.ok ? "ok" : "err",
        text: res.ok
          ? `Free Trial policy updated (${trialPolicy.trialDays} days on ${trialPolicy.trialPlanCode.toUpperCase()} plan, no auto-charge)!`
          : data.error || "Could not update trial policy.",
      });
    } finally {
      setBusy(false);
    }
  }

  function autoFillAssignPrice(planId: string, cycle: "trial" | "monthly" | "yearly" | "custom", restId: string) {
    const plan = plans.find((p) => p.id === planId);
    const rest = restaurants.find((r) => r.id === restId);
    if (!plan) return;
    if (cycle === "trial") {
      setAssignPrice("0");
      setAssignDays(String(trialPolicy.trialDays || 14));
      setRecordInvoice(false);
      return;
    }
    const cc = (rest?.country_code || "IN").toUpperCase();
    const cp = plan.country_pricing?.[cc] || plan.country_pricing?.["IN"];
    const curr = cp?.currency || plan.base_currency || "INR";
    setAssignCurrency(curr);

    if (cycle === "yearly") {
      const yrMinor = cp?.yearly_minor ?? plan.yearly_price_minor ?? 0;
      setAssignPrice(String(yrMinor / 100));
      setAssignDays("365");
    } else {
      const moMinor = cp?.monthly_minor ?? plan.monthly_price_minor ?? 0;
      setAssignPrice(String(moMinor / 100));
      setAssignDays("30");
    }
  }

  async function handleAssign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/subscriptions/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: assignRestId,
          planId: assignPlanId,
          selectedCycle: assignCycle,
          eventType: assignEvent,
          billingCurrency: assignCurrency,
          customPriceMajor: Number(assignPrice) || 0,
          couponCode: assignCoupon.trim() || null,
          periodDays: Number(assignDays) || 30,
          recordPaidInvoiceNow: recordInvoice,
          taxPercent: Number(taxPercent) || 0,
          gatewayReference: gatewayRef.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not assign plan." });
      } else {
        setNotice({
          type: "ok",
          text: data.payment
            ? `Subscription updated & Misti Agency Invoice ${data.payment.invoice_number} recorded!`
            : "Restaurant subscription updated (immutable agreement snapshot saved)!",
        });
        setGatewayRef("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/subscriptions/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newCouponCode.toUpperCase(),
          campaignName: newCouponCampaign || newCouponCode.toUpperCase(),
          discountType: newCouponType,
          discountValue: Number(newCouponVal) || 10,
          appliesToCycle: newCouponCycle,
          maxRedemptions: newCouponMax ? Number(newCouponMax) : null,
          isPublicOffer: false,
          isActive: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: d.error || "Could not save coupon." });
      } else {
        setNotice({ type: "ok", text: `Coupon ${newCouponCode.toUpperCase()} created!` });
        setNewCouponCode("");
        setNewCouponCampaign("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleCoupon(id: string, isActive: boolean) {
    await fetch("/api/admin/subscriptions/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, isActive }),
    });
    await loadData();
  }

  async function updatePaymentStatus(paymentId: string, status: string) {
    await fetch("/api/admin/subscriptions/payments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId, status }),
    });
    await loadData();
  }

  const activeCataloguePlans = plans.filter((p) => !p.is_archived);
  const archivedPlans = plans.filter((p) => p.is_archived);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* HEADER + PUBLIC WEBSITE PRICING API PREVIEW */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
            <CreditCard className="h-3 w-3" />
            Misti Agency SaaS Pricing Catalogue (100% DB-Driven)
          </span>
          <h1 className="mt-1 text-2xl font-black text-slate-900">
            Subscription Plans, International Pricing, Trial &amp; Launch Offer
          </h1>
          <p className="text-xs text-slate-500">
            Starter, Growth, Pro &amp; Enterprise plans stored in DB with
            country-specific pricing, backend feature enforcement, and public
            website API. 100% separate from restaurant customer food payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/public/pricing?country=IN"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-3.5 w-3.5 text-blue-600" />
            Public API (IN)
          </a>
          <a
            href="/api/public/pricing?country=US"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <Globe2 className="h-3.5 w-3.5 text-emerald-600" />
            Public API (US)
          </a>
          <button
            type="button"
            onClick={() => openPlanEditor()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Custom Plan
          </button>
        </div>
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

      {/* TABS */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "plans", label: `Plans & Country Pricing (${activeCataloguePlans.length})`, icon: Layers },
          { id: "trial_offer", label: `Free Trial & Launch Offer (${coupons.length})`, icon: Gift },
          { id: "subscriptions", label: `Assign & Active Subs (${subscriptions.length})`, icon: CreditCard },
          { id: "invoices", label: `SaaS Invoices (${payments.length})`, icon: Receipt },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold ${
                tab === t.id
                  ? "bg-slate-900 text-white"
                  : "border border-slate-200 bg-white text-slate-700"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* PLAN EDITOR DRAWER / CARD */}
      {showEditor && (
        <form
          onSubmit={savePlan}
          className="space-y-4 rounded-2xl border-2 border-blue-500 bg-white p-5 shadow-md"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-black text-slate-900">
              {editingPlanId ? `Edit Plan: ${editName}` : "Create New Subscription Plan"}
            </h2>
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600"
            >
              Close
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-600">Plan Code *</label>
              <input
                required
                disabled={Boolean(editingPlanId)}
                value={editCode}
                onChange={(e) => setEditCode(e.target.value.toLowerCase())}
                placeholder="starter / custom_chain"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600">Plan Name *</label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600">
                Base Monthly ({editBaseCurr})
              </label>
              <input
                type="number"
                value={editMonthly}
                onChange={(e) => setEditMonthly(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600">
                Base Yearly ({editBaseCurr}) — blank=Custom
              </label>
              <input
                type="number"
                value={editYearly}
                onChange={(e) => setEditYearly(e.target.value)}
                placeholder="Custom"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600">Description</label>
              <input
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600">
                Max Branches (blank = Unlimited)
              </label>
              <input
                type="number"
                value={editMaxBranches}
                onChange={(e) => setEditMaxBranches(e.target.value)}
                placeholder="Unlimited"
                className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Max Tables</label>
                <input
                  type="number"
                  value={editMaxTables}
                  onChange={(e) => setEditMaxTables(e.target.value)}
                  placeholder="Unlimited"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Max Staff</label>
                <input
                  type="number"
                  value={editMaxStaff}
                  onChange={(e) => setEditMaxStaff(e.target.value)}
                  placeholder="Unlimited"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-2 py-2 text-xs"
                />
              </div>
            </div>
          </div>

          {/* COUNTRY-SPECIFIC PRICING MATRIX (NO AUTO USD CONVERSION) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <p className="text-xs font-extrabold text-slate-900">
              Country-Specific Pricing Matrix (Manual per Country — Zero Auto-Conversion)
            </p>
            <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {SUPPORTED_COUNTRIES.map((c) => {
                const row = countryPricingState[c.code] || {
                  currency: c.defaultCurrency,
                  monthlyMajor: "0",
                  yearlyMajor: "",
                  isCustom: false,
                };
                return (
                  <div key={c.code} className="rounded-xl border border-slate-200 bg-white p-2.5 text-xs">
                    <div className="flex items-center justify-between font-extrabold text-slate-800">
                      <span>
                        {c.name} ({row.currency})
                      </span>
                      <label className="flex items-center gap-1 text-[10px] font-bold text-slate-500">
                        <input
                          type="checkbox"
                          checked={row.isCustom}
                          onChange={(e) =>
                            setCountryPricingState((prev) => ({
                              ...prev,
                              [c.code]: { ...row, isCustom: e.target.checked },
                            }))
                          }
                        />
                        Custom
                      </label>
                    </div>
                    <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                      <input
                        type="number"
                        placeholder="Monthly"
                        value={row.monthlyMajor}
                        onChange={(e) =>
                          setCountryPricingState((prev) => ({
                            ...prev,
                            [c.code]: { ...row, monthlyMajor: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        placeholder="Yearly"
                        value={row.yearlyMajor}
                        onChange={(e) =>
                          setCountryPricingState((prev) => ({
                            ...prev,
                            [c.code]: { ...row, yearlyMajor: e.target.value },
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-[11px] font-bold text-slate-600">
                Plan Features (One feature per line)
              </label>
              <textarea
                rows={5}
                value={editFeaturesText}
                onChange={(e) => setEditFeaturesText(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 p-2.5 text-xs"
              />
            </div>
            <div className="space-y-2.5 text-xs font-bold text-slate-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editPopular}
                  onChange={(e) => setEditPopular(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Mark as &ldquo;MOST POPULAR&rdquo;
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editPublic}
                  onChange={(e) => setEditPublic(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Publicly Visible on Website Pricing API (unchecked = Manual Admin Assign Only)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editCustom}
                  onChange={(e) => setEditCustom(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Custom Pricing Supported (Enterprise / Starting Price)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Plan Active
              </label>
              <label className="flex items-center gap-2 text-red-700">
                <input
                  type="checkbox"
                  checked={editArchived}
                  onChange={(e) => setEditArchived(e.target.checked)}
                  className="h-4 w-4 accent-red-600"
                />
                Archive Plan (Hides from public &amp; new signups while preserving history)
              </label>
              <input
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Reason for pricing/feature change (audit log)..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-normal"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowEditor(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-5 py-2 text-xs font-extrabold text-white"
            >
              <Save className="h-4 w-4" />
              {busy ? "Saving..." : "Save Plan to Database"}
            </button>
          </div>
        </form>
      )}

      {/* TAB 1: PLANS & COUNTRY PRICING */}
      {tab === "plans" && (
        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {activeCataloguePlans.map((p) => {
              const inPrice = p.country_pricing?.IN;
              const usPrice = p.country_pricing?.US;
              const moInr = (inPrice?.monthly_minor ?? p.monthly_price_minor ?? 0) / 100;
              const yrInr =
                inPrice?.yearly_minor !== null && inPrice?.yearly_minor !== undefined
                  ? inPrice.yearly_minor / 100
                  : p.yearly_price_minor
                    ? p.yearly_price_minor / 100
                    : null;
              const savingsInr = yrInr !== null && moInr * 12 > yrInr ? moInr * 12 - yrInr : 0;
              const stats = planStats[p.plan_code] || {
                activeCount: 0,
                trialCount: 0,
                revenueByCurrency: {},
              };

              return (
                <div
                  key={p.id}
                  className={`flex flex-col justify-between rounded-2xl border-2 bg-white p-5 shadow-2xs ${
                    p.is_most_popular
                      ? "border-blue-600 ring-2 ring-blue-100"
                      : "border-slate-200"
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-extrabold uppercase text-slate-400">
                        {p.plan_code}
                      </span>
                      <div className="flex items-center gap-1">
                        {p.is_most_popular && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                            <Star className="h-3 w-3" />
                            MOST POPULAR
                          </span>
                        )}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                            p.is_publicly_visible
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {p.is_publicly_visible ? "Public" : "Admin Only"}
                        </span>
                      </div>
                    </div>

                    <h3 className="mt-2 text-lg font-black text-slate-900">
                      {p.name}
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {p.description}
                    </p>

                    <div className="mt-3 rounded-xl bg-slate-50 p-3">
                      <p className="font-mono text-2xl font-black text-slate-900">
                        {p.is_custom_pricing ? "₹" : "₹"}
                        {moInr.toLocaleString("en-IN")}
                        <span className="text-xs font-bold text-slate-500">
                          {p.is_custom_pricing ? "+ /mo" : " /mo"}
                        </span>
                      </p>
                      {yrInr !== null ? (
                        <p className="mt-0.5 text-xs font-bold text-emerald-700">
                          Yearly: ₹{yrInr.toLocaleString("en-IN")}/yr
                          {savingsInr > 0 && ` (Save ₹${savingsInr.toLocaleString("en-IN")})`}
                        </p>
                      ) : (
                        <p className="mt-0.5 text-xs font-bold text-blue-700">
                          Yearly: Custom Pricing Supported
                        </p>
                      )}
                      <p className="mt-1 font-mono text-[11px] font-bold text-slate-600">
                        Intl (US):{" "}
                        {usPrice?.is_custom
                          ? "Custom"
                          : `$${((usPrice?.monthly_minor || 0) / 100).toFixed(0)}/mo`}
                      </p>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-bold text-slate-600">
                      <span className="rounded bg-slate-100 px-2 py-0.5">
                        Branches: {p.max_branches ?? "Unlimited"}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">
                        Tables/QR: {p.max_tables ?? "Unlimited"}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">
                        Staff: {p.max_staff ?? "Unlimited"}
                      </span>
                    </div>

                    <ul className="mt-3 space-y-1 text-[11px] text-slate-700">
                      {(Array.isArray(p.features) ? p.features : []).map(
                        (f: string) => (
                          <li key={f} className="flex items-start gap-1.5">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{f}</span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        Active: <strong className="text-slate-900">{stats.activeCount}</strong> &bull;
                        Trial: <strong className="text-cyan-700">{stats.trialCount}</strong>
                      </span>
                      <span className="font-mono font-bold text-blue-700">
                        {Object.entries(stats.revenueByCurrency)
                          .map(([c, v]) => `${c} ${Number(v).toFixed(0)}`)
                          .join(" | ") || "Rev: 0"}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => openPlanEditor(p)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-extrabold text-white hover:bg-slate-800"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit Prices, Countries &amp; Limits
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {archivedPlans.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <p className="flex items-center gap-1.5 font-extrabold text-slate-600">
                <Archive className="h-4 w-4" />
                Archived Legacy Plans ({archivedPlans.length}) — Preserved for Historical Integrity
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {archivedPlans.map((ap) => (
                  <button
                    key={ap.id}
                    type="button"
                    onClick={() => openPlanEditor(ap)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 hover:bg-slate-100"
                  >
                    {ap.plan_code} ({ap.name})
                  </button>
                ))}
              </div>
            </section>
          )}

          {priceHistory.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 text-xs">
              <h3 className="font-extrabold text-slate-900">
                Pricing &amp; Plan Audit History ({priceHistory.length})
              </h3>
              <div className="mt-2 divide-y divide-slate-100">
                {priceHistory.slice(0, 10).map((ph) => (
                  <div key={ph.id} className="flex justify-between py-2">
                    <span>
                      <strong className="font-mono uppercase">{ph.plan_code}</strong> —{" "}
                      {ph.reason || "Updated"}
                    </span>
                    <span className="text-slate-400">
                      {new Date(ph.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: FREE TRIAL POLICY & LAUNCH OFFER */}
      {tab === "trial_offer" && (
        <div className="space-y-6">
          <form
            onSubmit={saveTrialPolicy}
            className="space-y-4 rounded-2xl border-2 border-cyan-200 bg-white p-5"
          >
            <div>
              <span className="rounded-full bg-cyan-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-cyan-900">
                Free Trial Configuration
              </span>
              <h2 className="mt-1 text-base font-black text-slate-900">
                Global Free Trial Policy (No Automatic Charge After Expiry)
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Default Trial Duration (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={trialPolicy.trialDays}
                  onChange={(e) =>
                    setTrialPolicy((p) => ({
                      ...p,
                      trialDays: Number(e.target.value) || 14,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Trial Plan Tier
                </label>
                <select
                  value={trialPolicy.trialPlanCode}
                  onChange={(e) =>
                    setTrialPolicy((p) => ({ ...p, trialPlanCode: e.target.value }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                >
                  {activeCataloguePlans.map((pl) => (
                    <option key={pl.plan_code} value={pl.plan_code}>
                      {pl.name} ({pl.plan_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Trial Eligibility
                </label>
                <select
                  value={trialPolicy.eligibility}
                  onChange={(e) =>
                    setTrialPolicy((p) => ({
                      ...p,
                      eligibility: e.target.value as typeof p.eligibility,
                    }))
                  }
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
                >
                  <option value="new_restaurants_only">New Restaurants Only</option>
                  <option value="all_eligible">All Eligible Accounts</option>
                  <option value="manual_only">Manual Admin Assignment Only</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-6 text-xs font-bold text-slate-700">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={trialPolicy.enabled}
                  onChange={(e) =>
                    setTrialPolicy((p) => ({ ...p, enabled: e.target.checked }))
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Free Trial Enabled
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={trialPolicy.creditCardRequired}
                  onChange={(e) =>
                    setTrialPolicy((p) => ({
                      ...p,
                      creditCardRequired: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-blue-600"
                />
                Credit Card Required (Default: No)
              </label>
              <label className="flex items-center gap-2 text-emerald-800">
                <input
                  type="checkbox"
                  checked={!trialPolicy.autoChargeAfterExpiry}
                  disabled
                  className="h-4 w-4 accent-emerald-600"
                />
                Never Auto-Charge Without Valid Payment Authorization
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-5 py-2 text-xs font-extrabold text-white"
              >
                <Save className="h-3.5 w-3.5" />
                Save Trial Policy
              </button>
            </div>
          </form>

          {/* LAUNCH OFFER & COUPONS */}
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-base font-black text-slate-900">
              <Tag className="h-4 w-4 text-orange-600" />
              Launch Offer (LAUNCH20) &amp; Promotional Coupons
            </h2>

            <form
              onSubmit={createCoupon}
              className="grid gap-2.5 rounded-xl bg-slate-50 p-3.5 sm:grid-cols-6"
            >
              <input
                required
                value={newCouponCode}
                onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
                placeholder="CODE *"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs"
              />
              <input
                value={newCouponCampaign}
                onChange={(e) => setNewCouponCampaign(e.target.value)}
                placeholder="Campaign Name"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <select
                value={newCouponType}
                onChange={(e) => setNewCouponType(e.target.value as typeof newCouponType)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
              >
                <option value="percent">Percent (%)</option>
                <option value="fixed">Fixed Amt</option>
              </select>
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="number"
                  value={newCouponVal}
                  onChange={(e) => setNewCouponVal(e.target.value)}
                  placeholder="Val"
                  className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs font-bold"
                />
                <input
                  type="number"
                  value={newCouponMax}
                  onChange={(e) => setNewCouponMax(e.target.value)}
                  placeholder="Limit"
                  className="rounded-xl border border-slate-300 bg-white px-2 py-2 text-xs"
                />
              </div>
              <select
                value={newCouponCycle}
                onChange={(e) => setNewCouponCycle(e.target.value as typeof newCouponCycle)}
                className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
              >
                <option value="yearly">Yearly Only</option>
                <option value="monthly">Monthly Only</option>
                <option value="any">Any Cycle</option>
              </select>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-3 py-2 text-xs font-extrabold text-white"
              >
                Add Coupon
              </button>
            </form>

            <div className="divide-y divide-slate-100 text-xs">
              {coupons.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono font-extrabold text-cyan-300">
                        {c.code}
                      </span>
                      <span className="font-extrabold text-slate-900">
                        {c.campaign_name || c.code}
                      </span>
                      <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-900">
                        {c.discount_type === "percent"
                          ? `${c.discount_value}% OFF`
                          : `${c.currency_code || ""} ${c.discount_value} OFF`}{" "}
                        ({c.applies_to_cycle || "any"})
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Used: <strong>{c.redemption_count}</strong>
                      {c.max_redemptions ? ` / ${c.max_redemptions} restaurants` : ""}
                      {c.description ? ` • ${c.description}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCoupon(c.id, !c.is_active)}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-extrabold ${
                      c.is_active
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-slate-200 text-slate-600"
                    }`}
                  >
                    {c.is_active ? "ACTIVE (Click to Pause)" : "PAUSED (Click to Enable)"}
                  </button>
                </div>
              ))}
            </div>

            {couponUsage.length > 0 && (
              <div className="border-t border-slate-100 pt-3 text-xs">
                <h3 className="font-extrabold text-slate-800">
                  Coupon Usage &amp; Discount History ({couponUsage.length})
                </h3>
                <div className="mt-2 divide-y divide-slate-100">
                  {couponUsage.map((u) => {
                    const r = Array.isArray(u.restaurants)
                      ? u.restaurants[0]
                      : u.restaurants;
                    return (
                      <div key={u.id} className="flex justify-between py-2">
                        <span>
                          <strong className="font-mono">{u.coupon_code}</strong> used by{" "}
                          <strong>{r?.name}</strong> — Saved{" "}
                          <strong className="text-emerald-700">
                            {u.currency_code} {(u.discount_minor / 100).toFixed(2)}
                          </strong>
                        </span>
                        <span className="text-slate-400">
                          {new Date(u.created_at).toLocaleString()}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: ASSIGN & ACTIVE SUBSCRIPTIONS */}
      {tab === "subscriptions" && (
        <div className="space-y-5">
          <form
            onSubmit={handleAssign}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
          >
            <h2 className="text-sm font-extrabold text-slate-900">
              Assign Plan, Custom Pricing, Trial or Launch Offer to Restaurant
            </h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Restaurant *</label>
                <select
                  value={assignRestId}
                  onChange={(e) => {
                    setAssignRestId(e.target.value);
                    autoFillAssignPrice(assignPlanId, assignCycle, e.target.value);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.restaurant_code || "ID"} — {r.name} ({r.country_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Plan *</label>
                <select
                  value={assignPlanId}
                  onChange={(e) => {
                    setAssignPlanId(e.target.value);
                    autoFillAssignPrice(e.target.value, assignCycle, assignRestId);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {activeCataloguePlans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.plan_code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Billing Cycle</label>
                <select
                  value={assignCycle}
                  onChange={(e) => {
                    const nextC = e.target.value as typeof assignCycle;
                    setAssignCycle(nextC);
                    autoFillAssignPrice(assignPlanId, nextC, assignRestId);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="trial">Free Trial ({trialPolicy.trialDays} Days)</option>
                  <option value="monthly">Monthly Billing</option>
                  <option value="yearly">Yearly Billing (Eligible for LAUNCH20)</option>
                  <option value="custom">Custom Enterprise Pricing</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Currency &amp; Price (Editable)
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <input
                    value={assignCurrency}
                    onChange={(e) => setAssignCurrency(e.target.value.toUpperCase())}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                  />
                  <input
                    type="number"
                    value={assignPrice}
                    onChange={(e) => setAssignPrice(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 font-mono text-xs font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">Lifecycle Action</label>
                <select
                  value={assignEvent}
                  onChange={(e) => setAssignEvent(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="created">Assign New Plan</option>
                  <option value="upgraded">Upgrade Plan</option>
                  <option value="downgraded">Downgrade Plan</option>
                  <option value="renewed">Renew</option>
                  <option value="grace_period">Past Due / Grace Period</option>
                  <option value="suspended">Suspend</option>
                  <option value="cancelled">Cancel</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Coupon Code (e.g. LAUNCH20)
                </label>
                <input
                  value={assignCoupon}
                  onChange={(e) => setAssignCoupon(e.target.value.toUpperCase())}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Duration (Days) &amp; Tax %
                </label>
                <div className="mt-1 grid grid-cols-2 gap-1.5">
                  <input
                    type="number"
                    value={assignDays}
                    onChange={(e) => setAssignDays(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                  />
                  <input
                    type="number"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Payment Ref / UTR
                </label>
                <input
                  value={gatewayRef}
                  onChange={(e) => setGatewayRef(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  disabled={assignCycle === "trial"}
                  checked={assignCycle !== "trial" && recordInvoice}
                  onChange={(e) => setRecordInvoice(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Record Paid Misti Agency SaaS Invoice immediately
              </label>

              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Apply Restaurant Subscription"}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-extrabold text-slate-900">
              Active &amp; Historical Restaurant Subscriptions ({subscriptions.length})
            </h3>
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {subscriptions.map((s) => {
                const r = Array.isArray(s.restaurants) ? s.restaurants[0] : s.restaurants;
                return (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-extrabold text-slate-900">
                        <span className="mr-2 font-mono text-blue-700">
                          {r?.restaurant_code || "REST"}
                        </span>
                        {r?.name || "Restaurant"} — {s.plan_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Cycle: {s.billing_cycle} &bull; Ends:{" "}
                        {s.current_period_end
                          ? new Date(s.current_period_end).toLocaleDateString()
                          : "-"}
                        {s.coupon_code ? ` • Coupon: ${s.coupon_code}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {s.billing_currency} {(Number(s.price_minor || 0) / 100).toFixed(2)}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-emerald-800">
                        {s.status}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: SAAS INVOICES */}
      {tab === "invoices" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-extrabold text-slate-900">
            Misti Agency Subscription Invoices ({payments.length})
          </h3>
          {payments.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No subscription invoices recorded yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {payments.map((p) => {
                const r = Array.isArray(p.restaurants) ? p.restaurants[0] : p.restaurants;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-mono font-extrabold text-slate-900">
                        {p.invoice_number || p.id.slice(0, 8)} &bull; {r?.name || "Restaurant"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(p.paid_at || p.created_at).toLocaleString()} &bull;{" "}
                        {p.notes || "SaaS Subscription"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-black text-slate-900">
                        {p.currency_code} {(Number(p.amount_minor || 0) / 100).toFixed(2)}
                      </span>
                      <select
                        value={p.status}
                        onChange={(e) => updatePaymentStatus(p.id, e.target.value)}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold uppercase"
                      >
                        <option value="paid">Paid</option>
                        <option value="pending">Pending</option>
                        <option value="failed">Failed</option>
                        <option value="refunded">Refunded</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          downloadMistiSubscriptionInvoicePdf({
                            invoiceNumber: p.invoice_number || "MST-SUB",
                            restaurantName: r?.name || "Restaurant",
                            restaurantCode: r?.restaurant_code || "MST-REST",
                            currencyCode: p.currency_code,
                            subtotalMinor: p.subtotal_minor || p.amount_minor,
                            discountMinor: p.discount_minor || 0,
                            taxLabel: p.tax_label || "GST",
                            taxPercent: Number(p.tax_percent) || 0,
                            taxMinor: p.tax_minor || 0,
                            amountMinor: p.amount_minor || 0,
                            status: p.status,
                            gatewayProvider: p.gateway_provider,
                            gatewayReference: p.gateway_reference,
                            paidAt: p.paid_at,
                            createdAt: p.created_at,
                            notes: p.notes,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-white"
                      >
                        <Download className="h-3 w-3" />
                        PDF
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
