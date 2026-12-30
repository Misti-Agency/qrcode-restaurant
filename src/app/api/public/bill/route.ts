import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { calculateBillTotals } from "@/lib/billing/billCalculator";
import type { BillSnapshotItem } from "@/types/billing";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = (searchParams.get("slug") || "").trim().toLowerCase();
    const qrToken = (searchParams.get("token") || "").trim();
    const sessionToken = (searchParams.get("sessionToken") || "").trim();

    if (!slug || !qrToken || !sessionToken) {
      return NextResponse.json({ ok: true, billSummary: null });
    }

    const admin = createAdminSupabaseClient();

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, name, phone, address, status")
      .eq("slug", slug)
      .maybeSingle();

    if (!restaurant || restaurant.status !== "active") {
      return NextResponse.json({ ok: true, billSummary: null });
    }

    const [{ data: table }, { data: settings }] = await Promise.all([
      admin
        .from("restaurant_tables")
        .select("id, table_number, zone")
        .eq("restaurant_id", restaurant.id)
        .eq("qr_token", qrToken)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select(
          "country_code, currency_code, currency_symbol, timezone, tax_label, tax_id_label, gst_enabled, tax_percent, service_charge_percent, gstin, bill_footer_note, upi_id, upi_payee_name, payment_gateway, gateway_key_id, gateway_key_secret_enc, allow_table_online_pay, allow_table_cash_pay"
        )
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
    ]);

    if (!table) {
      return NextResponse.json({ ok: true, billSummary: null });
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id, status")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("session_token", sessionToken)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ ok: true, billSummary: null });
    }

    // Fetch all unbilled active/served orders for this table session
    const { data: unbilledOrders } = await admin
      .from("orders")
      .select(
        `
        id,
        order_number,
        status,
        subtotal,
        created_at,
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
      .in("status", ["approved", "preparing", "ready", "served"])
      .order("created_at", { ascending: true });

    const list = unbilledOrders || [];

    // Also fetch latest paid bill for this session so guest can download receipt
    const { data: paidBill } = await admin
      .from("bills")
      .select(
        "id, bill_number, subtotal, discount_amount, service_charge_percent, service_charge_amount, gst_enabled, tax_percent, tax_amount, grand_total, payment_status, payment_method, payment_reference, paid_at, created_at, items_snapshot"
      )
      .eq("restaurant_id", restaurant.id)
      .eq("table_session_id", session.id)
      .eq("payment_status", "paid")
      .order("paid_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const gatewayReady = Boolean(
      settings?.allow_table_online_pay !== false &&
        settings?.payment_gateway &&
        settings.payment_gateway !== "none" &&
        settings.gateway_key_id &&
        settings.gateway_key_secret_enc
    );

    const profile = {
      name: restaurant.name,
      phone: restaurant.phone ?? null,
      address: restaurant.address ?? null,
      countryCode: settings?.country_code || "IN",
      currencyCode: settings?.currency_code || "INR",
      currencySymbol: settings?.currency_symbol || "₹",
      timezone: settings?.timezone || "Asia/Kolkata",
      taxLabel: settings?.tax_label || "GST",
      taxIdLabel: settings?.tax_id_label || "GSTIN",
      gstEnabled: Boolean(settings?.gst_enabled),
      taxPercent: Number(settings?.tax_percent) || 0,
      serviceChargePercent: Number(settings?.service_charge_percent) || 0,
      gstin: settings?.gstin ?? null,
      billFooterNote:
        settings?.bill_footer_note || "Thank you for dining with us! Visit again.",
      payFirstEnabled: false,
      upiId: settings?.upi_id ?? null,
      upiPayeeName: settings?.upi_payee_name || restaurant.name,
    };

    const lastPaidReceipt = paidBill
      ? {
          id: paidBill.id,
          billNumber: paidBill.bill_number || `INV-${paidBill.id.slice(0, 6)}`,
          tableId: table.id,
          tableNumber: table.table_number,
          tableZone: table.zone || "Main Hall",
          subtotal: Number(paidBill.subtotal) || 0,
          discountAmount: Number(paidBill.discount_amount) || 0,
          serviceChargePercent: Number(paidBill.service_charge_percent) || 0,
          serviceChargeAmount: Number(paidBill.service_charge_amount) || 0,
          gstEnabled: Boolean(paidBill.gst_enabled),
          taxPercent: Number(paidBill.tax_percent) || 0,
          taxAmount: Number(paidBill.tax_amount) || 0,
          grandTotal: Number(paidBill.grand_total) || 0,
          paymentStatus: paidBill.payment_status,
          paymentMethod: paidBill.payment_method,
          paymentReference: paidBill.payment_reference ?? null,
          customerName: null,
          customerPhone: null,
          notes: null,
          paidAt: paidBill.paid_at || paidBill.created_at,
          items: Array.isArray(paidBill.items_snapshot)
            ? (paidBill.items_snapshot as BillSnapshotItem[])
            : [],
        }
      : null;

    if (list.length === 0) {
      return NextResponse.json({
        ok: true,
        profile,
        billSummary: null,
        lastPaidReceipt,
      });
    }

    const merged = new Map<string, BillSnapshotItem>();
    let rawSubtotal = 0;

    for (const ord of list) {
      rawSubtotal += Number(ord.subtotal) || 0;
      const items = Array.isArray(ord.order_items) ? ord.order_items : [];
      for (const it of items) {
        const addonsArr = Array.isArray(it.addons_snapshot)
          ? (it.addons_snapshot as Array<{ name?: string }>)
          : [];
        const addonsLabel =
          addonsArr
            .map((a) => a.name)
            .filter(Boolean)
            .join(", ") || null;
        const key = `${it.item_name_snapshot}::${it.variant_name_snapshot || ""}::${addonsLabel || ""}::${Number(it.unit_price) || 0}`;
        const qty = Number(it.quantity) || 1;
        const lineTotal = Number(it.line_total) || 0;
        const prev = merged.get(key);
        if (prev) {
          prev.quantity += qty;
          prev.lineTotal = Number((prev.lineTotal + lineTotal).toFixed(2));
        } else {
          merged.set(key, {
            itemName: it.item_name_snapshot,
            variantName: it.variant_name_snapshot ?? null,
            quantity: qty,
            unitPrice: Number(it.unit_price) || 0,
            addonsTotal: Number(it.addons_total) || 0,
            addonsLabel,
            lineTotal,
          });
        }
      }
    }

    const calc = calculateBillTotals({
      subtotal: rawSubtotal,
      discountAmount: 0,
      serviceChargePercent: profile.serviceChargePercent,
      gstEnabled: profile.gstEnabled,
      taxPercent: profile.taxPercent,
    });

    return NextResponse.json({
      ok: true,
      profile,
      billSummary: {
        tableNumber: table.table_number,
        tableZone: table.zone || "Main Hall",
        orderCount: list.length,
        orderNumbers: list.map((o) => o.order_number),
        items: Array.from(merged.values()),
        subtotal: calc.subtotal,
        serviceChargePercent: calc.serviceChargePercent,
        serviceChargeAmount: calc.serviceChargeAmount,
        gstEnabled: calc.gstEnabled,
        taxLabel: profile.taxLabel,
        taxPercent: calc.taxPercent,
        taxAmount: calc.taxAmount,
        grandTotal: calc.grandTotal,
        currencyCode: profile.currencyCode,
        currencySymbol: profile.currencySymbol,
        paymentGateway: gatewayReady ? settings!.payment_gateway : "none",
        allowOnlinePay: settings?.allow_table_online_pay !== false,
        allowCashPay: settings?.allow_table_cash_pay !== false,
        upiId: settings?.upi_id ?? null,
        upiPayeeName: settings?.upi_payee_name || restaurant.name,
      },
      lastPaidReceipt,
    });
  } catch (err) {
    console.error("Public bill summary error:", err);
    return NextResponse.json(
      { error: "Could not load your table bill." },
      { status: 500 }
    );
  }
}
