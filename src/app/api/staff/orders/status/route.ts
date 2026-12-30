import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const orderActionSchema = z.object({
  orderId: z.string().uuid("Invalid order ID.").optional(),
  sessionId: z.string().uuid("Invalid session ID.").optional(),
  action: z.enum([
    "approve",
    "verify_and_approve",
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

    // Direct manual OTP verification by Cashier/Waiter/Owner for a table session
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

    // Enforce role-to-action authorization
    const roleAllowed: Record<string, string[]> = {
      approve: ["owner", "cashier"],
      verify_and_approve: ["owner", "cashier", "waiter"],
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
      .select("id, order_number, status, table_session_id")
      .eq("id", orderId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!order) {
      return NextResponse.json(
        { error: "Order not found in your restaurant." },
        { status: 404 }
      );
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
