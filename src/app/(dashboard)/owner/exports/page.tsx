import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { OwnerExportWorkspace } from "@/components/owner/OwnerExportWorkspace";
import { PlanLockedView } from "@/components/owner/PlanLockedView";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";
import { getRestaurantPlanLimits } from "@/lib/billing/planLimits";

export const dynamic = "force-dynamic";

async function OwnerExportsContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const limits = await getRestaurantPlanLimits(auth.membership.restaurantId);
  const allowed = limits.featureFlags.data_export !== false;

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Authorized Business Reports & Exports"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      {allowed ? (
        <OwnerExportWorkspace restaurantName={auth.membership.restaurant.name} />
      ) : (
        <PlanLockedView
          featureName="Data Export & Business Reports"
          requiredPlan="Growth Plan"
          currentPlanName={limits.planName}
          description="Downloadable CSV/Excel/PDF business reports and complete order history exports are unlocked starting from the Growth Plan."
        />
      )}
    </div>
  );
}

export default function OwnerExportsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Exports...
        </div>
      }
    >
      <OwnerExportsContent />
    </Suspense>
  );
}
