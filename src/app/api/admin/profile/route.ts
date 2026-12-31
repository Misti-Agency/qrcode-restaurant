import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getAdminRoleAndPermissions } from "@/lib/admin/rbac";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  newPassword: z
    .string()
    .min(10, "New admin password must be at least 10 characters.")
    .max(128)
    .optional()
    .or(z.literal("")),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [rbacInfo, recentLogsRes] = await Promise.all([
    getAdminRoleAndPermissions(guard.auth.userId),
    admin
      .from("audit_logs")
      .select("id, action, entity_type, ip_address, created_at")
      .eq("actor_id", guard.auth.userId)
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  return NextResponse.json({
    ok: true,
    profile: {
      userId: guard.auth.userId,
      fullName: guard.auth.fullName,
      email: guard.auth.email,
      roleCode: rbacInfo?.roleCode || "super_admin",
      regionScope: rbacInfo?.regionScope || "GLOBAL",
      permissions: rbacInfo?.permissions || null,
    },
    recentActivity: recentLogsRes.data || [],
  });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid profile input." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  await admin
    .from("profiles")
    .update({ full_name: d.fullName })
    .eq("id", guard.auth.userId);

  if (d.newPassword && d.newPassword.length >= 10) {
    const { error: pwErr } = await admin.auth.admin.updateUserById(
      guard.auth.userId,
      { password: d.newPassword }
    );
    if (pwErr) {
      return NextResponse.json({ error: pwErr.message }, { status: 400 });
    }
  }

  await writeAuditLog({
    restaurantId: null,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: d.newPassword ? "admin.password_and_profile_updated" : "admin.profile_updated",
    entityType: "profile",
    entityId: guard.auth.userId,
    metadata: { fullName: d.fullName, passwordChanged: Boolean(d.newPassword) },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
