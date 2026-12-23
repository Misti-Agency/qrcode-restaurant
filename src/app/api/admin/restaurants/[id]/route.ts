import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const adminEditRestaurantSchema = z.object({
  name: z.string().trim().min(2, "Restaurant name must be at least 2 characters."),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain only lowercase letters, numbers, and hyphens."
    ),
  status: z.enum(["active", "suspended"]),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid primary color."),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid secondary color."),
  welcomeMessageEn: z.string().trim().max(300).optional().nullable(),
  welcomeMessageGu: z.string().trim().max(300).optional().nullable(),
  welcomeMessageHi: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),

  securityMode: z.enum(["strict_otp", "smart_risk", "simple_manual"]),
  autoApproveAfterVerified: z.boolean(),
  gpsRadiusMeters: z.number().int().min(20).max(5000),
  allowedWifiIps: z.array(z.string().trim().min(3).max(64)).max(20),
  sessionExpiryHours: z.number().int().min(1).max(24),

  gstEnabled: z.boolean(),
  gstin: z.string().trim().max(25).optional().nullable(),
  taxPercent: z.number().min(0).max(100),
  splitCgstSgst: z.boolean(),
  serviceChargePercent: z.number().min(0).max(100),
  currencyCode: z.string().trim().min(2).max(10),
  currencySymbol: z.string().trim().min(1).max(5),
  defaultLanguage: z.enum(["en", "gu", "hi"]),
  openingHours: z.record(z.string(), z.string()),
  featureFlags: z.record(z.string(), z.boolean()),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = adminEditRestaurantSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    // Check slug uniqueness excluding current restaurant
    const { data: slugConflict } = await admin
      .from("restaurants")
      .select("id")
      .eq("slug", d.slug)
      .neq("id", id)
      .maybeSingle();

    if (slugConflict) {
      return NextResponse.json(
        { error: `Slug "${d.slug}" is already used by another cafe.` },
        { status: 409 }
      );
    }

    const { error: restErr } = await admin
      .from("restaurants")
      .update({
        name: d.name,
        slug: d.slug,
        status: d.status,
        phone: d.phone || null,
        address: d.address || null,
        primary_color: d.primaryColor,
        secondary_color: d.secondaryColor,
        welcome_message_en: d.welcomeMessageEn || null,
        welcome_message_gu: d.welcomeMessageGu || null,
        welcome_message_hi: d.welcomeMessageHi || null,
        latitude: d.latitude ?? null,
        longitude: d.longitude ?? null,
      })
      .eq("id", id);

    if (restErr) {
      return NextResponse.json({ error: restErr.message }, { status: 500 });
    }

    const { error: setErr } = await admin
      .from("restaurant_settings")
      .update({
        security_mode: d.securityMode,
        auto_approve_after_verified: d.autoApproveAfterVerified,
        gps_radius_meters: d.gpsRadiusMeters,
        allowed_wifi_ips: d.allowedWifiIps,
        session_expiry_hours: d.sessionExpiryHours,
        gst_enabled: d.gstEnabled,
        gstin: d.gstin || null,
        tax_percent: d.taxPercent,
        split_cgst_sgst: d.splitCgstSgst,
        service_charge_percent: d.serviceChargePercent,
        currency_code: d.currencyCode,
        currency_symbol: d.currencySymbol,
        default_language: d.defaultLanguage,
        opening_hours: d.openingHours,
        feature_flags: d.featureFlags,
      })
      .eq("restaurant_id", id);

    if (setErr) {
      return NextResponse.json({ error: setErr.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId: id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "admin.restaurant_edited",
      entityType: "restaurant",
      entityId: id,
      metadata: {
        name: d.name,
        slug: d.slug,
        status: d.status,
        securityMode: d.securityMode,
        gstEnabled: d.gstEnabled,
        taxPercent: d.taxPercent,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin edit restaurant error:", err);
    return NextResponse.json(
      { error: "Failed to save cafe settings." },
      { status: 500 }
    );
  }
}
