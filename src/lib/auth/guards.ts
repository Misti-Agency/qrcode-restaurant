import "server-only";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { AppRole } from "@/types/database";

export type RestaurantStatus =
  | "active"
  | "trial"
  | "inactive"
  | "suspended"
  | "closed"
  | "pending_approval";

export interface AuthMembership {
  id: string;
  restaurantId: string;
  roleCode: Exclude<AppRole, "super_admin">;
  isActive: boolean;
  restaurant: {
    id: string;
    name: string;
    slug: string;
    status: RestaurantStatus;
    primaryColor: string;
  };
}

export interface AuthContext {
  userId: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
  membership: AuthMembership | null;
}

export function getRoleHomePath(auth: AuthContext): string {
  if (auth.isSuperAdmin) return "/admin";
  if (!auth.membership) return "/login?error=no_role";
  if (!["active", "trial"].includes(auth.membership.restaurant.status)) {
    return "/login?error=suspended";
  }

  switch (auth.membership.roleCode) {
    case "owner":
      return "/owner";
    case "cashier":
      return "/cashier";
    case "kitchen":
      return "/kitchen";
    case "waiter":
      return "/waiter";
    default:
      return "/login";
  }
}

export async function getCurrentAuthContext(): Promise<AuthContext | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, full_name, email, is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  const { data: memberRows } = await supabase
    .from("restaurant_members")
    .select(
      `
      id,
      restaurant_id,
      role_code,
      is_active,
      restaurants (
        id,
        name,
        slug,
        status,
        primary_color
      )
    `
    )
    .eq("user_id", user.id)
    .eq("is_active", true)
    .limit(1);

  const row = memberRows?.[0];
  const rawRestaurant = row
    ? Array.isArray(row.restaurants)
      ? row.restaurants[0]
      : row.restaurants
    : null;

  const membership: AuthMembership | null =
    row && rawRestaurant
      ? {
          id: row.id,
          restaurantId: row.restaurant_id,
          roleCode: row.role_code as Exclude<AppRole, "super_admin">,
          isActive: row.is_active,
          restaurant: {
            id: rawRestaurant.id,
            name: rawRestaurant.name,
            slug: rawRestaurant.slug,
            status: rawRestaurant.status as RestaurantStatus,
            primaryColor: rawRestaurant.primary_color,
          },
        }
      : null;

  return {
    userId: user.id,
    email: profile?.email || user.email || "",
    fullName: profile?.full_name || user.email || "User",
    isSuperAdmin: Boolean(profile?.is_super_admin),
    membership,
  };
}

export async function requireSuperAdminPage(): Promise<AuthContext> {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login");
  if (!auth.isSuperAdmin) redirect(getRoleHomePath(auth));
  return auth;
}

export async function requireRestaurantRolePage(
  allowedRoles: Array<Exclude<AppRole, "super_admin">>
): Promise<AuthContext & { membership: AuthMembership }> {
  const auth = await getCurrentAuthContext();
  if (!auth) redirect("/login");

  if (!auth.membership) {
    if (auth.isSuperAdmin) redirect("/admin");
    redirect("/login?error=no_role");
  }

  if (!["active", "trial"].includes(auth.membership.restaurant.status)) {
    redirect("/login?error=suspended");
  }

  if (!allowedRoles.includes(auth.membership.roleCode)) {
    redirect(getRoleHomePath(auth));
  }

  return {
    ...auth,
    membership: auth.membership,
  };
}

export async function requireSuperAdminApi(): Promise<
  { ok: true; auth: AuthContext } | { ok: false; status: number; error: string }
> {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  if (!auth.isSuperAdmin) {
    return { ok: false, status: 403, error: "Super Admin access required." };
  }
  return { ok: true, auth };
}

export async function requireRestaurantRoleApi(
  allowedRoles: Array<Exclude<AppRole, "super_admin">>
): Promise<
  | { ok: true; auth: AuthContext & { membership: AuthMembership } }
  | { ok: false; status: number; error: string }
> {
  const auth = await getCurrentAuthContext();
  if (!auth) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  if (!auth.membership) {
    return { ok: false, status: 403, error: "No active restaurant membership." };
  }
  if (!["active", "trial"].includes(auth.membership.restaurant.status)) {
    return {
      ok: false,
      status: 403,
      error: "This restaurant account is currently inactive or suspended.",
    };
  }
  if (!allowedRoles.includes(auth.membership.roleCode)) {
    return { ok: false, status: 403, error: "Insufficient role permissions." };
  }
  return {
    ok: true,
    auth: { ...auth, membership: auth.membership },
  };
}
