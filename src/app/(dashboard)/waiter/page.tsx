import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";

async function WaiterContent() {
  const auth = await requireRestaurantRolePage(["owner", "waiter"]);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Waiter & Floor Operations"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
      />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="text-xl font-bold text-slate-900">
            Waiter Dashboard Ready (Protected)
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Role guard verified! Active tables, waiter call alerts, table OTP
            codes, Ready notifications, and Mark Served buttons will go live
            here in Phase 7.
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