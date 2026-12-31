import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  OwnerBranchesWorkspace,
  type OwnerBranchItem,
} from "@/components/owner/OwnerBranchesWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";
import { getRestaurantPlanLimits } from "@/lib/billing/planLimits";

export const dynamic = "force-dynamic";

async function OwnerBranchesContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const restaurantId = auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const [limits, branchesRes] = await Promise.all([
    getRestaurantPlanLimits(restaurantId),
    admin
      .from("restaurant_branches")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("is_primary", { ascending: false })
      .order("created_at", { ascending: true }),
  ]);

  const branches: OwnerBranchItem[] = (branchesRes.data || []).map((b) => ({
    id: b.id,
    branchCode: b.branch_code ?? null,
    branchName: b.branch_name,
    address: b.address ?? null,
    city: b.city ?? null,
    stateProvince: b.state_province ?? null,
    contactPhone: b.contact_phone ?? null,
    managerName: b.manager_name ?? null,
    openingHours: b.opening_hours ?? null,
    isPrimary: Boolean(b.is_primary),
    status: b.status || "active",
    createdAt: b.created_at,
  }));

  const canAddBranches =
    limits.featureFlags.multi_branch === true &&
    (limits.maxBranches === null || limits.maxBranches > 1);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Multi-Branch Restaurant Management"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      <OwnerBranchesWorkspace
        initialBranches={branches}
        planName={limits.planName}
        canAddBranches={canAddBranches}
        maxBranches={limits.maxBranches}
      />
    </div>
  );
}

export default function OwnerBranchesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Branches...
        </div>
      }
    >
      <OwnerBranchesContent />
    </Suspense>
  );
}
