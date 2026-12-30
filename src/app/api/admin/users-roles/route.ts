import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { hasAdminPermission } from "@/lib/admin/rbac";

export const dynamic = "force-dynamic";

const createAdminUserSchema = z.object({
  action: z.literal("create_admin"),
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email("Valid email required for admin login."),
  roleCode: z.enum([
    "super_admin",
    "platform_admin",
    "finance_admin",
    "support_admin",
    "sales_manager",
    "technical_admin",
    "regional_manager",
    "read_only_admin",
  ]),
  regionScope: z.string().trim().min(2).max(30).default("GLOBAL"),
  twoFactorEnforced: z.boolean().default(true),
});

const updatePermissionsSchema = z.object({
  action: z.literal("update_permissions"),
  roleCode: z.string().trim().min(2),
  can_view: z.boolean(),
  can_create: z.boolean(),
  can_edit: z.boolean(),
  can_approve: z.boolean(),
  can_suspend: z.boolean(),
  can_export: z.boolean(),
  can_export_sensitive: z.boolean(),
  can_delete: z.boolean(),
});

const updateAdminUserSchema = z.object({
  action: z.literal("update_admin_user"),
  adminUserId: z.string().uuid(),
  roleCode: z.string().trim().min(2),
  regionScope: z.string().trim().min(2).max(30),
  isActive: z.boolean(),
});

const postSchema = z.discriminatedUnion("action", [
  createAdminUserSchema,
  updatePermissionsSchema,
  updateAdminUserSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [rolesRes, permsRes, usersRes] = await Promise.all([
    admin.from("admin_roles").select("*").order("role_name", { ascending: true }),
    admin.from("admin_permissions").select("*"),
    admin
      .from("admin_users")
      .select(
        "id, profile_id, role_code, region_scope, two_factor_enforced, two_factor_enabled, is_active, last_login_at, created_at, profiles ( full_name, email, username )"
      )
      .order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    ok: true,
    roles: rolesRes.data || [],
    permissions: permsRes.data || [],
    adminUsers: usersRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const canManage = await hasAdminPermission(guard.auth.userId, "can_edit");
  if (!canManage) {
    return NextResponse.json(
      { error: "Your admin role does not have permission to modify RBAC." },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid RBAC request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const ip = getClientIpFromHeaders(request.headers);

    if (d.action === "update_permissions") {
      if (d.roleCode === "super_admin") {
        return NextResponse.json(
          { error: "Root Super Admin permissions cannot be downgraded." },
          { status: 400 }
        );
      }

      const { error } = await admin
        .from("admin_permissions")
        .update({
          can_view: d.can_view,
          can_create: d.can_create,
          can_edit: d.can_edit,
          can_approve: d.can_approve,
          can_suspend: d.can_suspend,
          can_export: d.can_export,
          can_export_sensitive: d.can_export_sensitive,
          can_delete: d.can_delete,
          updated_at: new Date().toISOString(),
        })
        .eq("role_code", d.roleCode);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "rbac.permissions_updated",
        entityType: "admin_permissions",
        entityId: d.roleCode,
        metadata: d,
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true });
    }

    if (d.action === "update_admin_user") {
      const { error } = await admin
        .from("admin_users")
        .update({
          role_code: d.roleCode,
          region_scope: d.regionScope.toUpperCase(),
          is_active: d.isActive,
          updated_at: new Date().toISOString(),
        })
        .eq("id", d.adminUserId);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "rbac.admin_user_updated",
        entityType: "admin_user",
        entityId: d.adminUserId,
        metadata: { roleCode: d.roleCode, regionScope: d.regionScope, isActive: d.isActive },
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true });
    }

    // create_admin (never stores plaintext password — generates one-time setup link)
    const email = d.email.toLowerCase();
    const randomPw = `MstAdm!${crypto.randomBytes(14).toString("base64url")}8Z`;
    const { data: createdAuth, error: authErr } =
      await admin.auth.admin.createUser({
        email,
        password: randomPw,
        email_confirm: true,
        user_metadata: { full_name: d.fullName, admin_role: d.roleCode },
      });

    if (authErr || !createdAuth.user) {
      return NextResponse.json(
        { error: authErr?.message || "Could not create admin auth user." },
        { status: 400 }
      );
    }

    const userId = createdAuth.user.id;
    const uname = `adm_${email.split("@")[0].replace(/[^a-z0-9]/g, "")}_${Date.now().toString().slice(-4)}`;

    await admin.from("profiles").upsert(
      {
        id: userId,
        full_name: d.fullName,
        email,
        username: uname,
        is_super_admin: true,
      },
      { onConflict: "id" }
    );

    const { data: adminUser, error: insErr } = await admin
      .from("admin_users")
      .insert({
        profile_id: userId,
        role_code: d.roleCode,
        region_scope: d.regionScope.toUpperCase(),
        two_factor_enforced: d.twoFactorEnforced,
        is_active: true,
        created_by: guard.auth.userId,
      })
      .select("*")
      .single();

    if (insErr) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    let setupLink: string | null = null;
    try {
      const origin = new URL(request.url).origin;
      const { data: linkData } = await admin.auth.admin.generateLink({
        type: "recovery",
        email,
        options: { redirectTo: `${origin}/login` },
      });
      setupLink = linkData?.properties?.action_link ?? null;
    } catch {
      setupLink = null;
    }

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "rbac.admin_user_created",
      entityType: "admin_user",
      entityId: adminUser.id,
      metadata: { email, roleCode: d.roleCode, regionScope: d.regionScope },
      ipAddress: ip,
    });

    return NextResponse.json(
      { ok: true, adminUser, setupLink },
      { status: 201 }
    );
  } catch (err) {
    console.error("RBAC API error:", err);
    return NextResponse.json({ error: "RBAC action failed." }, { status: 500 });
  }
}
