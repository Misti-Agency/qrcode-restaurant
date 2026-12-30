import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { encryptGatewaySecret } from "@/lib/security/secretVault";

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
  // BYOK Direct Payment Gateway
  paymentGateway: z.enum(["none", "razorpay", "stripe"]).default("none"),
  gatewayMode: z.enum(["test", "live"]).default("test"),
  gatewayKeyId: z.string().trim().max(140).optional().nullable(),
  gatewayKeySecret: z.string().trim().max(200).optional().nullable(),
  allowTableOnlinePay: z.boolean().default(true),
  allowTableCashPay: z.boolean().default(true),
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

    // Check existing encrypted secret so owner doesn't have to re-type secret on every save
    const { data: currentSettings } = await admin
      .from("restaurant_settings")
      .select("gateway_key_secret_enc")
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (d.paymentGateway !== "none") {
      if (!d.gatewayKeyId) {
        return NextResponse.json(
          {
            error: `Please enter your ${
              d.paymentGateway === "razorpay"
                ? "Razorpay Key ID (rzp_...)"
                : "Stripe Publishable Key (pk_...)"
            }.`,
          },
          { status: 400 }
        );
      }
      if (!d.gatewayKeySecret && !currentSettings?.gateway_key_secret_enc) {
        return NextResponse.json(
          {
            error: `Please enter your ${
              d.paymentGateway === "razorpay"
                ? "Razorpay Key Secret"
                : "Stripe Secret Key (sk_...)"
            }.`,
          },
          { status: 400 }
        );
      }
    }

    const patch: Record<string, unknown> = {
      pay_first_enabled: d.payFirstEnabled,
      upi_id: d.upiId || null,
      upi_payee_name: d.upiPayeeName || null,
      gst_enabled: d.gstEnabled,
      tax_percent: d.taxPercent,
      service_charge_percent: d.serviceChargePercent,
      gstin: d.gstin ? d.gstin.toUpperCase() : null,
      bill_footer_note:
        d.billFooterNote || "Thank you for dining with us! Visit again.",
      payment_gateway: d.paymentGateway,
      gateway_mode: d.gatewayMode,
      gateway_key_id: d.paymentGateway === "none" ? null : d.gatewayKeyId || null,
      allow_table_online_pay: d.allowTableOnlinePay,
      allow_table_cash_pay: d.allowTableCashPay,
    };

    if (d.paymentGateway === "none") {
      patch.gateway_key_secret_enc = null;
    } else if (d.gatewayKeySecret && d.gatewayKeySecret.trim().length > 0) {
      patch.gateway_key_secret_enc = encryptGatewaySecret(d.gatewayKeySecret);
    }

    const { error } = await admin
      .from("restaurant_settings")
      .update(patch)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "billing.gateway_settings_updated",
      entityType: "restaurant_settings",
      entityId: restaurantId,
      metadata: {
        payFirstEnabled: d.payFirstEnabled,
        paymentGateway: d.paymentGateway,
        gatewayMode: d.gatewayMode,
        allowTableOnlinePay: d.allowTableOnlinePay,
        allowTableCashPay: d.allowTableCashPay,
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
