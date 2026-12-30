import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { fetchRestaurantLiveFeed } from "@/lib/ops/liveFeedServer";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { WaiterLiveBoard } from "@/components/ops/WaiterLiveBoard";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function WaiterContent() {
  const auth = await requireRestaurantRolePage(["owner", "waiter"]);
  const isOwner = auth.membership.roleCode === "owner";

  const initialData = await fetchRestaurantLiveFeed({
    restaurantId: auth.membership.restaurantId,
    includeCashierSplit: false,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Live Waiter & Floor Service Board"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={
          isOwner
            ? OWNER_NAV_ITEMS
            : [{ label: "Waiter Floor", href: "/waiter" }]
        }
      />
      <WaiterLiveBoard initialData={initialData} />
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Waiter Floor Board...
        </div>
      }
    >
      <WaiterContent />
    </Suspense>
  );
}
