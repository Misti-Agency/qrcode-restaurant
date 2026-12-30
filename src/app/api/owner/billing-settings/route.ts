import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const billingSettingsSchema = z.object({
  payFirstEnabled: z.boolean(),
  upiId: z
    .string()
    .trim()
    .max(80)
    .optional()
    .nullable()
    .refine(
      (v) => !v || /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(v),
      "Enter a valid UPI ID (e.g., misticafe@okaxis or 9876543210@ybl)."
    ),
  upiPayeeName: z.string().trim().max(80).optional().nullable(),
  gstEnabled: z.boolean(),
  taxPercent: z.number().min(0).max(40),
  serviceChargePercent: z.number().min(0).max(30),
  gstin: z.string().trim().max(25).optional().nullable(),
  billFooterNote: z.string().trim().max(180).optional().nullable(),
});

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = billingSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid billing settings." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.payFirstEnabled && !d.upiId) {
      return NextResponse.json(
        {
          error:
            "Please enter your Cafe UPI ID before turning ON Direct Pay-First mode.",
        },
        { status: 400 }
      );
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { error } = await admin
      .from("restaurant_settings")
      .update({
        pay_first_enabled: d.payFirstEnabled,
        upi_id: d.upiId || null,
        upi_payee_name: d.upiPayeeName || null,
        gst_enabled: d.gstEnabled,
        tax_percent: d.taxPercent,
        service_charge_percent: d.serviceChargePercent,
        gstin: d.gstin ? d.gstin.toUpperCase() : null,
        bill_footer_note:
          d.billFooterNote || "Thank you for dining with us! Visit again.",
      })
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "billing.settings_updated",
      entityType: "restaurant_settings",
      entityId: restaurantId,
      metadata: {
        payFirstEnabled: d.payFirstEnabled,
        upiId: d.upiId || null,
        gstEnabled: d.gstEnabled,
        taxPercent: d.taxPercent,
        serviceChargePercent: d.serviceChargePercent,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update billing settings error:", err);
    return NextResponse.json(
      { error: "Failed to save billing settings." },
      { status: 500 }
    );
  }
}
