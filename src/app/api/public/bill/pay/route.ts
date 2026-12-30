import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateBillTotals } from "@/lib/billing/billCalculator";
import { getMinorUnitMultiplier } from "@/lib/billing/countryPresets";
import { decryptGatewaySecret } from "@/lib/security/secretVault";

const startPaySchema = z.object({
  slug: z.string().trim().min(1),
  qrToken: z.string().trim().min(6),
  sessionToken: z.string().trim().min(10),
  returnUrl: z.string().trim().url().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = startPaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment initiation request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, name, status")
      .eq("slug", d.slug.toLowerCase())
      .maybeSingle();

    if (!restaurant || restaurant.status !== "active") {
      return NextResponse.json(
        { error: "Restaurant not active." },
        { status: 403 }
      );
    }

    const [{ data: table }, { data: settings }] = await Promise.all([
      admin
        .from("restaurant_tables")
        .select("id, table_number")
        .eq("restaurant_id", restaurant.id)
        .eq("qr_token", d.qrToken)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select(
          "currency_code, currency_symbol, gst_enabled, tax_percent, service_charge_percent, payment_gateway, gateway_key_id, gateway_key_secret_enc, allow_table_online_pay"
        )
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
    ]);

    if (!table) {
      return NextResponse.json({ error: "Invalid table QR." }, { status: 403 });
    }

    if (
      settings?.allow_table_online_pay === false ||
      !settings?.payment_gateway ||
      settings.payment_gateway === "none" ||
      !settings.gateway_key_id ||
      !settings.gateway_key_secret_enc
    ) {
      return NextResponse.json(
        {
          error:
            "Online payment gateway is not configured by this restaurant yet. Please pay via Cash/UPI at counter.",
        },
        { status: 400 }
      );
    }

    const secretKey = decryptGatewaySecret(settings.gateway_key_secret_enc);
    if (!secretKey) {
      return NextResponse.json(
        { error: "Restaurant gateway credentials need to be re-saved by owner." },
        { status: 500 }
      );
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("session_token", d.sessionToken)
      .maybeSingle();

    if (!session) {
      return NextResponse.json(
        { error: "Active table session not found." },
        { status: 404 }
      );
    }

    const { data: unbilledOrders } = await admin
      .from("orders")
      .select("id, order_number, subtotal")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("table_session_id", session.id)
      .eq("is_billed", false)
      .in("status", ["approved", "preparing", "ready", "served"]);

    if (!unbilledOrders || unbilledOrders.length === 0) {
      return NextResponse.json(
        { error: "No pending bill found for your table." },
        { status: 409 }
      );
    }

    const rawSubtotal = unbilledOrders.reduce(
      (sum, o) => sum + (Number(o.subtotal) || 0),
      0
    );

    const calc = calculateBillTotals({
      subtotal: rawSubtotal,
      discountAmount: 0,
      serviceChargePercent: Number(settings.service_charge_percent) || 0,
      gstEnabled: Boolean(settings.gst_enabled),
      taxPercent: Number(settings.tax_percent) || 0,
    });

    if (calc.grandTotal <= 0) {
      return NextResponse.json(
        { error: "Bill amount must be greater than zero." },
        { status: 400 }
      );
    }

    const currencyCode = (settings.currency_code || "INR").toUpperCase();
    const mult = getMinorUnitMultiplier(currencyCode);
    const amountMinor = Math.round(calc.grandTotal * mult);
    const receiptTag = `tbl_${table.table_number}_${Date.now()}`.slice(0, 38);

    // =========================================================================
    // GATEWAY 1: RAZORPAY (DIRECT TO RESTAURANT'S OWN RAZORPAY ACCOUNT)
    // =========================================================================
    if (settings.payment_gateway === "razorpay") {
      const authHeader = Buffer.from(
        `${settings.gateway_key_id}:${secretKey}`
      ).toString("base64");

      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountMinor,
          currency: currencyCode,
          receipt: receiptTag,
          notes: {
            restaurant_id: restaurant.id,
            table_number: table.table_number,
            table_session_id: session.id,
          },
        }),
      });

      const rzpData = await rzpRes.json();
      if (!rzpRes.ok || !rzpData?.id) {
        return NextResponse.json(
          {
            error:
              rzpData?.error?.description ||
              "Razorpay could not create payment order. Check restaurant API keys.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        provider: "razorpay",
        keyId: settings.gateway_key_id,
        orderId: rzpData.id,
        amountMinor,
        currencyCode,
        grandTotal: calc.grandTotal,
        restaurantName: restaurant.name,
        description: `Table ${table.table_number} Bill (${unbilledOrders.length} orders)`,
      });
    }

    // =========================================================================
    // GATEWAY 2: STRIPE (DIRECT TO RESTAURANT'S OWN STRIPE ACCOUNT)
    // =========================================================================
    if (settings.payment_gateway === "stripe") {
      const baseReturn =
        d.returnUrl ||
        `${new URL(request.url).origin}/r/${d.slug}/t/${d.qrToken}`;
      const cleanBase = baseReturn.split("?")[0];
      const successUrl = `${cleanBase}?stripe_session_id={CHECKOUT_SESSION_ID}`;
      const cancelUrl = `${cleanBase}?payment_cancelled=1`;

      const form = new URLSearchParams();
      form.append("mode", "payment");
      form.append("success_url", successUrl);
      form.append("cancel_url", cancelUrl);
      form.append("line_items[0][quantity]", "1");
      form.append(
        "line_items[0][price_data][currency]",
        currencyCode.toLowerCase()
      );
      form.append(
        "line_items[0][price_data][unit_amount]",
        String(amountMinor)
      );
      form.append(
        "line_items[0][price_data][product_data][name]",
        `${restaurant.name} — Table ${table.table_number} Bill`
      );
      form.append("metadata[restaurant_id]", restaurant.id);
      form.append("metadata[table_session_id]", session.id);
      form.append("metadata[table_number]", table.table_number);

      const stripeRes = await fetch(
        "https://api.stripe.com/v1/checkout/sessions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${secretKey}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        }
      );

      const stripeData = await stripeRes.json();
      if (!stripeRes.ok || !stripeData?.url) {
        return NextResponse.json(
          {
            error:
              stripeData?.error?.message ||
              "Stripe could not create checkout session. Check restaurant API keys.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        provider: "stripe",
        checkoutUrl: stripeData.url,
        stripeSessionId: stripeData.id,
        grandTotal: calc.grandTotal,
        currencyCode,
      });
    }

    return NextResponse.json(
      { error: "Unsupported payment gateway." },
      { status: 400 }
    );
  } catch (err) {
    console.error("Start bill payment error:", err);
    return NextResponse.json(
      { error: "Unexpected error starting payment." },
      { status: 500 }
    );
  }
}
