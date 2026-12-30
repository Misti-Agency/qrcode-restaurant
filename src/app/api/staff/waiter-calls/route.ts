import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const waiterCallUpdateSchema = z.object({
  callId: z.string().uuid("Invalid waiter call ID."),
  action: z.enum(["acknowledge", "resolve"]),
});

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner", "cashier", "waiter"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = waiterCallUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const { callId, action } = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const patch: Record<string, unknown> =
      action === "resolve"
        ? { status: "resolved", resolved_at: new Date().toISOString() }
        : { status: "acknowledged" };

    const { data: updated, error } = await admin
      .from("waiter_calls")
      .update(patch)
      .eq("id", callId)
      .eq("restaurant_id", restaurantId)
      .select("id, reason, status")
      .maybeSingle();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!updated) {
      return NextResponse.json(
        { error: "Waiter call not found." },
        { status: 404 }
      );
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: guard.auth.membership.roleCode,
      action: `waiter_call.${action}`,
      entityType: "waiter_call",
      entityId: callId,
      metadata: { reason: updated.reason, status: updated.status },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, status: updated.status });
  } catch (err) {
    console.error("Update waiter call error:", err);
    return NextResponse.json(
      { error: "Failed to update waiter call." },
      { status: 500 }
    );
  }
}
