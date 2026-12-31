import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const assignSchema = z.object({
  restaurantId: z.string().uuid("Select a valid restaurant."),
  planId: z.string().uuid("Select a valid plan."),
  selectedCycle: z.enum(["trial", "monthly", "yearly", "custom"]).default("monthly"),
  eventType: z
    .enum(["created", "upgraded", "downgraded", "renewed", "grace_period", "cancelled", "suspended"])
    .default("created"),
  billingCurrency: z.string().trim().min(3).max(5),
  customPriceMajor: z.number().min(0).max(10000000).optional(),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
  periodDays: z.number().int().min(1).max(730).default(30),
  graceDays: z.number().int().min(0).max(60).default(5),
  notes: z.string().trim().max(240).optional().default(""),
  recordPaidInvoiceNow: z.boolean().default(false),
  taxPercent: z.number().min(0).max(30).default(18),
  gatewayProvider: z.string().trim().max(30).optional().default("manual_bank"),
  gatewayReference: z.string().trim().max(80).optional().default(""),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = assignSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid subscription assignment." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const [{ data: plan }, { data: prevSub }] = await Promise.all([
      admin.from("subscription_plans").select("*").eq("id", d.planId).maybeSingle(),
      admin
        .from("subscriptions")
        .select("*")
        .eq("restaurant_id", d.restaurantId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (!plan) {
      return NextResponse.json({ error: "Plan not found." }, { status: 404 });
    }

    const defaultMinor =
      d.selectedCycle === "trial"
        ? 0
        : d.selectedCycle === "yearly"
          ? Number(plan.yearly_price_minor ?? plan.monthly_price_minor * 12) || 0
          : Number(plan.monthly_price_minor ?? plan.base_price_minor) || 0;

    const subtotalMinor =
      d.selectedCycle === "trial"
        ? 0
        : d.customPriceMajor !== undefined
          ? Math.round(d.customPriceMajor * 100)
          : defaultMinor;

    let discountMinor = 0;
    let appliedCouponId: string | null = null;
    let appliedCouponCode: string | null = null;

    if (d.couponCode && subtotalMinor > 0) {
      const { data: coupon } = await admin
        .from("coupons")
        .select("*")
        .eq("code", d.couponCode)
        .eq("is_active", true)
        .maybeSingle();

      if (!coupon) {
        return NextResponse.json(
          { error: `Coupon "${d.couponCode}" is invalid or disabled.` },
          { status: 400 }
        );
      }
      if (
        coupon.applies_to_cycle &&
        coupon.applies_to_cycle !== "any" &&
        coupon.applies_to_cycle !== d.selectedCycle
      ) {
        return NextResponse.json(
          {
            error: `Coupon "${d.couponCode}" applies only to ${coupon.applies_to_cycle.toUpperCase()} billing.`,
          },
          { status: 400 }
        );
      }
      if (coupon.valid_until && new Date(coupon.valid_until).getTime() < Date.now()) {
        return NextResponse.json(
          { error: `Coupon "${d.couponCode}" has expired.` },
          { status: 400 }
        );
      }
      if (
        coupon.max_redemptions &&
        coupon.redemption_count >= coupon.max_redemptions
      ) {
        return NextResponse.json(
          { error: `Coupon "${d.couponCode}" has reached its ${coupon.max_redemptions}-restaurant limit.` },
          { status: 400 }
        );
      }

      appliedCouponId = coupon.id;
      appliedCouponCode = coupon.code;
      if (coupon.discount_type === "percent") {
        discountMinor = Math.round(
          (subtotalMinor * Number(coupon.discount_value)) / 100
        );
      } else {
        discountMinor = Math.min(
          subtotalMinor,
          Math.round(Number(coupon.discount_value) * 100)
        );
      }

      await admin
        .from("coupons")
        .update({ redemption_count: (coupon.redemption_count || 0) + 1 })
        .eq("id", coupon.id);
    }

    const netMinor = Math.max(0, subtotalMinor - discountMinor);
    const now = new Date();
    const nowIso = now.toISOString();
    const periodEndIso = new Date(
      now.getTime() + d.periodDays * 86400000
    ).toISOString();
    const graceEndIso = new Date(
      now.getTime() + (d.periodDays + d.graceDays) * 86400000
    ).toISOString();

    const mappedStatus =
      d.eventType === "cancelled"
        ? "cancelled"
        : d.eventType === "suspended"
          ? "suspended"
          : d.eventType === "grace_period"
            ? "past_due"
            : d.selectedCycle === "trial"
              ? "trialing"
              : "active";

    // Immutable agreement snapshot so future plan price changes NEVER alter this agreement
    const agreementSnapshot = {
      planCode: plan.plan_code,
      planName: plan.name,
      billingCycle: d.selectedCycle,
      currency: d.billingCurrency.toUpperCase(),
      subtotalMinor,
      discountMinor,
      netMinor,
      couponCode: appliedCouponCode,
      maxBranches: plan.max_branches ?? null,
      maxTables: plan.max_tables ?? null,
      maxStaff: plan.max_staff ?? null,
      featureFlags: plan.feature_flags || {},
      autoChargeAfterTrial: false,
      agreedAt: nowIso,
    };

    const subPayload = {
      restaurant_id: d.restaurantId,
      plan_id: plan.id,
      plan_code: plan.plan_code,
      plan_name:
        d.selectedCycle === "trial"
          ? `${plan.name} (${d.periodDays}-Day Free Trial)`
          : plan.name,
      billing_cycle: d.selectedCycle,
      billing_currency: d.billingCurrency.toUpperCase(),
      price_minor: netMinor,
      coupon_code: appliedCouponCode,
      discount_minor: discountMinor,
      auto_renew: d.selectedCycle === "trial" ? false : true,
      status: mappedStatus,
      starts_at: nowIso,
      current_period_end: periodEndIso,
      grace_period_end: graceEndIso,
      agreement_snapshot: agreementSnapshot,
      cancelled_at: mappedStatus === "cancelled" ? nowIso : null,
      cancellation_reason: mappedStatus === "cancelled" ? d.notes || null : null,
      updated_at: nowIso,
    };

    const { data: savedSub, error: subErr } = prevSub
      ? await admin
          .from("subscriptions")
          .update(subPayload)
          .eq("id", prevSub.id)
          .select("*")
          .single()
      : await admin.from("subscriptions").insert(subPayload).select("*").single();

    if (subErr || !savedSub) {
      return NextResponse.json(
        { error: subErr?.message || "Could not update subscription." },
        { status: 500 }
      );
    }

    await admin.from("subscription_history").insert({
      subscription_id: savedSub.id,
      restaurant_id: d.restaurantId,
      event_type: d.eventType,
      previous_plan: prevSub?.plan_name || null,
      new_plan: subPayload.plan_name,
      currency_code: d.billingCurrency.toUpperCase(),
      price_minor: netMinor,
      notes: d.notes || null,
      actor_id: guard.auth.userId,
    });

    // Store coupon usage & discount history
    if (appliedCouponCode) {
      await admin.from("coupon_usage_history").insert({
        coupon_id: appliedCouponId,
        coupon_code: appliedCouponCode,
        restaurant_id: d.restaurantId,
        subscription_id: savedSub.id,
        currency_code: d.billingCurrency.toUpperCase(),
        original_minor: subtotalMinor,
        discount_minor: discountMinor,
        final_minor: netMinor,
        applied_by: guard.auth.userId,
      });
    }

    // Record separate Misti Agency SaaS Subscription Invoice if paid
    let paymentRecord = null;
    if (d.recordPaidInvoiceNow && netMinor > 0 && d.selectedCycle !== "trial") {
      const taxMinor = Math.round((netMinor * d.taxPercent) / 100);
      const totalMinor = netMinor + taxMinor;
      const invNum = `MST-SUB-${now.getUTCFullYear()}${String(
        now.getUTCMonth() + 1
      ).padStart(2, "0")}-${String(Math.floor(10000 + Math.random() * 89999))}`;

      const { data: pay } = await admin
        .from("subscription_payments")
        .insert({
          subscription_id: savedSub.id,
          restaurant_id: d.restaurantId,
          invoice_number: invNum,
          currency_code: d.billingCurrency.toUpperCase(),
          subtotal_minor: subtotalMinor,
          discount_minor: discountMinor,
          tax_label: d.billingCurrency.toUpperCase() === "INR" ? "GST" : "VAT/Tax",
          tax_percent: d.taxPercent,
          tax_minor: taxMinor,
          amount_minor: totalMinor,
          status: "paid",
          gateway_provider: d.gatewayProvider || "manual_bank",
          gateway_reference: d.gatewayReference || null,
          paid_at: nowIso,
          notes:
            d.notes ||
            `${plan.name} (${d.selectedCycle.toUpperCase()})${
              appliedCouponCode ? ` • Coupon ${appliedCouponCode}` : ""
            }`,
        })
        .select("*")
        .single();
      paymentRecord = pay;
    }

    await writeAuditLog({
      restaurantId: d.restaurantId,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: `subscription.${d.eventType}`,
      entityType: "subscription",
      entityId: savedSub.id,
      metadata: {
        planCode: plan.plan_code,
        cycle: d.selectedCycle,
        currency: d.billingCurrency.toUpperCase(),
        netMinor,
        couponCode: appliedCouponCode,
        invoiceRecorded: Boolean(paymentRecord),
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({
      ok: true,
      subscription: savedSub,
      payment: paymentRecord,
    });
  } catch (err) {
    console.error("Assign subscription error:", err);
    return NextResponse.json(
      { error: "Failed to assign subscription." },
      { status: 500 }
    );
  }
}
