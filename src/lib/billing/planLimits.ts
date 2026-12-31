import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface EffectivePlanLimits {
  planCode: string;
  planName: string;
  status: string;
  maxBranches: number | null; // null = unlimited
  maxTables: number | null;   // null = unlimited
  maxStaff: number | null;    // null = unlimited
  featureFlags: Record<string, boolean>;
}

const DEFAULT_FALLBACK_LIMITS: EffectivePlanLimits = {
  planCode: "growth",
  planName: "Growth Plan (Trial/Default)",
  status: "trialing",
  maxBranches: 1,
  maxTables: null,
  maxStaff: null,
  featureFlags: {
    digital_menu: true,
    qr_ordering: true,
    kds: true,
    billing_invoices: true,
    staff_roles: true,
    data_export: true,
    customer_management: false,
    advanced_analytics: false,
    multi_branch: false,
    priority_support: true,
  },
};

export async function getRestaurantPlanLimits(
  restaurantId: string
): Promise<EffectivePlanLimits> {
  const admin = createAdminSupabaseClient();

  const { data: sub } = await admin
    .from("subscriptions")
    .select(
      `
      plan_code,
      plan_name,
      status,
      agreement_snapshot,
      subscription_plans (
        plan_code,
        name,
        max_branches,
        max_tables,
        max_staff,
        feature_flags
      )
    `
    )
    .eq("restaurant_id", restaurantId)
    .in("status", ["active", "trialing", "past_due"])
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!sub) {
    return DEFAULT_FALLBACK_LIMITS;
  }

  const plan = Array.isArray(sub.subscription_plans)
    ? sub.subscription_plans[0]
    : sub.subscription_plans;
  const snap = (sub.agreement_snapshot || {}) as Record<string, unknown>;

  const parseLimit = (v: unknown): number | null => {
    if (v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  return {
    planCode: plan?.plan_code || sub.plan_code || "growth",
    planName: plan?.name || sub.plan_name || "Active Plan",
    status: sub.status,
    maxBranches:
      "maxBranches" in snap
        ? parseLimit(snap.maxBranches)
        : parseLimit(plan?.max_branches),
    maxTables:
      "maxTables" in snap
        ? parseLimit(snap.maxTables)
        : parseLimit(plan?.max_tables),
    maxStaff:
      "maxStaff" in snap
        ? parseLimit(snap.maxStaff)
        : parseLimit(plan?.max_staff),
    featureFlags: {
      ...DEFAULT_FALLBACK_LIMITS.featureFlags,
      ...((plan?.feature_flags as Record<string, boolean>) || {}),
      ...((snap.featureFlags as Record<string, boolean>) || {}),
    },
  };
}

export async function checkTableLimit(
  restaurantId: string,
  addingCount = 1
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const limits = await getRestaurantPlanLimits(restaurantId);
  if (limits.maxTables === null) return { allowed: true };

  const admin = createAdminSupabaseClient();
  const { count } = await admin
    .from("restaurant_tables")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurantId);

  const current = count || 0;
  if (current + addingCount > limits.maxTables) {
    return {
      allowed: false,
      error: `Your ${limits.planName} allows up to ${limits.maxTables} Tables / QR Codes (currently ${current}). Upgrade to Growth Plan for unlimited tables.`,
    };
  }
  return { allowed: true };
}

export async function checkStaffLimit(
  restaurantId: string
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const limits = await getRestaurantPlanLimits(restaurantId);
  if (limits.featureFlags.staff_roles === false || limits.maxStaff === 1) {
    return {
      allowed: false,
      error: `Your ${limits.planName} includes 1 Owner Account only. Upgrade to Growth Plan to add Cashier, Kitchen & Waiter staff accounts.`,
    };
  }
  if (limits.maxStaff === null) return { allowed: true };

  const admin = createAdminSupabaseClient();
  const { count } = await admin
    .from("restaurant_members")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true);

  if ((count || 0) >= limits.maxStaff) {
    return {
      allowed: false,
      error: `Your ${limits.planName} allows up to ${limits.maxStaff} active staff accounts. Upgrade your plan to add more staff.`,
    };
  }
  return { allowed: true };
}

export async function checkFeatureAccess(
  restaurantId: string,
  featureKey: string,
  friendlyName: string
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const limits = await getRestaurantPlanLimits(restaurantId);
  if (limits.featureFlags[featureKey] === false) {
    return {
      allowed: false,
      error: `${friendlyName} is not included in your ${limits.planName}. Upgrade to Growth or Pro Plan to unlock this feature.`,
    };
  }
  return { allowed: true };
}

export async function checkBranchLimit(
  restaurantId: string
): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const limits = await getRestaurantPlanLimits(restaurantId);
  if (limits.featureFlags.multi_branch === false || limits.maxBranches === 1) {
    return {
      allowed: false,
      error: `Your ${limits.planName} supports 1 Restaurant Branch only. Upgrade to Enterprise Plan to open and manage multiple branches.`,
    };
  }
  if (limits.maxBranches === null) return { allowed: true };

  const admin = createAdminSupabaseClient();
  const { count } = await admin
    .from("restaurant_branches")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurantId)
    .neq("status", "closed");

  if ((count || 0) >= limits.maxBranches) {
    return {
      allowed: false,
      error: `Your ${limits.planName} allows up to ${limits.maxBranches} active branches. Contact Misti Agency to expand your branch quota.`,
    };
  }
  return { allowed: true };
}
