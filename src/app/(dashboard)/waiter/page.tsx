import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";

async function WaiterContent() {
  const auth = await requireRestaurantRolePage(["owner", "waiter"]);
  const isOwner = auth.membership.roleCode === "owner";

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Waiter & Floor Operations"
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
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-xl font-bold text-slate-900">
            Waiter Dashboard Ready (Protected)
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Active tables, waiter calls, table OTP codes, Ready alerts, and Mark
            Served buttons will go live here in Phase 7. Waiter accounts have
            zero access to sales charts or bills.
          </p>
        </div>
      </main>
    </div>
  );
}

export default function WaiterPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Waiter dashboard...
        </div>
      }
    >
      <WaiterContent />
    </Suspense>
  );
}
