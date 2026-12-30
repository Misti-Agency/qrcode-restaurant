import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  buildNextBillNumber,
  calculateBillTotals,
} from "@/lib/billing/billCalculator";
import type {
  BillSnapshotItem,
  OpenTableBillGroup,
  RestaurantBillingProfile,
  SettledBillRecord,
} from "@/types/billing";

export const dynamic = "force-dynamic";

const settleBillSchema = z.object({
  tableId: z.string().uuid("Invalid table ID."),
  paymentMethod: z.enum(["cash", "counter_upi", "counter_card"]),
  discountAmount: z.number().min(0).max(100000).optional().default(0),
  paymentReference: z.string().trim().max(80).optional().nullable(),
  customerName: z.string().trim().max(80).optional().nullable(),
  customerPhone: z.string().trim().max(25).optional().nullable(),
  notes: z.string().trim().max(200).optional().nullable(),
  closeTableSession: z.boolean().optional().default(true),
});

function mergeOrderItemsIntoSnapshot(
  rawOrders: Array<{
    order_items?: Array<{
      item_name_snapshot: string;
      variant_name_snapshot: string | null;
      quantity: number;
      unit_price: number;
      addons_total: number;
      line_total: number;
      addons_snapshot: unknown;
    }>;
  }>
): BillSnapshotItem[] {
  const merged = new Map<string, BillSnapshotItem>();

  for (const ord of rawOrders) {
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

      const key = `${it.item_name_snapshot}::${it.variant_name_snapshot || ""}::${addonsLabel || ""}::${Number(it.unit_price) || 0}::${Number(it.addons_total) || 0}`;
      const qty = Number(it.quantity) || 1;
      const lineTotal = Number(it.line_total) || 0;

      const existing = merged.get(key);
      if (existing) {
        existing.quantity += qty;
        existing.lineTotal = Number((existing.lineTotal + lineTotal).toFixed(2));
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

  return Array.from(merged.values());
}

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner", "cashier"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const [restRes, settingsRes, unbilledOrdersRes, billsRes] = await Promise.all([
      admin
        .from("restaurants")
        .select("name, phone, address")
        .eq("id", restaurantId)
        .single(),
      admin
        .from("restaurant_settings")
        .select(
          "currency_symbol, gst_enabled, tax_percent, service_charge_percent, gstin, bill_footer_note, pay_first_enabled, upi_id, upi_payee_name"
        )
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      admin
        .from("orders")
        .select(
          `
          id,
          order_number,
          status,
          subtotal,
          table_id,
          table_session_id,
          created_at,
          restaurant_tables ( table_number, zone ),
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
        .eq("restaurant_id", restaurantId)
        .eq("is_billed", false)
        .in("status", ["approved", "preparing", "ready", "served"])
        .order("created_at", { ascending: true })
        .limit(120),
      admin
        .from("bills")
        .select(
          `
          id,
          bill_number,
          table_id,
          subtotal,
          discount_amount,
          service_charge_percent,
          service_charge_amount,
          gst_enabled,
          tax_percent,
          tax_amount,
          grand_total,
          payment_status,
          payment_method,
          payment_reference,
          customer_name,
          customer_phone,
          notes,
          paid_at,
          created_at,
          items_snapshot,
          restaurant_tables ( table_number, zone )
        `
        )
        .eq("restaurant_id", restaurantId)
        .eq("payment_status", "paid")
        .order("paid_at", { ascending: false })
        .limit(40),
    ]);

    const settings = settingsRes.data;
    const profile: RestaurantBillingProfile = {
      name: restRes.data?.name || guard.auth.membership.restaurant.name,
      phone: restRes.data?.phone ?? null,
      address: restRes.data?.address ?? null,
      currencySymbol: settings?.currency_symbol || "₹",
      gstEnabled: Boolean(settings?.gst_enabled),
      taxPercent: Number(settings?.tax_percent) || 0,
      serviceChargePercent: Number(settings?.service_charge_percent) || 0,
      gstin: settings?.gstin ?? null,
      billFooterNote:
        settings?.bill_footer_note || "Thank you for dining with us! Visit again.",
      payFirstEnabled: Boolean(settings?.pay_first_enabled),
      upiId: settings?.upi_id ?? null,
      upiPayeeName: settings?.upi_payee_name ?? null,
    };

    // Group unbilled orders by table_id
    const groupedMap = new Map<
      string,
      {
        tableId: string;
        tableNumber: string;
        tableZone: string;
        orders: typeof unbilledOrdersRes.data;
      }
    >();

    for (const ord of unbilledOrdersRes.data || []) {
      const tbl = Array.isArray(ord.restaurant_tables)
        ? ord.restaurant_tables[0]
        : ord.restaurant_tables;
      const existing = groupedMap.get(ord.table_id);
      if (existing) {
        existing.orders!.push(ord);
      } else {
        groupedMap.set(ord.table_id, {
          tableId: ord.table_id,
          tableNumber: tbl?.table_number || "-",
          tableZone: tbl?.zone || "Main Hall",
          orders: [ord],
        });
      }
    }

    const openTables: OpenTableBillGroup[] = Array.from(groupedMap.values()).map(
      (g) => {
        const list = g.orders || [];
        const rawSubtotal = list.reduce(
          (sum, o) => sum + (Number(o.subtotal) || 0),
          0
        );
        const calc = calculateBillTotals({
          subtotal: rawSubtotal,
          discountAmount: 0,
          serviceChargePercent: profile.serviceChargePercent,
          gstEnabled: profile.gstEnabled,
          taxPercent: profile.taxPercent,
        });

        const sessionIds = Array.from(
          new Set(
            list
              .map((o) => o.table_session_id)
              .filter((s): s is string => Boolean(s))
          )
        );

        return {
          tableId: g.tableId,
          tableNumber: g.tableNumber,
          tableZone: g.tableZone,
          activeSessionIds: sessionIds,
          orderIds: list.map((o) => o.id),
          orderNumbers: list.map((o) => o.order_number),
          oldestOrderAt: list[0]?.created_at || new Date().toISOString(),
          latestOrderAt:
            list[list.length - 1]?.created_at || new Date().toISOString(),
          hasInProgressKitchen: list.some((o) =>
            ["approved", "preparing"].includes(o.status)
          ),
          items: mergeOrderItemsIntoSnapshot(list),
          subtotal: calc.subtotal,
          serviceChargePercent: calc.serviceChargePercent,
          serviceChargeAmount: calc.serviceChargeAmount,
          gstEnabled: calc.gstEnabled,
          taxPercent: calc.taxPercent,
          taxAmount: calc.taxAmount,
          grandTotal: calc.grandTotal,
        };
      }
    );

    const recentBills: SettledBillRecord[] = (billsRes.data || []).map((b) => {
      const tbl = Array.isArray(b.restaurant_tables)
        ? b.restaurant_tables[0]
        : b.restaurant_tables;
      return {
        id: b.id,
        billNumber: b.bill_number || `BILL-${b.id.slice(0, 6).toUpperCase()}`,
        tableId: b.table_id ?? null,
        tableNumber: tbl?.table_number || "-",
        tableZone: tbl?.zone || "Main Hall",
        subtotal: Number(b.subtotal) || 0,
        discountAmount: Number(b.discount_amount) || 0,
        serviceChargePercent: Number(b.service_charge_percent) || 0,
        serviceChargeAmount: Number(b.service_charge_amount) || 0,
        gstEnabled: Boolean(b.gst_enabled),
        taxPercent: Number(b.tax_percent) || 0,
        taxAmount: Number(b.tax_amount) || 0,
        grandTotal: Number(b.grand_total) || 0,
        paymentStatus: b.payment_status,
        paymentMethod: b.payment_method,
        paymentReference: b.payment_reference ?? null,
        customerName: b.customer_name ?? null,
        customerPhone: b.customer_phone ?? null,
        notes: b.notes ?? null,
        paidAt: b.paid_at || b.created_at,
        items: Array.isArray(b.items_snapshot)
          ? (b.items_snapshot as BillSnapshotItem[])
          : [],
      };
    });

    return NextResponse.json({
      ok: true,
      profile,
      openTables,
      recentBills,
    });
  } catch (err) {
    console.error("Load bills error:", err);
    return NextResponse.json(
      { error: "Failed to load table bills." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner", "cashier"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = settleBillSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid billing input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const [tableRes, settingsRes, ordersRes] = await Promise.all([
      admin
        .from("restaurant_tables")
        .select("id, table_number, zone")
        .eq("id", d.tableId)
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select(
          "currency_symbol, gst_enabled, tax_percent, service_charge_percent"
        )
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      admin
        .from("orders")
        .select(
          `
          id,
          order_number,
          status,
          subtotal,
          table_session_id,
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
        .eq("restaurant_id", restaurantId)
        .eq("table_id", d.tableId)
        .eq("is_billed", false)
        .in("status", ["approved", "preparing", "ready", "served"]),
    ]);

    if (!tableRes.data) {
      return NextResponse.json(
        { error: "Table not found in your restaurant." },
        { status: 404 }
      );
    }

    const unbilledOrders = ordersRes.data || [];
    if (unbilledOrders.length === 0) {
      return NextResponse.json(
        {
          error: `No unbilled active orders found for Table ${tableRes.data.table_number}.`,
        },
        { status: 409 }
      );
    }

    const rawSubtotal = unbilledOrders.reduce(
      (sum, o) => sum + (Number(o.subtotal) || 0),
      0
    );

    const calc = calculateBillTotals({
      subtotal: rawSubtotal,
      discountAmount: d.discountAmount,
      serviceChargePercent: Number(settingsRes.data?.service_charge_percent) || 0,
      gstEnabled: Boolean(settingsRes.data?.gst_enabled),
      taxPercent: Number(settingsRes.data?.tax_percent) || 0,
    });

    // Count today's bills for clean sequential invoice numbering
    const todayStartIso = new Date(
      Date.now() - 24 * 60 * 60 * 1000
    ).toISOString();
    const { count: recentCount } = await admin
      .from("bills")
      .select("id", { count: "exact", head: true })
      .eq("restaurant_id", restaurantId)
      .gte("created_at", todayStartIso);

    const billNumber = buildNextBillNumber(recentCount || 0);
    const itemsSnapshot = mergeOrderItemsIntoSnapshot(unbilledOrders);
    const orderIds = unbilledOrders.map((o) => o.id);
    const sessionIds = Array.from(
      new Set(
        unbilledOrders
          .map((o) => o.table_session_id)
          .filter((s): s is string => Boolean(s))
      )
    );
    const primarySessionId = sessionIds[0] || null;
    const nowIso = new Date().toISOString();

    // 1. Insert Paid Bill Record
    const { data: createdBill, error: billErr } = await admin
      .from("bills")
      .insert({
        restaurant_id: restaurantId,
        table_id: d.tableId,
        table_session_id: primarySessionId,
        bill_number: billNumber,
        subtotal: calc.subtotal,
        discount_amount: calc.discountAmount,
        service_charge_percent: calc.serviceChargePercent,
        service_charge_amount: calc.serviceChargeAmount,
        gst_enabled: calc.gstEnabled,
        tax_percent: calc.taxPercent,
        tax_amount: calc.taxAmount,
        grand_total: calc.grandTotal,
        payment_status: "paid",
        payment_method: d.paymentMethod,
        payment_reference: d.paymentReference || null,
        paid_at: nowIso,
        settled_by: guard.auth.userId,
        items_snapshot: itemsSnapshot,
        order_ids: orderIds,
        customer_name: d.customerName || null,
        customer_phone: d.customerPhone || null,
        notes: d.notes || null,
      })
      .select("id, bill_number, paid_at")
      .single();

    if (billErr || !createdBill) {
      return NextResponse.json(
        { error: billErr?.message || "Failed to generate bill." },
        { status: 500 }
      );
    }

    // 2. Link & Mark all included orders as billed + paid (+ serve ready orders)
    const readyOrderIds = unbilledOrders
      .filter((o) => o.status === "ready")
      .map((o) => o.id);

    const ops: Array<PromiseLike<unknown>> = [
      admin
        .from("orders")
        .update({
          bill_id: createdBill.id,
          is_billed: true,
          payment_status: "paid",
        })
        .in("id", orderIds)
        .eq("restaurant_id", restaurantId),
      admin
        .from("waiter_calls")
        .update({ status: "resolved", resolved_at: nowIso })
        .eq("restaurant_id", restaurantId)
        .eq("table_id", d.tableId)
        .in("status", ["open", "acknowledged"]),
    ];

    if (readyOrderIds.length > 0) {
      ops.push(
        admin
          .from("orders")
          .update({ status: "served" })
          .in("id", readyOrderIds)
          .eq("restaurant_id", restaurantId)
      );
    }

    if (d.closeTableSession) {
      ops.push(
        admin
          .from("table_sessions")
          .update({ status: "closed", closed_at: nowIso })
          .eq("restaurant_id", restaurantId)
          .eq("table_id", d.tableId)
          .in("status", ["pending_otp", "verified", "active"])
      );
    }

    await Promise.all(ops);

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: guard.auth.membership.roleCode,
      action: "bill.settled",
      entityType: "bill",
      entityId: createdBill.id,
      metadata: {
        billNumber,
        tableNumber: tableRes.data.table_number,
        orderCount: orderIds.length,
        grandTotal: calc.grandTotal,
        paymentMethod: d.paymentMethod,
        sessionClosed: d.closeTableSession,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    const billRecord: SettledBillRecord = {
      id: createdBill.id,
      billNumber: createdBill.bill_number,
      tableId: d.tableId,
      tableNumber: tableRes.data.table_number,
      tableZone: tableRes.data.zone || "Main Hall",
      subtotal: calc.subtotal,
      discountAmount: calc.discountAmount,
      serviceChargePercent: calc.serviceChargePercent,
      serviceChargeAmount: calc.serviceChargeAmount,
      gstEnabled: calc.gstEnabled,
      taxPercent: calc.taxPercent,
      taxAmount: calc.taxAmount,
      grandTotal: calc.grandTotal,
      paymentStatus: "paid",
      paymentMethod: d.paymentMethod,
      paymentReference: d.paymentReference || null,
      customerName: d.customerName || null,
      customerPhone: d.customerPhone || null,
      notes: d.notes || null,
      paidAt: createdBill.paid_at || nowIso,
      items: itemsSnapshot,
    };

    return NextResponse.json({ ok: true, bill: billRecord }, { status: 201 });
  } catch (err) {
    console.error("Settle bill error:", err);
    return NextResponse.json(
      { error: "Unexpected error while settling table bill." },
      { status: 500 }
    );
  }
}
