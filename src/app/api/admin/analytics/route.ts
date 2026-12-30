import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [restRes, ordersRes, billsRes, subsRes, subPayRes, leadsRes, ticketsRes] =
    await Promise.all([
      admin.from("restaurants").select("id, name, country_code, status, created_at"),
      admin.from("orders").select("id, restaurant_id, status, created_at"),
      admin
        .from("bills")
        .select("restaurant_id, currency_code, grand_total, payment_method, payment_status, paid_at")
        .eq("payment_status", "paid"),
      admin.from("subscriptions").select("plan_code, status, billing_currency, price_minor"),
      admin
        .from("subscription_payments")
        .select("currency_code, amount_minor, status, paid_at, created_at")
        .eq("status", "paid"),
      admin.from("restaurant_leads").select("stage"),
      admin.from("support_tickets").select("status, priority"),
    ]);

  // By Country Distribution
  const byCountry: Record<string, { restaurants: number; active: number }> = {};
  for (const r of restRes.data || []) {
    const cc = (r.country_code || "IN").toUpperCase();
    if (!byCountry[cc]) byCountry[cc] = { restaurants: 0, active: 0 };
    byCountry[cc].restaurants += 1;
    if (r.status === "active" || r.status === "trial") byCountry[cc].active += 1;
  }

  // Orders by Status
  const ordersByStatus: Record<string, number> = {};
  for (const o of ordersRes.data || []) {
    ordersByStatus[o.status] = (ordersByStatus[o.status] || 0) + 1;
  }

  // Restaurant Food Volume (Metadata) by Payment Method & Currency
  const foodByCurrency: Record<string, number> = {};
  const foodByMethod: Record<string, number> = {};
  for (const b of billsRes.data || []) {
    const curr = (b.currency_code || "INR").toUpperCase();
    const amt = Number(b.grand_total) || 0;
    foodByCurrency[curr] = Number(((foodByCurrency[curr] || 0) + amt).toFixed(2));
    foodByMethod[b.payment_method] = (foodByMethod[b.payment_method] || 0) + 1;
  }

  // Misti Agency Subscription Revenue by Currency (STRICTLY SEPARATE)
  const mistiSubRevenueByCurrency: Record<string, number> = {};
  for (const sp of subPayRes.data || []) {
    const curr = (sp.currency_code || "INR").toUpperCase();
    const amt = (Number(sp.amount_minor) || 0) / 100;
    mistiSubRevenueByCurrency[curr] = Number(
      ((mistiSubRevenueByCurrency[curr] || 0) + amt).toFixed(2)
    );
  }

  // Subscription Plan Mix
  const subsByPlan: Record<string, number> = {};
  for (const s of subsRes.data || []) {
    subsByPlan[s.plan_code] = (subsByPlan[s.plan_code] || 0) + 1;
  }

  // Lead Funnel
  const leadsByStage: Record<string, number> = {};
  for (const l of leadsRes.data || []) {
    leadsByStage[l.stage] = (leadsByStage[l.stage] || 0) + 1;
  }

  // Support SLA Overview
  const openTickets = (ticketsRes.data || []).filter(
    (t) => !["resolved", "closed"].includes(t.status)
  ).length;

  return NextResponse.json({
    ok: true,
    byCountry,
    ordersByStatus,
    totalOrders: (ordersRes.data || []).length,
    foodByCurrency,
    foodByMethod,
    mistiSubRevenueByCurrency,
    subsByPlan,
    leadsByStage,
    openTickets,
    totalTickets: (ticketsRes.data || []).length,
  });
}
