import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const branchSchema = z.object({
  branchName: z.string().trim().min(2).max(100),
  address: z.string().trim().max(300).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  stateProvince: z.string().trim().max(80).optional().default(""),
  countryCode: z.string().trim().min(2).max(5).default("IN"),
  contactPhone: z.string().trim().max(30).optional().default(""),
  managerName: z.string().trim().max(100).optional().default(""),
  timezone: z.string().trim().max(60).default("Asia/Kolkata"),
  openingHours: z.string().trim().max(120).optional().default("10:00 AM - 11:00 PM"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = await request.json();
  const parsed = branchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid branch details." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  const { data: branch, error } = await admin
    .from("restaurant_branches")
    .insert({
      restaurant_id: id,
      branch_name: d.branchName,
      address: d.address || null,
      city: d.city || null,
      state_province: d.stateProvince || null,
      country_code: d.countryCode.toUpperCase(),
      contact_phone: d.contactPhone || null,
      manager_name: d.managerName || null,
      timezone: d.timezone,
      opening_hours: d.openingHours || null,
      is_primary: false,
      status: "active",
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "branch.created",
    entityType: "restaurant_branch",
    entityId: branch.id,
    metadata: { branchCode: branch.branch_code, branchName: branch.branch_name },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true, branch }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = await request.json();
  const branchId = String(body.branchId || "");
  const status = String(body.status || "");

  if (!branchId || !["active", "inactive", "closed"].includes(status)) {
    return NextResponse.json({ error: "Invalid branch status update." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("restaurant_branches")
    .update({
      status,
      closed_at: status === "closed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", branchId)
    .eq("restaurant_id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "branch.status_updated",
    entityType: "restaurant_branch",
    entityId: branchId,
    metadata: { status },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
