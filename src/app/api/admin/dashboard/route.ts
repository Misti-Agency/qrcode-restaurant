import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function resolveDateRange(rangeKey: string, fromParam: string | null, toParam: string | null) {
  const now = new Date();
  const startOfDayUtc = (d: Date) =>
    new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0));

  let start = startOfDayUtc(now);
  let end = now;

  switch (rangeKey) {
    case "today":
      start = startOfDayUtc(now);
      break;
    case "yesterday": {
      const y = new Date(now.getTime() - 86400000);
      start = startOfDayUtc(y);
      end = new Date(start.getTime() + 86400000 - 1);
      break;
    }
    case "last_7_days":
      start = new Date(now.getTime() - 7 * 86400000);
      break;
    case "last_30_days":
      start = new Date(now.getTime() - 30 * 86400000);
      break;
    case "this_month":
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      break;
    case "last_month":
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
      end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 1);
      break;
    case "this_year":
      start = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      break;
    case "custom":
      if (fromParam) start = new Date(fromParam);
      if (toParam) {
        const parsedEnd = new Date(toParam);
        parsedEnd.setUTCHours(23, 59, 59, 999);
        end = parsedEnd;
      }
      break;
    default:
      start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  }

  return { startIso: start.toISOString(), endIso: end.toISOString() };
}

export async function GET(request: Request) {
  const reqStart = Date.now();
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "this_month";
    const { startIso, endIso } = resolveDateRange(
      range,
      searchParams.get("from"),
      searchParams.get("to")
    );

    const now = new Date();
    const todayStartIso = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    ).toISOString();
    const monthStartIso = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
    ).toISOString();
    const next14DaysIso = new Date(now.getTime() + 14 * 86400000).toISOString();

    const admin = createAdminSupabaseClient();
    const dbPingStart = Date.now();

    const [
      restRes,
      branchesCountRes,
      tablesCountRes,
      qrCountRes,
      ordersTotalRes,
      ordersTodayRes,
      ordersMonthRes,
      ordersRangeRes,
      subsRes,
      subPaymentsRes,
      billsRangeRes,
      adminLogsRes,
      restLogsRes,
    ] = await Promise.all([
      admin
        .from("restaurants")
        .select("id, status, country_code, created_at"),
      admin
        .from("restaurant_branches")
        .select("id", { count: "exact", head: true }),
      admin
        .from("restaurant_tables")
        .select("id", { count: "exact", head: true }),
      admin
        .from("restaurant_tables")
        .select("id", { count: "exact", head: true })
        .not("qr_token", "is", null),
      admin.from("orders").select("id", { count: "exact", head: true }),
      admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .gte("created_at", todayStartIso),
      admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .gte("created_at", monthStartIso),
      admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .gte("created_at", startIso)
        .lte("created_at", endIso),
      admin
        .from("subscriptions")
        .select("id, status, billing_cycle, billing_currency, price_minor, current_period_end"),
      admin
        .from("subscription_payments")
        .select("id, status, currency_code, amount_minor, paid_at, created_at"),
      admin
        .from("bills")
        .select("grand_total, currency_code, payment_status, paid_at")
        .eq("payment_status", "paid")
        .gte("paid_at", startIso)
        .lte("paid_at", endIso),
      admin
        .from("audit_logs")
        .select("id, action, actor_role, entity_type, metadata, created_at")
        .eq("actor_role", "super_admin")
        .order("created_at", { ascending: false })
        .limit(10),
      admin
        .from("audit_logs")
        .select("id, action, actor_role, entity_type, metadata, created_at")
        .neq("actor_role", "super_admin")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    const dbLatencyMs = Date.now() - dbPingStart;
    const restaurants = restRes.data || [];

    const statusCounts = {
      total: restaurants.length,
      active: 0,
      inactive: 0,
      suspended: 0,
      closed: 0,
      trial: 0,
      pending_approval: 0,
    };

    const countrySet = new Set<string>();
    let newRegistrations = 0;

    for (const r of restaurants) {
      if (r.country_code) countrySet.add(r.country_code);
      if (r.status in statusCounts) {
        statusCounts[r.status as keyof typeof statusCounts] += 1;
      }
      if (r.created_at >= startIso && r.created_at <= endIso) {
        newRegistrations += 1;
      }
    }

    // Misti Agency Subscription Revenue (Strictly separated from restaurant food orders)
    const subs = subsRes.data || [];
    let mrrMinor = 0;
    let expiringSubscriptions = 0;
    for (const s of subs) {
      if (s.status === "active") {
        if (s.billing_cycle === "monthly") mrrMinor += Number(s.price_minor) || 0;
        else if (s.billing_cycle === "yearly")
          mrrMinor += Math.round((Number(s.price_minor) || 0) / 12);
      }
      if (
        (s.status === "active" || s.status === "trialing") &&
        s.current_period_end &&
        s.current_period_end <= next14DaysIso &&
        s.current_period_end >= now.toISOString()
      ) {
        expiringSubscriptions += 1;
      }
    }

    const subPayments = subPaymentsRes.data || [];
    let subscriptionRevenueRangeMinor = 0;
    let pendingSubPayments = 0;
    let failedSubPayments = 0;
    for (const sp of subPayments) {
      if (sp.status === "pending") pendingSubPayments += 1;
      if (sp.status === "failed") failedSubPayments += 1;
      const dt = sp.paid_at || sp.created_at;
      if (sp.status === "paid" && dt >= startIso && dt <= endIso) {
        subscriptionRevenueRangeMinor += Number(sp.amount_minor) || 0;
      }
    }

    // Restaurant Food Order Metadata (Direct to Restaurant Banks — Grouped by original currency)
    const foodVolumeByCurrency: Record<string, { amount: number; bills: number }> =
      {};
    for (const b of billsRangeRes.data || []) {
      const code = (b.currency_code || "INR").toUpperCase();
      if (!foodVolumeByCurrency[code]) {
        foodVolumeByCurrency[code] = { amount: 0, bills: 0 };
      }
      foodVolumeByCurrency[code].amount = Number(
        (foodVolumeByCurrency[code].amount + (Number(b.grand_total) || 0)).toFixed(2)
      );
      foodVolumeByCurrency[code].bills += 1;
    }

    return NextResponse.json({
      ok: true,
      range,
      startIso,
      endIso,
      kpis: {
        restaurants: statusCounts,
        totalCountries: countrySet.size,
        totalBranches: branchesCountRes.count || 0,
        totalTables: tablesCountRes.count || 0,
        totalQrCodes: qrCountRes.count || 0,
        totalOrders: ordersTotalRes.count || 0,
        todayOrders: ordersTodayRes.count || 0,
        monthlyOrders: ordersMonthRes.count || 0,
        rangeOrders: ordersRangeRes.count || 0,
        newRegistrations,
      },
      mistiSubscriptionMetrics: {
        rangeRevenue: Number((subscriptionRevenueRangeMinor / 100).toFixed(2)),
        mrr: Number((mrrMinor / 100).toFixed(2)),
        arr: Number(((mrrMinor * 12) / 100).toFixed(2)),
        pendingPayments: pendingSubPayments,
        failedPayments: failedSubPayments,
        expiringSubscriptions,
      },
      restaurantFoodVolumeByCurrency: foodVolumeByCurrency,
      health: {
        platformStatus: restRes.error ? "degraded" : "operational",
        databaseStatus: restRes.error ? "error" : "healthy",
        databaseLatencyMs: dbLatencyMs,
        apiLatencyMs: Date.now() - reqStart,
        checkedAt: new Date().toISOString(),
      },
      recentAdminActivities: adminLogsRes.data || [],
      recentRestaurantActivities: restLogsRes.data || [],
    });
  } catch (err) {
    console.error("Super Admin Dashboard API error:", err);
    return NextResponse.json(
      { error: "Failed to load Global Super Admin metrics." },
      { status: 500 }
    );
  }
}
