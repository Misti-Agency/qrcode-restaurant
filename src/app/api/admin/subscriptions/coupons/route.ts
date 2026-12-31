import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const upsertCouponSchema = z.object({
  id: z.string().uuid().optional(),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, "Coupon code must be 3-24 uppercase alphanumeric chars."),
  campaignName: z.string().trim().max(120).optional().default(""),
  description: z.string().trim().max(240).optional().default(""),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.number().positive(),
  currencyCode: z.string().trim().min(3).max(5).optional().nullable(),
  appliesToCycle: z.enum(["any", "monthly", "yearly"]).default("any"),
  maxRedemptions: z.number().int().positive().optional().nullable(),
  validUntil: z.string().trim().optional().nullable(),
  isPublicOffer: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = upsertCouponSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid coupon." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.discountType === "percent" && d.discountValue > 100) {
      return NextResponse.json(
        { error: "Percentage discount cannot exceed 100%." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const payload = {
      code: d.code,
      campaign_name: d.campaignName || d.code,
      description: d.description || null,
      discount_type: d.discountType,
      discount_value: d.discountValue,
      currency_code:
        d.discountType === "fixed" ? (d.currencyCode || "INR").toUpperCase() : null,
      applies_to_cycle: d.appliesToCycle,
      max_redemptions: d.maxRedemptions ?? null,
      valid_until: d.validUntil ? new Date(d.validUntil).toISOString() : null,
      is_public_offer: d.isPublicOffer,
      is_active: d.isActive,
      created_by: guard.auth.userId,
    };

    const { data, error } = d.id
      ? await admin.from("coupons").update(payload).eq("id", d.id).select("*").single()
      : await admin
          .from("coupons")
          .upsert(payload, { onConflict: "code" })
          .select("*")
          .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: d.id ? "coupon.updated" : "coupon.created",
      entityType: "coupon",
      entityId: data.id,
      metadata: {
        code: d.code,
        discountType: d.discountType,
        discountValue: d.discountValue,
        appliesToCycle: d.appliesToCycle,
        maxRedemptions: d.maxRedemptions ?? null,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, coupon: data }, { status: 201 });
  } catch (err) {
    console.error("Save coupon error:", err);
    return NextResponse.json({ error: "Failed to save coupon." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "Coupon ID required." }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (typeof body.isActive === "boolean") patch.is_active = body.isActive;
  if (typeof body.isPublicOffer === "boolean")
    patch.is_public_offer = body.isPublicOffer;
  if (body.maxRedemptions !== undefined)
    patch.max_redemptions = body.maxRedemptions ? Number(body.maxRedemptions) : null;
  if (body.discountValue !== undefined)
    patch.discount_value = Number(body.discountValue);

  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("coupons").update(patch).eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: null,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "coupon.toggled",
    entityType: "coupon",
    entityId: id,
    metadata: patch,
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
