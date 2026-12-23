import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const statusSchema = z.object({
  status: z.enum(["active", "suspended"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = statusSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Status must be 'active' or 'suspended'." },
        { status: 400 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: updated, error } = await admin
      .from("restaurants")
      .update({ status: parsed.data.status })
      .eq("id", id)
      .select("id, name, slug, status")
      .maybeSingle();

    if (error || !updated) {
      return NextResponse.json(
        { error: "Restaurant not found or update failed." },
        { status: 404 }
      );
    }

    await writeAuditLog({
      restaurantId: updated.id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action:
        parsed.data.status === "suspended"
          ? "restaurant.suspended"
          : "restaurant.restored",
      entityType: "restaurant",
      entityId: updated.id,
      metadata: { restaurantName: updated.name, newStatus: updated.status },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, restaurant: updated });
  } catch (err) {
    console.error("Update restaurant status error:", err);
    return NextResponse.json(
      { error: "Failed to update restaurant status." },
      { status: 500 }
    );
  }
}