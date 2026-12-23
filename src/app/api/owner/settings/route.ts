import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const settingsSchema = z.object({
  // Restaurant profile & branding
  name: z.string().trim().min(2, "Restaurant name must be at least 2 characters."),
  phone: z.string().trim().max(30).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid primary color."),
  secondaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Invalid secondary color."),
  welcomeMessageEn: z.string().trim().max(300).optional().nullable(),
  welcomeMessageGu: z.string().trim().max(300).optional().nullable(),
  welcomeMessageHi: z.string().trim().max(300).optional().nullable(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),

  // Security & sessions
  securityMode: z.enum(["strict_otp", "smart_risk", "simple_manual"]),
  autoApproveAfterVerified: z.boolean(),
  gpsRadiusMeters: z.number().int().min(20).max(5000),
  allowedWifiIps: z.array(z.string().trim().min(3).max(64)).max(20),
  sessionExpiryHours: z.number().int().min(1).max(24),

  // Billing, Tax & Languages
  gstEnabled: z.boolean(),
  gstin: z.string().trim().max(25).optional().nullable(),
  taxPercent: z.number().min(0).max(100),
  splitCgstSgst: z.boolean(),
  serviceChargePercent: z.number().min(0).max(100),
  currencyCode: z.string().trim().min(2).max(10),
  currencySymbol: z.string().trim().min(1).max(5),
  defaultLanguage: z.enum(["en", "gu", "hi"]),
  enabledLanguages: z.array(z.enum(["en", "gu", "hi"])).min(1),
  openingHours: z.record(z.string(), z.string()),
  featureFlags: z.record(z.string(), z.boolean()),
});

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = settingsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid settings values." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const { error: restErr } = await supabase
      .from("restaurants")
      .update({
        name: d.name,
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
      .eq("id", restaurantId);

    if (restErr) {
      return NextResponse.json({ error: restErr.message }, { status: 500 });
    }

    const { error: setErr } = await supabase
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
        enabled_languages: d.enabledLanguages,
        opening_hours: d.openingHours,
        feature_flags: d.featureFlags,
      })
      .eq("restaurant_id", restaurantId);

    if (setErr) {
      return NextResponse.json({ error: setErr.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "restaurant.settings_updated",
      entityType: "restaurant_settings",
      entityId: restaurantId,
      metadata: {
        securityMode: d.securityMode,
        autoApproveAfterVerified: d.autoApproveAfterVerified,
        gstEnabled: d.gstEnabled,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Save settings error:", err);
    return NextResponse.json(
      { error: "Unexpected error while saving settings." },
      { status: 500 }
    );
  }
}