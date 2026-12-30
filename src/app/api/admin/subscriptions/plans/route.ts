import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const planSchema = z.object({
  id: z.string().uuid().optional(),
  planCode: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]+$/, "Plan code must be lowercase letters, numbers or underscores."),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(240).optional().default(""),
  billingCycle: z.enum(["free_trial", "monthly", "yearly", "custom"]),
  baseCurrency: z.string().trim().min(3).max(5).default("USD"),
  basePriceMajor: z.number().min(0).max(1000000),
  countryPricing: z
    .record(
      z.string(),
      z.object({
        currency: z.string().min(3).max(5),
        price_minor: z.number().int().min(0),
      })
    )
    .optional()
    .default({}),
  trialDays: z.number().int().min(0).max(365).default(0),
  maxBranches: z.number().int().min(1).max(1000).default(1),
  maxTables: z.number().int().min(1).max(5000).default(30),
  features: z.array(z.string().trim().min(1)).optional().default([]),
  isActive: z.boolean().default(true),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [plansRes, couponsRes, subsRes, paymentsRes, restRes] = await Promise.all([
    admin
      .from("subscription_plans")
      .select("*")
      .order("base_price_minor", { ascending: true }),
    admin
      .from("coupons")
      .select("*")
      .order("created_at", { ascending: false }),
    admin
      .from("subscriptions")
      .select("*, restaurants ( id, name, restaurant_code, country_code, status )")
      .order("updated_at", { ascending: false }),
    admin
      .from("subscription_payments")
      .select("*, restaurants ( id, name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(80),
    admin
      .from("restaurants")
      .select("id, name, restaurant_code, country_code, status")
      .order("name", { ascending: true }),
  ]);

  return NextResponse.json({
    ok: true,
    plans: plansRes.data || [],
    coupons: couponsRes.data || [],
    subscriptions: subsRes.data || [],
    payments: paymentsRes.data || [],
    restaurants: restRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = planSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid plan input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const priceMinor = Math.round(d.basePriceMajor * 100);

    const payload = {
      plan_code: d.planCode,
      name: d.name,
      description: d.description || null,
      billing_cycle: d.billingCycle,
      base_currency: d.baseCurrency.toUpperCase(),
      base_price_minor: priceMinor,
      country_pricing: d.countryPricing,
      trial_days: d.trialDays,
      max_branches: d.maxBranches,
      max_tables: d.maxTables,
      features: d.features,
      is_active: d.isActive,
      updated_at: new Date().toISOString(),
    };

    // Note: updating a plan ONLY affects future signups/renewals; existing active subscriptions keep their agreement_snapshot!
    const { data, error } = d.id
      ? await admin
          .from("subscription_plans")
          .update(payload)
          .eq("id", d.id)
          .select("*")
          .single()
      : await admin
          .from("subscription_plans")
          .upsert(payload, { onConflict: "plan_code" })
          .select("*")
          .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: d.id ? "subscription_plan.updated" : "subscription_plan.created",
      entityType: "subscription_plan",
      entityId: data.id,
      metadata: { planCode: d.planCode, baseCurrency: d.baseCurrency, priceMinor },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, plan: data }, { status: 201 });
  } catch (err) {
    console.error("Save plan error:", err);
    return NextResponse.json(
      { error: "Failed to save subscription plan." },
      { status: 500 }
    );
  }
}
