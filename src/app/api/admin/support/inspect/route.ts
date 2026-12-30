import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const inspectSchema = z.object({
  restaurantId: z.string().uuid(),
  ticketId: z.string().uuid().optional().nullable(),
  reason: z
    .string()
    .trim()
    .min(5, "Provide a support reason (min 5 chars) before opening Read-Only Support View.")
    .max(240),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = inspectSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid inspection request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const ip = getClientIpFromHeaders(request.headers);

  const { data: logRow, error } = await admin
    .from("support_access_logs")
    .insert({
      admin_id: guard.auth.userId,
      admin_name: guard.auth.fullName,
      restaurant_id: d.restaurantId,
      ticket_id: d.ticketId || null,
      access_reason: d.reason,
      access_mode: "read_only",
      ip_address: ip,
    })
    .select("id")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: d.restaurantId,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "support.readonly_access_granted",
    entityType: "restaurant",
    entityId: d.restaurantId,
    metadata: {
      accessMode: "read_only",
      reason: d.reason,
      ticketId: d.ticketId || null,
      supportLogId: logRow.id,
    },
    ipAddress: ip,
  });

  return NextResponse.json({
    ok: true,
    inspectUrl: `/admin/support/inspect/${d.restaurantId}?logId=${logRow.id}`,
  });
}
