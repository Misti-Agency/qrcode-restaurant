import { Suspense } from "react";
import { BellRing, KeyRound } from "lucide-react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";

export const dynamic = "force-dynamic";

async function WaiterContent() {
  const auth = await requireRestaurantRolePage(["owner", "waiter"]);
  const isOwner = auth.membership.roleCode === "owner";
  const restaurantId = auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();
  const nowIso = new Date().toISOString();

  const [otpSessionsRes, callsRes] = await Promise.all([
    admin
      .from("table_sessions")
      .select("id, otp_code, created_at, restaurant_tables(table_number)")
      .eq("restaurant_id", restaurantId)
      .eq("status", "pending_otp")
      .gt("expires_at", nowIso)
      .order("created_at", { ascending: false })
      .limit(12),
    admin
      .from("waiter_calls")
      .select("id, reason, created_at, restaurant_tables(table_number)")
      .eq("restaurant_id", restaurantId)
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  const pendingOtps = otpSessionsRes.data || [];
  const openCalls = callsRes.data || [];

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Waiter & Floor Operations"
        userName={auth.fullName}
        roleBadge={auth.membership.roleCode.toUpperCase()}
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={isOwner ? OWNER_NAV_ITEMS : []}
      />
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        {pendingOtps.length > 0 && (
          <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
            <div className="flex items-center gap-2 text-amber-900">
              <KeyRound className="h-5 w-5 text-amber-700" />
              <h2 className="text-base font-extrabold">
                Active Table OTPs ({pendingOtps.length})
              </h2>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {pendingOtps.map((s) => {
                const tbl = Array.isArray(s.restaurant_tables)
                  ? s.restaurant_tables[0]
                  : s.restaurant_tables;
                return (
                  <div
                    key={s.id}
                    className="rounded-xl border border-amber-300 bg-white p-3 text-center"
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

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <BellRing className="h-5 w-5 text-orange-600" />
            <h2 className="text-base font-bold text-slate-900">
              Open Table Calls ({openCalls.length})
            </h2>
          </div>
          {openCalls.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">
              No active waiter calls right now. Full interactive Ready-to-Serve
              &amp; Resolve buttons activate in Phase 7.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {openCalls.map((c) => {
                const tbl = Array.isArray(c.restaurant_tables)
                  ? c.restaurant_tables[0]
                  : c.restaurant_tables;
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl border border-orange-200 bg-orange-50/50 px-4 py-3 text-sm"
                  >
                    <span className="font-bold text-slate-900">
                      Table {tbl?.table_number || "-"} — {c.reason}
                    </span>
                    <span className="text-xs text-slate-500">
                      {new Date(c.created_at).toLocaleTimeString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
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
