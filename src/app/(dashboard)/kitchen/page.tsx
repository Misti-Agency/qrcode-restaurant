import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { fetchRestaurantLiveFeed } from "@/lib/ops/liveFeedServer";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { KitchenLiveBoard } from "@/components/ops/KitchenLiveBoard";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function KitchenContent() {
  const auth = await requireRestaurantRolePage(["owner", "kitchen"]);
  const isOwner = auth.membership.roleCode === "owner";

  const initialData = await fetchRestaurantLiveFeed({
    restaurantId: auth.membership.restaurantId,
    includeCashierSplit: false,
  });

  return (
    <div className="min-h-screen bg-slate-950">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Live Kitchen Display System (KDS)"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={
          isOwner
            ? OWNER_NAV_ITEMS
            : [{ label: "Kitchen Display", href: "/kitchen" }]
        }
      />
      <KitchenLiveBoard initialData={initialData} />
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-950 p-8 text-center text-sm text-slate-400">
          Loading Kitchen Display Board...
        </div>
      }
    >
      <KitchenContent />
    </Suspense>
  );
}
