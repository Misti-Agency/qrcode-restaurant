import { Suspense } from "react";
import { Banknote, BellRing, CreditCard, KeyRound, QrCode, ShoppingBag, Wallet } from "lucide-react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { computeCashierTodaySplit } from "@/lib/analytics/sales";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function CashierContent() {
  const auth = await requireRestaurantRolePage(["owner", "cashier"]);
  const isOwner = auth.membership.roleCode === "owner";
  const restaurantId = auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const sinceIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  const [billsRes, otpSessionsRes, ordersRes, callsRes] = await Promise.all([
    admin
      .from("bills")
      .select(
        "subtotal, tax_amount, grand_total, payment_status, payment_method, paid_at, created_at"
      )
      .eq("restaurant_id", restaurantId)
      .eq("payment_status", "paid")
      .gte("created_at", sinceIso),
    admin
      .from("table_sessions")
      .select("id, otp_code, status, created_at, restaurant_tables(table_number)")
      .eq("restaurant_id", restaurantId)
      .eq("status", "pending_otp")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(12),
    admin
      .from("orders")
      .select(
        "id, order_number, status, subtotal, security_mode_used, risk_score, risk_flags, created_at, restaurant_tables(table_number), order_items(item_name_snapshot, variant_name_snapshot, quantity)"
      )
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(15),
    admin
      .from("waiter_calls")
      .select("id, reason, status, created_at, restaurant_tables(table_number)")
      .eq("restaurant_id", restaurantId)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  const todaySplit = computeCashierTodaySplit(billsRes.data || []);
  const pendingOtps = otpSessionsRes.data || [];
  const recentOrders = ordersRes.data || [];
  const openCalls = callsRes.data || [];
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
            ? OWNER_NAV_ITEMS
            : [{ label: "Cashier Counter", href: "/cashier" }]
        }
      />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Strict Today-Only Counter Collection */}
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

        {/* Active Table OTPs (Mode 1 Strict OTP) */}
        {pendingOtps.length > 0 && (
          <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
            <div className="flex items-center gap-2 text-amber-900">
              <KeyRound className="h-5 w-5 text-amber-700" />
              <h3 className="text-base font-extrabold">
                Active Table OTP Codes ({pendingOtps.length})
              </h3>
            </div>
            <p className="mt-1 text-xs text-amber-800">
              Share this 4-digit code with guests seated at the table to confirm their order.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {pendingOtps.map((s) => {
                const tbl = Array.isArray(s.restaurant_tables)
                  ? s.restaurant_tables[0]
                  : s.restaurant_tables;
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-amber-300 bg-white p-3 text-center shadow-2xs"
                  >
                    <p className="text-xs font-bold text-slate-600">
                      Table {tbl?.table_number || "-"}
                    </p>
                    <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest text-amber-700">
                      {s.otp_code}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Open Waiter Calls */}
        {openCalls.length > 0 && (
          <section className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
            <div className="flex items-center gap-2 text-orange-900">
              <BellRing className="h-4 w-4 text-orange-600" />
              <h3 className="text-sm font-bold">
                Active Table Calls ({openCalls.length})
              </h3>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {openCalls.map((c) => {
                const tbl = Array.isArray(c.restaurant_tables)
                  ? c.restaurant_tables[0]
                  : c.restaurant_tables;
                return (
                  <span
                    key={c.id}
                    className="rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800"
                  >
                    Table {tbl?.table_number || "-"}: {c.reason}
                  </span>
                );
              })}
            </div>
          </section>
        )}

        {/* Live Incoming Orders Feed (Full Approve/Reject & Billing Controls come in Phases 7 & 8) */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShoppingBag className="h-5 w-5 text-orange-600" />
              <h3 className="text-base font-bold text-slate-900">
                Recent Incoming QR Orders ({recentOrders.length})
              </h3>
            </div>
            <span className="text-xs text-slate-500">
              Real-time Accept/Reject buttons &amp; audio alerts activate in Phase 7
            </span>
          </div>

          {recentOrders.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No customer orders yet. Scan a table QR and place a test order!
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {recentOrders.map((o) => {
                const tbl = Array.isArray(o.restaurant_tables)
                  ? o.restaurant_tables[0]
                  : o.restaurant_tables;
                const items = Array.isArray(o.order_items) ? o.order_items : [];
                return (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900">
                          #{o.order_number}
                        </span>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-700">
                          Table {tbl?.table_number || "-"}
                        </span>
                        <span className="rounded-full bg-orange-100 px-2.5 py-0.5 font-bold uppercase text-orange-800">
                          {o.status.replace(/_/g, " ")}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {o.security_mode_used || "manual"} (risk: {o.risk_score})
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">
                        {items
                          .map(
                            (i) =>
                              `${i.quantity}× ${i.item_name_snapshot}${
                                i.variant_name_snapshot
                                  ? ` (${i.variant_name_snapshot})`
                                  : ""
                              }`
                          )
                          .join(", ")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-extrabold text-slate-900">
                        {fmt(Number(o.subtotal) || 0)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {new Date(o.created_at).toLocaleTimeString("en-IN", {
                          timeZone: "Asia/Kolkata",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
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
