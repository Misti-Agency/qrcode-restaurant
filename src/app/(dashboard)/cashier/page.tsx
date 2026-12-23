import { Suspense } from "react";
import { Banknote, CreditCard, QrCode, Wallet } from "lucide-react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { computeCashierTodaySplit } from "@/lib/analytics/sales";

async function CashierContent() {
  const auth = await requireRestaurantRolePage(["owner", "cashier"]);
  const isOwner = auth.membership.roleCode === "owner";
  const supabase = await createServerSupabaseClient();

  // Only fetch recent bills (last 48h window) and compute STRICTLY TODAY's split on server.
  // Cashier NEVER receives yesterday, monthly, or chart data.
  const sinceIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const { data: recentBills } = await supabase
    .from("bills")
    .select(
      "subtotal, tax_amount, grand_total, payment_status, payment_method, paid_at, created_at"
    )
    .eq("restaurant_id", auth.membership.restaurantId)
    .eq("payment_status", "paid")
    .gte("created_at", sinceIso);

  const todaySplit = computeCashierTodaySplit(recentBills || []);
  const fmt = (n: number) => `₹${n.toFixed(2)}`;

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Cashier & Billing Counter"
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
            : [{ label: "Cashier Counter", href: "/cashier" }]
        }
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Strict Today-Only Counter Collection (Cash / Online UPI / Card) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Today&apos;s Counter Collection Only
              </h2>
              <p className="text-xs text-slate-500">
                Matches your cash drawer &amp; counter payments for today ({todaySplit.todayBillsCount} settled bills). Historical &amp; monthly sales are restricted to Owner.
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
              Today Only
            </span>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
                <span>Cash Received</span>
                <Banknote className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-emerald-900">
                {fmt(todaySplit.cash)}
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
                <span>Online / UPI</span>
                <QrCode className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-blue-900">
                {fmt(todaySplit.counter_upi)}
              </p>
            </div>

            <div className="rounded-xl border border-purple-200 bg-purple-50/60 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-purple-800">
                <span>Card</span>
                <CreditCard className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-purple-900">
                {fmt(todaySplit.counter_card)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                <span>Today Counter Total</span>
                <Wallet className="h-4 w-4" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900">
                {fmt(todaySplit.todayTotal)}
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-base font-bold text-slate-900">
            Live Order Approvals &amp; Table Billing Queue
          </h3>
          <p className="mt-1.5 text-sm text-slate-600">
            Incoming customer orders, table OTP viewer, combined table bills, and
            cash settlement buttons will appear live right here in Phases 7 &amp; 8.
          </p>
        </section>
      </main>
    </div>
  );
}

export default function CashierPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Cashier dashboard...
        </div>
      }
    >
      <CashierContent />
    </Suspense>
  );
}
