import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  buildNextBillNumber,
  calculateBillTotals,
} from "@/lib/billing/billCalculator";
import type { BillSnapshotItem } from "@/types/billing";

const orderActionSchema = z.object({
  orderId: z.string().uuid("Invalid order ID.").optional(),
  sessionId: z.string().uuid("Invalid session ID.").optional(),
  action: z.enum([
    "approve",
    "verify_and_approve",
    "confirm_payment_and_approve",
    "reject",
    "start_preparing",
    "mark_ready",
    "mark_served",
    "verify_session_otp",
  ]),
  rejectionReason: z.string().trim().max(180).optional(),
});

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi([
    "owner",
    "cashier",
    "kitchen",
    "waiter",
  ]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = orderActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid action request." },
        { status: 400 }
      );
    }

    const { orderId, sessionId, action, rejectionReason } = parsed.data;
    const role = guard.auth.membership.roleCode;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    if (action === "verify_session_otp") {
      if (!["owner", "cashier", "waiter"].includes(role)) {
        return NextResponse.json(
          { error: "Only Cashier, Waiter, or Owner can verify table OTPs." },
          { status: 403 }
        );
      }
      if (!sessionId) {
        return NextResponse.json(
          { error: "sessionId is required." },
          { status: 400 }
        );
      }

      const nowIso = new Date().toISOString();
      const { data: sess } = await admin
        .from("table_sessions")
        .select("id")
        .eq("id", sessionId)
        .eq("restaurant_id", restaurantId)
        .maybeSingle();

      if (!sess) {
        return NextResponse.json(
          { error: "Table session not found." },
          { status: 404 }
        );
      }

      await Promise.all([
        admin
          .from("table_sessions")
          .update({ status: "verified", otp_verified_at: nowIso })
          .eq("id", sessionId)
          .eq("restaurant_id", restaurantId),
        admin
          .from("orders")
          .update({ status: "approved" })
          .eq("restaurant_id", restaurantId)
          .eq("table_session_id", sessionId)
          .eq("status", "pending_otp"),
      ]);

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: role,
        action: "session.verified_by_staff",
        entityType: "table_session",
        entityId: sessionId,
        metadata: { promotedOrdersTo: "approved" },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json({ ok: true });
    }

    if (!orderId) {
      return NextResponse.json(
        { error: "orderId is required." },
        { status: 400 }
      );
    }

    const roleAllowed: Record<string, string[]> = {
      approve: ["owner", "cashier"],
      verify_and_approve: ["owner", "cashier", "waiter"],
      confirm_payment_and_approve: ["owner", "cashier"],
      reject: ["owner", "cashier"],
      start_preparing: ["owner", "kitchen"],
      mark_ready: ["owner", "kitchen"],
      mark_served: ["owner", "waiter", "cashier"],
    };

    if (!roleAllowed[action]?.includes(role)) {
      return NextResponse.json(
        { error: "Your role does not have permission for this action." },
        { status: 403 }
      );
    }

    const { data: order } = await admin
      .from("orders")
      .select(
        `
        id,
        order_number,
        status,
        subtotal,
        table_id,
        table_session_id,
        payment_reference,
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
      .eq("id", orderId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!order) {
      return NextResponse.json(
        { error: "Order not found in your restaurant." },
        { status: 404 }
      );
    }

    // MODE 4 PAY-FIRST: Verify UPI Payment -> Create Paid Bill -> Send straight to Kitchen
    if (action === "confirm_payment_and_approve") {
      if (order.status !== "pending_payment") {
        return NextResponse.json(
          { error: `Order #${order.order_number} is not awaiting payment.` },
          { status: 409 }
        );
      }

      const [{ data: settings }, { count: recentCount }] = await Promise.all([
        admin
          .from("restaurant_settings")
          .select("gst_enabled, tax_percent, service_charge_percent")
          .eq("restaurant_id", restaurantId)
          .maybeSingle(),
        admin
          .from("bills")
          .select("id", { count: "exact", head: true })
          .eq("restaurant_id", restaurantId)
          .gte("created_at", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()),
      ]);

      const calc = calculateBillTotals({
        subtotal: Number(order.subtotal) || 0,
        discountAmount: 0,
        serviceChargePercent: Number(settings?.service_charge_percent) || 0,
        gstEnabled: Boolean(settings?.gst_enabled),
        taxPercent: Number(settings?.tax_percent) || 0,
      });

      const billNumber = buildNextBillNumber(recentCount || 0);
      const rawItems = Array.isArray(order.order_items) ? order.order_items : [];
      const itemsSnapshot: BillSnapshotItem[] = rawItems.map((it) => {
        const addonsArr = Array.isArray(it.addons_snapshot)
          ? (it.addons_snapshot as Array<{ name?: string }>)
          : [];
        return {
          itemName: it.item_name_snapshot,
          variantName: it.variant_name_snapshot ?? null,
          quantity: Number(it.quantity) || 1,
          unitPrice: Number(it.unit_price) || 0,
          addonsTotal: Number(it.addons_total) || 0,
          addonsLabel: addonsArr.map((a) => a.name).filter(Boolean).join(", ") || null,
          lineTotal: Number(it.line_total) || 0,
        };
      });

      const nowIso = new Date().toISOString();
      const { data: createdBill, error: billErr } = await admin
        .from("bills")
        .insert({
          restaurant_id: restaurantId,
          table_id: order.table_id,
          table_session_id: order.table_session_id || null,
          bill_number: billNumber,
          subtotal: calc.subtotal,
          discount_amount: 0,
          service_charge_percent: calc.serviceChargePercent,
          service_charge_amount: calc.serviceChargeAmount,
          gst_enabled: calc.gstEnabled,
          tax_percent: calc.taxPercent,
          tax_amount: calc.taxAmount,
          grand_total: calc.grandTotal,
          payment_status: "paid",
          payment_method: "counter_upi",
          payment_reference: order.payment_reference || "Pay-First UPI",
          paid_at: nowIso,
          settled_by: guard.auth.userId,
          items_snapshot: itemsSnapshot,
          order_ids: [order.id],
          notes: `Pay-First UPI Order #${order.order_number}`,
        })
        .select("id, bill_number")
        .single();

      if (billErr || !createdBill) {
        return NextResponse.json(
          { error: billErr?.message || "Failed to record paid bill." },
          { status: 500 }
        );
      }

      await admin
        .from("orders")
        .update({
          status: "approved",
          payment_status: "paid",
          is_billed: true,
          bill_id: createdBill.id,
        })
        .eq("id", order.id)
        .eq("restaurant_id", restaurantId);

      if (order.table_session_id) {
        await admin
          .from("table_sessions")
          .update({ status: "verified", otp_verified_at: nowIso })
          .eq("id", order.table_session_id)
          .eq("restaurant_id", restaurantId);
      }

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: role,
        action: "order.pay_first_verified",
        entityType: "order",
        entityId: order.id,
        metadata: {
          orderNumber: order.order_number,
          billNumber: createdBill.bill_number,
          grandTotal: calc.grandTotal,
          paymentReference: order.payment_reference || null,
        },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json({
        ok: true,
        status: "approved",
        billNumber: createdBill.bill_number,
      });
    }

    let nextStatus = order.status;
    let shouldVerifySession = false;
    let reasonToSave: string | null | undefined = undefined;

    switch (action) {
      case "approve":
      case "verify_and_approve":
        if (
          !["pending_otp", "needs_check", "pending_approval"].includes(
            order.status
          )
        ) {
          return NextResponse.json(
            { error: `Order #${order.order_number} is already "${order.status}".` },
            { status: 409 }
          );
        }
        nextStatus = "approved";
        shouldVerifySession = true;
        break;

      case "reject":
        if (["served", "rejected", "cancelled"].includes(order.status)) {
          return NextResponse.json(
            { error: `Cannot reject order in "${order.status}" state.` },
            { status: 409 }
          );
        }
        nextStatus = "rejected";
        reasonToSave =
          rejectionReason?.trim() || "Cancelled by restaurant counter";
        break;

      case "start_preparing":
        if (order.status !== "approved") {
          return NextResponse.json(
            {
              error: `Order #${order.order_number} must be Approved before preparing.`,
            },
            { status: 409 }
          );
        }
        nextStatus = "preparing";
        break;

      case "mark_ready":
        if (!["approved", "preparing"].includes(order.status)) {
          return NextResponse.json(
            { error: `Order #${order.order_number} cannot be marked Ready now.` },
            { status: 409 }
          );
        }
        nextStatus = "ready";
        break;

      case "mark_served":
        if (order.status !== "ready") {
          return NextResponse.json(
            { error: `Order #${order.order_number} is not marked Ready yet.` },
            { status: 409 }
          );
        }
        nextStatus = "served";
        break;
    }

    const updatePatch: Record<string, unknown> = { status: nextStatus };
    if (reasonToSave !== undefined) {
      updatePatch.rejection_reason = reasonToSave;
    }

    const { error: updErr } = await admin
      .from("orders")
      .update(updatePatch)
      .eq("id", order.id)
      .eq("restaurant_id", restaurantId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    if (shouldVerifySession && order.table_session_id) {
      await admin
        .from("table_sessions")
        .update({
          status: "verified",
          otp_verified_at: new Date().toISOString(),
        })
        .eq("id", order.table_session_id)
        .eq("restaurant_id", restaurantId);
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: role,
      action: `order.${action}`,
      entityType: "order",
      entityId: order.id,
      metadata: {
        orderNumber: order.order_number,
        previousStatus: order.status,
        newStatus: nextStatus,
        rejectionReason: reasonToSave || null,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, status: nextStatus });
  } catch (err) {
    console.error("Update order status error:", err);
    return NextResponse.json(
      { error: "Failed to update order status." },
      { status: 500 }
    );
  }
}
