"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  Download,
  Layers,
  Plus,
  Receipt,
  Tag,
} from "lucide-react";
import { downloadMistiSubscriptionInvoicePdf } from "@/lib/billing/subscriptionInvoicePdf";

export function SubscriptionsWorkspace() {
  const [tab, setTab] = useState<"subscriptions" | "plans" | "coupons" | "invoices">(
    "subscriptions"
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [plans, setPlans] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [coupons, setCoupons] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [payments, setPayments] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [busy, setBusy] = useState(false);

  // Assign / Upgrade / Renew form
  const [assignRestId, setAssignRestId] = useState("");
  const [assignPlanId, setAssignPlanId] = useState("");
  const [assignEvent, setAssignEvent] = useState("upgraded");
  const [assignCurrency, setAssignCurrency] = useState("INR");
  const [assignPrice, setAssignPrice] = useState("1499");
  const [assignCoupon, setAssignCoupon] = useState("");
  const [assignDays, setAssignDays] = useState("30");
  const [recordInvoice, setRecordInvoice] = useState(true);
  const [taxPercent, setTaxPercent] = useState("18");
  const [gatewayRef, setGatewayRef] = useState("");

  // New Plan form
  const [planCode, setPlanCode] = useState("");
  const [planName, setPlanName] = useState("");
  const [planCycle, setPlanCycle] = useState<"free_trial" | "monthly" | "yearly" | "custom">("monthly");
  const [planCurrency, setPlanCurrency] = useState("USD");
  const [planBasePrice, setPlanBasePrice] = useState("49");
  const [planMaxBranches, setPlanMaxBranches] = useState("3");

  // New Coupon form
  const [couponCode, setCouponCode] = useState("");
  const [couponType, setCouponType] = useState<"percent" | "fixed">("percent");
  const [couponVal, setCouponVal] = useState("20");
  const [couponMax, setCouponMax] = useState("100");
  const [couponExpiry, setCouponExpiry] = useState("");

  const loadData = useCallback(async () => {
    const res = await fetch("/api/admin/subscriptions/plans", {
      cache: "no-store",
    });
    if (!res.ok) return;
    const d = await res.json();
    setPlans(d.plans || []);
    setCoupons(d.coupons || []);
    setSubscriptions(d.subscriptions || []);
    setPayments(d.payments || []);
    setRestaurants(d.restaurants || []);
    if (!assignRestId && d.restaurants?.[0]?.id) setAssignRestId(d.restaurants[0].id);
    if (!assignPlanId && d.plans?.[1]?.id) setAssignPlanId(d.plans[1].id);
    else if (!assignPlanId && d.plans?.[0]?.id) setAssignPlanId(d.plans[0].id);
  }, [assignPlanId, assignRestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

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
            : "Restaurant subscription updated (agreement snapshot locked)!",
        });
        setAssignCoupon("");
        setGatewayRef("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreatePlan(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/subscriptions/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planCode,
          name: planName,
          billingCycle: planCycle,
          baseCurrency: planCurrency,
          basePriceMajor: Number(planBasePrice) || 0,
          maxBranches: Number(planMaxBranches) || 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not save plan." });
      } else {
        setNotice({
          type: "ok",
          text: `Plan "${planName}" saved! Existing restaurant agreements remain untouched.`,
        });
        setPlanCode("");
        setPlanName("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/subscriptions/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCode.toUpperCase(),
          discountType: couponType,
          discountValue: Number(couponVal) || 10,
          maxRedemptions: couponMax ? Number(couponMax) : null,
          validUntil: couponExpiry || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice({ type: "err", text: data.error || "Could not create coupon." });
      } else {
        setNotice({ type: "ok", text: `Coupon ${couponCode.toUpperCase()} created!` });
        setCouponCode("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function updatePaymentStatus(paymentId: string, status: string) {
    const res = await fetch("/api/admin/subscriptions/payments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentId, status }),
    });
    if (res.ok) await loadData();
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-3 py-0.5 text-[10px] font-extrabold uppercase text-blue-900">
          <CreditCard className="h-3 w-3" />
          Misti Agency SaaS Revenue Domain
        </span>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Subscriptions, Plans, Coupons &amp; SaaS Invoices
        </h1>
        <p className="text-xs text-slate-500">
          Manage restaurant SaaS plans, country-specific pricing, coupons,
          renewals, failed payments &amp; Misti Agency invoices — 100% separate
          from restaurant customer food payments.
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

      {/* TABS */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "subscriptions", label: `Restaurant Subscriptions (${subscriptions.length})`, icon: CreditCard },
          { id: "plans", label: `Plans & Country Pricing (${plans.length})`, icon: Layers },
          { id: "coupons", label: `Coupons (${coupons.length})`, icon: Tag },
          { id: "invoices", label: `Subscription Invoices (${payments.length})`, icon: Receipt },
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

      {/* TAB 1: ASSIGN / UPGRADE / RENEW SUBSCRIPTIONS */}
      {tab === "subscriptions" && (
        <div className="space-y-5">
          <form
            onSubmit={handleAssign}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5"
          >
            <h2 className="text-sm font-extrabold text-slate-900">
              Assign / Upgrade / Renew / Manage Restaurant Subscription
            </h2>
            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Restaurant *
                </label>
                <select
                  value={assignRestId}
                  onChange={(e) => setAssignRestId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {restaurants.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.restaurant_code || "ID"} — {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Subscription Plan *
                </label>
                <select
                  value={assignPlanId}
                  onChange={(e) => {
                    setAssignPlanId(e.target.value);
                    const p = plans.find((x) => x.id === e.target.value);
                    if (p) {
                      setAssignCurrency(p.base_currency);
                      setAssignPrice(String((p.base_price_minor || 0) / 100));
                      setAssignDays(
                        p.billing_cycle === "yearly"
                          ? "365"
                          : p.billing_cycle === "free_trial"
                            ? String(p.trial_days || 14)
                            : "30"
                      );
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.billing_cycle})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Lifecycle Action
                </label>
                <select
                  value={assignEvent}
                  onChange={(e) => setAssignEvent(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                >
                  <option value="created">Assign New Plan</option>
                  <option value="upgraded">Upgrade Plan</option>
                  <option value="downgraded">Downgrade Plan</option>
                  <option value="renewed">Renew Period</option>
                  <option value="grace_period">Mark Grace Period / Past Due</option>
                  <option value="suspended">Suspend Subscription</option>
                  <option value="cancelled">Cancel Subscription</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Billing Currency &amp; Price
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
                <label className="block text-[11px] font-bold text-slate-600">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  value={assignDays}
                  onChange={(e) => setAssignDays(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Coupon Code (Optional)
                </label>
                <input
                  value={assignCoupon}
                  onChange={(e) => setAssignCoupon(e.target.value.toUpperCase())}
                  placeholder="e.g. LAUNCH20"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Subscription Tax % (GST/VAT)
                </label>
                <input
                  type="number"
                  value={taxPercent}
                  onChange={(e) => setTaxPercent(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600">
                  Payment Ref / UTR (Optional)
                </label>
                <input
                  value={gatewayRef}
                  onChange={(e) => setGatewayRef(e.target.value)}
                  placeholder="Stripe/Razorpay/Bank Ref"
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={recordInvoice}
                  onChange={(e) => setRecordInvoice(e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                Record Paid Misti Agency Subscription Invoice immediately (updates
                MRR / ARR)
              </label>

              <button
                type="submit"
                disabled={busy}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-extrabold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {busy ? "Saving..." : "Apply Subscription Update"}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-extrabold text-slate-900">
              Active &amp; Historical Restaurant Subscriptions ({subscriptions.length})
            </h3>
            {subscriptions.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                No subscriptions assigned yet. Use the form above to assign a plan.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-xs">
                {subscriptions.map((s) => {
                  const r = Array.isArray(s.restaurants)
                    ? s.restaurants[0]
                    : s.restaurants;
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
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PLANS */}
      {tab === "plans" && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreatePlan}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
          >
            <input
              required
              value={planCode}
              onChange={(e) => setPlanCode(e.target.value.toLowerCase())}
              placeholder="plan_code (pro_monthly)"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <input
              required
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="Plan Name"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={planCycle}
              onChange={(e) => setPlanCycle(e.target.value as typeof planCycle)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="free_trial">Free Trial</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
              <option value="custom">Custom</option>
            </select>
            <div className="grid grid-cols-2 gap-1">
              <input
                value={planCurrency}
                onChange={(e) => setPlanCurrency(e.target.value.toUpperCase())}
                className="rounded-xl border border-slate-300 px-2 py-2 font-mono text-xs"
              />
              <input
                type="number"
                value={planBasePrice}
                onChange={(e) => setPlanBasePrice(e.target.value)}
                placeholder="Price"
                className="rounded-xl border border-slate-300 px-2 py-2 font-mono text-xs"
              />
            </div>
            <input
              type="number"
              value={planMaxBranches}
              onChange={(e) => setPlanMaxBranches(e.target.value)}
              placeholder="Max Branches"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              Save Plan
            </button>
          </form>

          <div className="grid gap-4 sm:grid-cols-3">
            {plans.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-lg bg-blue-100 px-2 py-0.5 font-mono text-[10px] font-extrabold uppercase text-blue-900">
                    {p.billing_cycle}
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    {p.plan_code}
                  </span>
                </div>
                <h3 className="mt-2 text-base font-black text-slate-900">
                  {p.name}
                </h3>
                <p className="mt-1 font-mono text-2xl font-black text-blue-700">
                  {p.base_currency} {(Number(p.base_price_minor || 0) / 100).toFixed(2)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Max Branches: {p.max_branches} &bull; Max Tables: {p.max_tables}
                </p>
                {p.country_pricing && Object.keys(p.country_pricing).length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-2.5">
                    {Object.entries(
                      p.country_pricing as Record<
                        string,
                        { currency: string; price_minor: number }
                      >
                    ).map(([cc, cp]) => (
                      <span
                        key={cc}
                        className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700"
                      >
                        {cc}: {cp.currency} {(cp.price_minor / 100).toFixed(0)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: COUPONS */}
      {tab === "coupons" && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateCoupon}
            className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-6"
          >
            <input
              required
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="CODE (WELCOME20)"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs"
            />
            <select
              value={couponType}
              onChange={(e) => setCouponType(e.target.value as typeof couponType)}
              className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-bold"
            >
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed Amount</option>
            </select>
            <input
              required
              type="number"
              value={couponVal}
              onChange={(e) => setCouponVal(e.target.value)}
              placeholder="Value"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
            />
            <input
              type="number"
              value={couponMax}
              onChange={(e) => setCouponMax(e.target.value)}
              placeholder="Max Uses"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              type="date"
              value={couponExpiry}
              onChange={(e) => setCouponExpiry(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white"
            >
              Create Coupon
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white p-4 text-xs">
            {coupons.length === 0 ? (
              <p className="py-4 text-center text-slate-500">No coupons created yet.</p>
            ) : (
              coupons.map((c) => (
                <div key={c.id} className="flex items-center justify-between py-3">
                  <div>
                    <span className="rounded bg-slate-900 px-2 py-0.5 font-mono font-extrabold text-cyan-300">
                      {c.code}
                    </span>
                    <span className="ml-2 font-bold text-slate-900">
                      {c.discount_type === "percent"
                        ? `${c.discount_value}% OFF`
                        : `${c.currency_code || ""} ${c.discount_value} OFF`}
                    </span>
                    <span className="ml-2 text-slate-500">
                      Used: {c.redemption_count}
                      {c.max_redemptions ? ` / ${c.max_redemptions}` : ""}
                    </span>
                  </div>
                  <span className="font-bold uppercase text-emerald-700">
                    {c.is_active ? "ACTIVE" : "INACTIVE"}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: MISTI AGENCY SUBSCRIPTION INVOICES */}
      {tab === "invoices" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-extrabold text-slate-900">
            Misti Agency Subscription Payments &amp; Invoices ({payments.length})
          </h3>
          {payments.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No subscription invoices recorded yet. Assign a paid plan with
              &ldquo;Record Paid Invoice&rdquo; checked.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-100 text-xs">
              {payments.map((p) => {
                const r = Array.isArray(p.restaurants)
                  ? p.restaurants[0]
                  : p.restaurants;
                return (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-mono font-extrabold text-slate-900">
                        {p.invoice_number || p.id.slice(0, 8)} &bull;{" "}
                        {r?.name || "Restaurant"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {new Date(p.paid_at || p.created_at).toLocaleString()} &bull;{" "}
                        {p.gateway_provider || "manual"}{" "}
                        {p.gateway_reference ? `(${p.gateway_reference})` : ""}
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
