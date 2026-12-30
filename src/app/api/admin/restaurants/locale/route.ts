import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const updateLocaleSchema = z.object({
  restaurantId: z.string().uuid("Invalid restaurant ID."),
  countryCode: z.string().trim().min(2).max(5),
  currencyCode: z.string().trim().min(3).max(5),
  currencySymbol: z.string().trim().min(1).max(8),
  timezone: z.string().trim().min(3).max(60),
  taxLabel: z.string().trim().min(1).max(25),
  taxIdLabel: z.string().trim().min(1).max(25),
  taxPercent: z.number().min(0).max(40).optional(),
});

async function requireSuperAdmin() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const admin = createAdminSupabaseClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("id, is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_super_admin) return null;
  return { userId: user.id };
}

export async function PATCH(request: Request) {
  const superAdmin = await requireSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json(
      { error: "Super Admin access required." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = updateLocaleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid locale settings." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const patch: Record<string, unknown> = {
      country_code: d.countryCode.toUpperCase(),
      currency_code: d.currencyCode.toUpperCase(),
      currency_symbol: d.currencySymbol,
      timezone: d.timezone,
      tax_label: d.taxLabel,
      tax_id_label: d.taxIdLabel,
    };
    if (d.taxPercent !== undefined) {
      patch.tax_percent = d.taxPercent;
    }

    const { error } = await admin
      .from("restaurant_settings")
      .update(patch)
      .eq("restaurant_id", d.restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId: d.restaurantId,
      actorId: superAdmin.userId,
      actorRole: "super_admin",
      action: "restaurant.locale_updated",
      entityType: "restaurant_settings",
      entityId: d.restaurantId,
      metadata: patch,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update restaurant locale error:", err);
    return NextResponse.json(
      { error: "Failed to update restaurant currency & locale." },
      { status: 500 }
    );
  }
}
