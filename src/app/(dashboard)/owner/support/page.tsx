import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { OwnerSupportWorkspace } from "@/components/owner/OwnerSupportWorkspace";
import { OwnerLiveChatWorkspace } from "@/components/owner/OwnerLiveChatWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function OwnerSupportContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Misti Agency Support Tickets"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      <OwnerLiveChatWorkspace />
      <OwnerSupportWorkspace />
    </div>
  );
}

export default function OwnerSupportPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Loading Support...</div>}>
      <OwnerSupportContent />
    </Suspense>
  );
}
