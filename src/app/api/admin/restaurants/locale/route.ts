import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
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
  reason: z.string().trim().max(180).optional(),
});

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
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

    const { data: prevSettings } = await admin
      .from("restaurant_settings")
      .select("country_code, currency_code")
      .eq("restaurant_id", d.restaurantId)
      .maybeSingle();

    const nextCountry = d.countryCode.toUpperCase();
    const nextCurrency = d.currencyCode.toUpperCase();

    const patch: Record<string, unknown> = {
      country_code: nextCountry,
      currency_code: nextCurrency,
      currency_symbol: d.currencySymbol,
      timezone: d.timezone,
      tax_label: d.taxLabel,
      tax_id_label: d.taxIdLabel,
    };
    if (d.taxPercent !== undefined) {
      patch.tax_percent = d.taxPercent;
    }

    const [{ error }] = await Promise.all([
      admin
        .from("restaurant_settings")
        .update(patch)
        .eq("restaurant_id", d.restaurantId),
      admin
        .from("restaurants")
        .update({ country_code: nextCountry })
        .eq("id", d.restaurantId),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Preserve immutable history whenever currency changes (historical bills/orders remain untouched!)
    if (
      prevSettings?.currency_code &&
      prevSettings.currency_code !== nextCurrency
    ) {
      await admin.from("currency_change_history").insert({
        restaurant_id: d.restaurantId,
        previous_currency: prevSettings.currency_code,
        new_currency: nextCurrency,
        previous_country: prevSettings.country_code,
        new_country: nextCountry,
        changed_by: guard.auth.userId,
        reason: d.reason || "Super Admin currency update (historical invoices preserved)",
      });
    }

    await writeAuditLog({
      restaurantId: d.restaurantId,
      actorId: guard.auth.userId,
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
