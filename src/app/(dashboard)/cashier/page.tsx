import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { fetchRestaurantLiveFeed } from "@/lib/ops/liveFeedServer";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { CashierLiveWorkspace } from "@/components/ops/CashierLiveWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function CashierContent() {
  const auth = await requireRestaurantRolePage(["owner", "cashier"]);
  const isOwner = auth.membership.roleCode === "owner";

  const initialData = await fetchRestaurantLiveFeed({
    restaurantId: auth.membership.restaurantId,
    includeCashierSplit: true,
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Real-Time Cashier Queue & Counter Monitor"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={
          isOwner
            ? OWNER_NAV_ITEMS
            : [{ label: "Cashier Counter", href: "/cashier" }]
        }
      />
      <CashierLiveWorkspace initialData={initialData} />
    </div>
  );
}

export default function CashierPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Live Cashier Queue...
        </div>
      }
    >
      <CashierContent />
    </Suspense>
  );
}
