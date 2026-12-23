import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";

async function KitchenContent() {
  const auth = await requireRestaurantRolePage(["owner", "kitchen"]);
  const isOwner = auth.membership.roleCode === "owner";

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Kitchen Display Board"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={
          isOwner
            ? [
                { label: "Owner Panel & Charts", href: "/owner" },
                { label: "Cashier Monitor", href: "/cashier" },
                { label: "Kitchen Monitor", href: "/kitchen" },
                { label: "Waiter Monitor", href: "/waiter" },
              ]
            : []
        }
      />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6">
          <h2 className="text-2xl font-bold text-white">
            Kitchen Board Ready (Protected)
          </h2>
          <p className="mt-2 text-base text-slate-300">
            Large-text approved orders, Preparing/Ready buttons, and delay timers
            will go live here in Phase 7. Kitchen accounts have zero access to
            sales charts, bills, or settings.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function KitchenPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-400">
          Loading Kitchen display...
        </div>
      }
    >
      <KitchenContent />
    </Suspense>
  );
}
