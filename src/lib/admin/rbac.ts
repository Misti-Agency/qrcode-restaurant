import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export type AdminPermissionFlag =
  | "can_view"
  | "can_create"
  | "can_edit"
  | "can_approve"
  | "can_suspend"
  | "can_export"
  | "can_export_sensitive"
  | "can_delete";

export async function getAdminRoleAndPermissions(userId: string) {
  const admin = createAdminSupabaseClient();
  const { data: adminRow } = await admin
    .from("admin_users")
    .select(
      `
      id,
      role_code,
      region_scope,
      is_active,
      two_factor_enforced,
      admin_permissions (
        can_view,
        can_create,
        can_edit,
        can_approve,
        can_suspend,
        can_export,
        can_export_sensitive,
        can_delete
      )
    `
    )
    .eq("profile_id", userId)
    .eq("is_active", true)
    .maybeSingle();

  if (adminRow) {
    const perms = Array.isArray(adminRow.admin_permissions)
      ? adminRow.admin_permissions[0]
      : adminRow.admin_permissions;
    return {
      roleCode: adminRow.role_code,
      regionScope: adminRow.region_scope,
      permissions: perms || null,
    };
  }

  // Fallback for primary root Super Admin profile
  const { data: prof } = await admin
    .from("profiles")
    .select("is_super_admin")
    .eq("id", userId)
    .maybeSingle();

  if (prof?.is_super_admin) {
    return {
      roleCode: "super_admin",
      regionScope: "GLOBAL",
      permissions: {
        can_view: true,
        can_create: true,
        can_edit: true,
        can_approve: true,
        can_suspend: true,
        can_export: true,
        can_export_sensitive: true,
        can_delete: true,
      },
    };
  }

  return null;
}

export async function hasAdminPermission(
  userId: string,
  flag: AdminPermissionFlag
): Promise<boolean> {
  const info = await getAdminRoleAndPermissions(userId);
  if (!info || !info.permissions) return false;
  if (info.roleCode === "super_admin") return true;
  return Boolean(info.permissions[flag]);
}
