import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { OwnerExportWorkspace } from "@/components/owner/OwnerExportWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function OwnerExportsContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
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
      <OwnerExportWorkspace restaurantName={auth.membership.restaurant.name} />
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
