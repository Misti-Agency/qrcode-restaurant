import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/audit";
import {
  buildNextBillNumber,
  calculateBillTotals,
} from "@/lib/billing/billCalculator";
import { decryptGatewaySecret } from "@/lib/security/secretVault";
import type { BillSnapshotItem } from "@/types/billing";

const verifyPaySchema = z.object({
  slug: z.string().trim().min(1),
  qrToken: z.string().trim().min(6),
  sessionToken: z.string().trim().min(10),
  provider: z.enum(["razorpay", "stripe"]),
  // Razorpay fields
  razorpayOrderId: z.string().trim().optional(),
  razorpayPaymentId: z.string().trim().optional(),
  razorpaySignature: z.string().trim().optional(),
  // Stripe fields
  stripeSessionId: z.string().trim().optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifyPaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment verification payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const clientIp = getClientIpFromHeaders(request.headers);

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, name, phone, address")
      .eq("slug", d.slug.toLowerCase())
      .maybeSingle();

    if (!restaurant) {
      return NextResponse.json(
        { error: "Restaurant not found." },
        { status: 404 }
      );
    }

    const [{ data: table }, { data: settings }] = await Promise.all([
      admin
        .from("restaurant_tables")
        .select("id, table_number, zone")
        .eq("restaurant_id", restaurant.id)
        .eq("qr_token", d.qrToken)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select(
          "currency_code, currency_symbol, timezone, tax_label, tax_id_label, gst_enabled, tax_percent, service_charge_percent, gstin, bill_footer_note, payment_gateway, gateway_key_secret_enc"
        )
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
    ]);

    if (!table || !settings?.gateway_key_secret_enc) {
      return NextResponse.json(
        { error: "Gateway verification is not configured." },
        { status: 400 }
      );
    }

    const secretKey = decryptGatewaySecret(settings.gateway_key_secret_enc);
    if (!secretKey) {
      return NextResponse.json(
        { error: "Gateway secret could not be verified." },
        { status: 500 }
      );
    }

    let verifiedPaymentRef = "";
    let verifiedGatewayOrderId = "";

    // =========================================================================
    // 1. CRYPTOGRAPHIC / SERVER-SIDE GATEWAY VERIFICATION
    // =========================================================================
    if (d.provider === "razorpay") {
      if (
        !d.razorpayOrderId ||
        !d.razorpayPaymentId ||
        !d.razorpaySignature
      ) {
        return NextResponse.json(
          { error: "Missing Razorpay signature details." },
          { status: 400 }
        );
      }

      const expectedSig = crypto
        .createHmac("sha256", secretKey)
        .update(`${d.razorpayOrderId}|${d.razorpayPaymentId}`)
        .digest("hex");

      const sigBuf = Buffer.from(d.razorpaySignature, "utf8");
      const expBuf = Buffer.from(expectedSig, "utf8");
      if (
        sigBuf.length !== expBuf.length ||
        !crypto.timingSafeEqual(sigBuf, expBuf)
      ) {
        return NextResponse.json(
          { error: "Payment signature verification failed." },
          { status: 403 }
        );
      }

      verifiedPaymentRef = d.razorpayPaymentId;
      verifiedGatewayOrderId = d.razorpayOrderId;
    } else if (d.provider === "stripe") {
      if (!d.stripeSessionId) {
        return NextResponse.json(
          { error: "Missing Stripe session ID." },
          { status: 400 }
        );
      }

      const verifyRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(
          d.stripeSessionId
        )}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
          cache: "no-store",
        }
      );
      const stripeSess = await verifyRes.json();
      if (!verifyRes.ok || stripeSess?.payment_status !== "paid") {
        return NextResponse.json(
          { error: "Stripe payment has not been completed yet." },
          { status: 402 }
        );
      }

      verifiedPaymentRef =
        stripeSess.payment_intent || stripeSess.id || d.stripeSessionId;
      verifiedGatewayOrderId = d.stripeSessionId;
    }

    // Idempotency check: if already settled for this paymentRef, return existing bill
    const { data: existingBill } = await admin
      .from("bills")
      .select(
        "id, bill_number, subtotal, discount_amount, service_charge_percent, service_charge_amount, gst_enabled, tax_percent, tax_amount, grand_total, payment_status, payment_method, payment_reference, paid_at, created_at, items_snapshot"
      )
      .eq("restaurant_id", restaurant.id)
      .eq("payment_reference", verifiedPaymentRef)
      .maybeSingle();

    if (existingBill) {
      return NextResponse.json({
        ok: true,
        alreadySettled: true,
        bill: {
          id: existingBill.id,
          billNumber: existingBill.bill_number,
          tableId: table.id,
          tableNumber: table.table_number,
          tableZone: table.zone || "Main Hall",
          subtotal: Number(existingBill.subtotal) || 0,
          discountAmount: Number(existingBill.discount_amount) || 0,
          serviceChargePercent: Number(existingBill.service_charge_percent) || 0,
          serviceChargeAmount: Number(existingBill.service_charge_amount) || 0,
          gstEnabled: Boolean(existingBill.gst_enabled),
          taxPercent: Number(existingBill.tax_percent) || 0,
          taxAmount: Number(existingBill.tax_amount) || 0,
          grandTotal: Number(existingBill.grand_total) || 0,
          paymentStatus: existingBill.payment_status,
          paymentMethod: existingBill.payment_method,
          paymentReference: existingBill.payment_reference,
          customerName: null,
          customerPhone: null,
          notes: null,
          paidAt: existingBill.paid_at || existingBill.created_at,
          items: Array.isArray(existingBill.items_snapshot)
            ? (existingBill.items_snapshot as BillSnapshotItem[])
            : [],
        },
      });
    }

    // =========================================================================
    // 2. SETTLE ALL UNBILLED ORDERS FOR THIS TABLE SESSION
    // =========================================================================
    const { data: session } = await admin
      .from("table_sessions")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("session_token", d.sessionToken)
      .maybeSingle();

    if (!session) {
      return NextResponse.json(
        { error: "Table session not found." },
        { status: 404 }
      );
    }

    const { data: unbilledOrders } = await admin
      .from("orders")
      .select(
        `
        id,
        status,
        subtotal,
        order_items (
          item_name_snapshot,
          variant_name_snapshot,
          quantity,
          unit_price,
          addons_total,
          line_total,
          addons_snapshot
        )
      `
      )
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("table_session_id", session.id)
      .eq("is_billed", false)
      .in("status", ["approved", "preparing", "ready", "served"]);

    const list = unbilledOrders || [];
    if (list.length === 0) {
      return NextResponse.json(
        { error: "Bill already settled." },
        { status: 409 }
      );
    }

    const rawSubtotal = list.reduce(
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

    const itemsSnapshot: BillSnapshotItem[] = [];
    for (const ord of list) {
      const items = Array.isArray(ord.order_items) ? ord.order_items : [];
      for (const it of items) {
        const addonsArr = Array.isArray(it.addons_snapshot)
          ? (it.addons_snapshot as Array<{ name?: string }>)
          : [];
        itemsSnapshot.push({
          itemName: it.item_name_snapshot,
          variantName: it.variant_name_snapshot ?? null,
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unit_price) || 0,
          addonsTotal: Number(it.addons_total) || 0,
          addonsLabel:
            addonsArr
              .map((a) => a.name)
              .filter(Boolean)
              .join(", ") || null,
          lineTotal: Number(it.line_total) || 0,
        });
      }
    }

    const { count: recentCount } = await admin
      .from("bills")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurant.id)
      .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());

    const billNumber = buildNextBillNumber(recentCount || 0);
    const nowIso = new Date().toISOString();
    const orderIds = list.map((o) => o.id);

    const { data: createdBill, error: billErr } = await admin
      .from("bills")
      .insert({
        restaurant_id: restaurant.id,
        table_id: table.id,
        table_session_id: session.id,
        bill_number: billNumber,
        currency_code: (settings.currency_code || "INR").toUpperCase(),
        subtotal: calc.subtotal,
        discount_amount: 0,
        service_charge_percent: calc.serviceChargePercent,
        service_charge_amount: calc.serviceChargeAmount,
        gst_enabled: calc.gstEnabled,
        tax_percent: calc.taxPercent,
        tax_amount: calc.taxAmount,
        grand_total: calc.grandTotal,
        payment_status: "paid",
        payment_method: d.provider,
        payment_reference: verifiedPaymentRef,
        gateway_provider: d.provider,
        gateway_order_id: verifiedGatewayOrderId,
        paid_at: nowIso,
        items_snapshot: itemsSnapshot,
        order_ids: orderIds,
        notes: `Paid at Table via ${d.provider.toUpperCase()}`,
      })
      .select("id, bill_number, paid_at")
      .single();

    if (billErr || !createdBill) {
      return NextResponse.json(
        { error: billErr?.message || "Failed to record paid bill." },
        { status: 500 }
      );
    }

    await Promise.all([
      admin
        .from("orders")
        .update({
          bill_id: createdBill.id,
          is_billed: true,
          payment_status: "paid",
          payment_reference: verifiedPaymentRef,
        })
        .in("id", orderIds)
        .eq("restaurant_id", restaurant.id),
      admin
        .from("waiter_calls")
        .update({ status: "resolved", resolved_at: nowIso })
        .eq("restaurant_id", restaurant.id)
        .eq("table_id", table.id)
        .in("status", ["open", "acknowledged"]),
      admin
        .from("table_sessions")
        .update({ status: "closed", closed_at: nowIso })
        .eq("id", session.id)
        .eq("restaurant_id", restaurant.id),
    ]);

    try {
      await admin.from("audit_logs").insert({
        restaurant_id: restaurant.id,
        actor_id: null,
        actor_role: "customer",
        action: "bill.paid_at_table_gateway",
        entity_type: "bill",
        entity_id: createdBill.id,
        metadata: {
          billNumber,
          provider: d.provider,
          paymentReference: verifiedPaymentRef,
          tableNumber: table.table_number,
          grandTotal: calc.grandTotal,
        },
        ip_address: clientIp,
      });
    } catch {
      // non-blocking
    }

    return NextResponse.json({
      ok: true,
      bill: {
        id: createdBill.id,
        billNumber: createdBill.bill_number,
        tableId: table.id,
        tableNumber: table.table_number,
        tableZone: table.zone || "Main Hall",
        subtotal: calc.subtotal,
        discountAmount: 0,
        serviceChargePercent: calc.serviceChargePercent,
        serviceChargeAmount: calc.serviceChargeAmount,
        gstEnabled: calc.gstEnabled,
        taxPercent: calc.taxPercent,
        taxAmount: calc.taxAmount,
        grandTotal: calc.grandTotal,
        paymentStatus: "paid",
        paymentMethod: d.provider,
        paymentReference: verifiedPaymentRef,
        customerName: null,
        customerPhone: null,
        notes: null,
        paidAt: createdBill.paid_at || nowIso,
        items: itemsSnapshot,
      },
    });
  } catch (err) {
    console.error("Verify bill payment error:", err);
    return NextResponse.json(
      { error: "Failed to verify payment." },
      { status: 500 }
    );
  }
}
