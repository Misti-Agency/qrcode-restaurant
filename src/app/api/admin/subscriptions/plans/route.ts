import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const countryPriceEntrySchema = z.object({
  currency: z.string().trim().min(3).max(5),
  monthly_minor: z.number().int().min(0),
  yearly_minor: z.number().int().min(0).nullable().optional(),
  is_custom: z.boolean().optional().default(false),
});

const upsertPlanSchema = z.object({
  action: z.literal("upsert_plan").optional().default("upsert_plan"),
  id: z.string().uuid().optional(),
  planCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_-]{2,40}$/, "Plan code must be lowercase letters, numbers, hyphens or underscores."),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional().default(""),
  billingCycle: z.enum(["free_trial", "monthly", "yearly", "hybrid", "custom"]).default("hybrid"),
  baseCurrency: z.string().trim().min(3).max(5).default("INR"),
  monthlyPriceMajor: z.number().min(0).max(10000000),
  yearlyPriceMajor: z.number().min(0).max(100000000).nullable().optional(),
  countryPricing: z.record(z.string(), countryPriceEntrySchema).default({}),
  trialDays: z.number().int().min(0).max(365).default(14),
  maxBranches: z.number().int().min(1).max(1000).nullable().optional(),
  maxTables: z.number().int().min(1).max(5000).nullable().optional(),
  maxStaff: z.number().int().min(1).max(5000).nullable().optional(),
  isMostPopular: z.boolean().default(false),
  isPubliclyVisible: z.boolean().default(true),
  isCustomPricing: z.boolean().default(false),
  isActive: z.boolean().default(true),
  isArchived: z.boolean().default(false),
  displayOrder: z.number().int().min(0).max(100).default(10),
  features: z.array(z.string().trim().min(1)).default([]),
  featureFlags: z.record(z.string(), z.boolean()).optional(),
  changeReason: z.string().trim().max(200).optional().default(""),
});

const trialPolicySchema = z.object({
  action: z.literal("update_trial_policy"),
  enabled: z.boolean(),
  trialDays: z.number().int().min(1).max(180),
  trialPlanCode: z.string().trim().min(2).max(40),
  creditCardRequired: z.boolean(),
  autoChargeAfterExpiry: z.boolean(),
  eligibility: z.enum(["new_restaurants_only", "all_eligible", "manual_only"]),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [
    plansRes,
    couponsRes,
    couponUsageRes,
    subsRes,
    paymentsRes,
    restRes,
    trialRes,
    priceHistRes,
  ] = await Promise.all([
    admin
      .from("subscription_plans")
      .select("*")
      .order("is_archived", { ascending: true })
      .order("display_order", { ascending: true }),
    admin.from("coupons").select("*").order("created_at", { ascending: false }),
    admin
      .from("coupon_usage_history")
      .select("*, restaurants ( name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(40),
    admin
      .from("subscriptions")
      .select("*, restaurants ( id, name, restaurant_code, country_code, status )")
      .order("updated_at", { ascending: false }),
    admin
      .from("subscription_payments")
      .select("*, restaurants ( id, name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("restaurants")
      .select("id, name, restaurant_code, country_code, status")
      .order("name", { ascending: true }),
    admin
      .from("system_settings")
      .select("setting_value")
      .eq("setting_key", "trial_policy")
      .maybeSingle(),
    admin
      .from("subscription_plan_price_history")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const subs = subsRes.data || [];
  const payments = paymentsRes.data || [];

  // Plan-wise live subscriptions & revenue stats
  const subIdToPlanCode = new Map<string, string>();
  const planStats: Record<
    string,
    { activeCount: number; trialCount: number; revenueByCurrency: Record<string, number> }
  > = {};

  for (const s of subs) {
    const code = s.plan_code || "custom";
    subIdToPlanCode.set(s.id, code);
    if (!planStats[code]) {
      planStats[code] = { activeCount: 0, trialCount: 0, revenueByCurrency: {} };
    }
    if (s.status === "active") planStats[code].activeCount += 1;
    if (s.status === "trialing") planStats[code].trialCount += 1;
  }

  for (const p of payments) {
    if (p.status !== "paid") continue;
    const code = (p.subscription_id && subIdToPlanCode.get(p.subscription_id)) || "other";
    if (!planStats[code]) {
      planStats[code] = { activeCount: 0, trialCount: 0, revenueByCurrency: {} };
    }
    const curr = (p.currency_code || "INR").toUpperCase();
    const amt = Number(((Number(p.amount_minor) || 0) / 100).toFixed(2));
    planStats[code].revenueByCurrency[curr] = Number(
      ((planStats[code].revenueByCurrency[curr] || 0) + amt).toFixed(2)
    );
  }

  return NextResponse.json({
    ok: true,
    plans: plansRes.data || [],
    planStats,
    coupons: couponsRes.data || [],
    couponUsage: couponUsageRes.data || [],
    subscriptions: subs,
    payments,
    restaurants: restRes.data || [],
    trialPolicy: trialRes.data?.setting_value || {
      enabled: true,
      trialDays: 14,
      trialPlanCode: "growth",
      creditCardRequired: false,
      autoChargeAfterExpiry: false,
      eligibility: "new_restaurants_only",
    },
    priceHistory: priceHistRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const admin = createAdminSupabaseClient();
    const ip = getClientIpFromHeaders(request.headers);

    if (body?.action === "update_trial_policy") {
      const parsed = trialPolicySchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid trial policy." },
          { status: 400 }
        );
      }

      const { action: _unused, ...policyVal } = parsed.data;
      void _unused;

      const { error } = await admin.from("system_settings").upsert(
        {
          setting_key: "trial_policy",
          setting_value: policyVal,
          updated_by: guard.auth.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "setting_key" }
      );

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "trial_policy.updated",
        entityType: "system_settings",
        entityId: "trial_policy",
        metadata: policyVal,
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true, trialPolicy: policyVal });
    }

    const parsed = upsertPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plan data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const monthlyMinor = Math.round(d.monthlyPriceMajor * 100);
    const yearlyMinor =
      d.yearlyPriceMajor !== null && d.yearlyPriceMajor !== undefined
        ? Math.round(d.yearlyPriceMajor * 100)
        : null;

    // Fetch previous plan for immutable price history log
    const { data: prevPlan } = d.id
      ? await admin
          .from("subscription_plans")
          .select("*")
          .eq("id", d.id)
          .maybeSingle()
      : await admin
          .from("subscription_plans")
          .select("*")
          .eq("plan_code", d.planCode)
          .maybeSingle();

    // If marking as Most Popular, clear flag on other plans cleanly
    if (d.isMostPopular) {
      await admin
        .from("subscription_plans")
        .update({ is_most_popular: false })
        .neq("plan_code", d.planCode);
    }

    const payload = {
      plan_code: d.planCode,
      name: d.name,
      description: d.description || null,
      billing_cycle: d.billingCycle,
      base_currency: d.baseCurrency.toUpperCase(),
      base_price_minor: monthlyMinor,
      monthly_price_minor: monthlyMinor,
      yearly_price_minor: yearlyMinor,
      country_pricing: d.countryPricing,
      trial_days: d.trialDays,
      max_branches: d.maxBranches ?? null,
      max_tables: d.maxTables ?? null,
      max_staff: d.maxStaff ?? null,
      is_most_popular: d.isMostPopular,
      is_publicly_visible: d.isArchived ? false : d.isPubliclyVisible,
      is_custom_pricing: d.isCustomPricing,
      is_active: d.isArchived ? false : d.isActive,
      is_archived: d.isArchived,
      display_order: d.displayOrder,
      features: d.features,
      feature_flags: d.featureFlags ?? prevPlan?.feature_flags ?? {},
      updated_at: new Date().toISOString(),
    };

    const { data: saved, error } = prevPlan
      ? await admin
          .from("subscription_plans")
          .update(payload)
          .eq("id", prevPlan.id)
          .select("*")
          .single()
      : await admin
          .from("subscription_plans")
          .insert(payload)
          .select("*")
          .single();

    if (error || !saved) {
      return NextResponse.json(
        { error: error?.message || "Could not save plan." },
        { status: 500 }
      );
    }

    // Log immutable pricing history (existing paid invoices remain 100% untouched)
    await admin.from("subscription_plan_price_history").insert({
      plan_id: saved.id,
      plan_code: saved.plan_code,
      previous_snapshot: prevPlan
        ? {
            name: prevPlan.name,
            monthly_price_minor: prevPlan.monthly_price_minor,
            yearly_price_minor: prevPlan.yearly_price_minor,
            country_pricing: prevPlan.country_pricing,
            is_active: prevPlan.is_active,
            is_archived: prevPlan.is_archived,
          }
        : {},
      new_snapshot: {
        name: saved.name,
        monthly_price_minor: saved.monthly_price_minor,
        yearly_price_minor: saved.yearly_price_minor,
        country_pricing: saved.country_pricing,
        is_active: saved.is_active,
        is_archived: saved.is_archived,
      },
      changed_by: guard.auth.userId,
      reason: d.changeReason || (prevPlan ? "Super Admin plan update" : "New plan created"),
    });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: prevPlan ? "subscription_plan.updated" : "subscription_plan.created",
      entityType: "subscription_plan",
      entityId: saved.id,
      metadata: {
        planCode: saved.plan_code,
        monthlyMinor,
        yearlyMinor,
        isPubliclyVisible: saved.is_publicly_visible,
        isArchived: saved.is_archived,
      },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, plan: saved }, { status: prevPlan ? 200 : 201 });
  } catch (err) {
    console.error("Save subscription plan error:", err);
    return NextResponse.json(
      { error: "Failed to save subscription plan." },
      { status: 500 }
    );
  }
}
