import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const couponSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, "Coupon code must be 3-24 uppercase alphanumeric chars."),
  description: z.string().trim().max(160).optional().default(""),
  discountType: z.enum(["percent", "fixed"]),
  discountValue: z.number().positive(),
  currencyCode: z.string().trim().min(3).max(5).optional().nullable(),
  maxRedemptions: z.number().int().positive().optional().nullable(),
  validUntil: z.string().trim().optional().nullable(),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = couponSchema.safeParse(body);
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
    const { data, error } = await admin
      .from("coupons")
      .insert({
        code: d.code,
        description: d.description || null,
        discount_type: d.discountType,
        discount_value: d.discountValue,
        currency_code: d.discountType === "fixed" ? (d.currencyCode || "INR").toUpperCase() : null,
        max_redemptions: d.maxRedemptions ?? null,
        valid_until: d.validUntil ? new Date(d.validUntil).toISOString() : null,
        is_active: true,
        created_by: guard.auth.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "coupon.created",
      entityType: "coupon",
      entityId: data.id,
      metadata: { code: d.code, discountType: d.discountType, discountValue: d.discountValue },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, coupon: data }, { status: 201 });
  } catch (err) {
    console.error("Create coupon error:", err);
    return NextResponse.json({ error: "Failed to create coupon." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const id = String(body.id || "");
  const isActive = Boolean(body.isActive);
  if (!id) return NextResponse.json({ error: "Coupon ID required." }, { status: 400 });

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("coupons")
    .update({ is_active: isActive })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
