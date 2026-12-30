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
  const [restRes, billsRes, refundsRes] = await Promise.all([
    admin
      .from("restaurants")
      .select(
        `
        id, restaurant_code, name, slug, country_code, status,
        restaurant_settings (
          currency_code, currency_symbol, payment_gateway, gateway_mode,
          gateway_key_id, gateway_key_secret_enc, upi_id,
          allow_table_online_pay, allow_table_cash_pay, pay_first_enabled
        )
      `
      )
      .order("created_at", { ascending: false }),
    admin
      .from("bills")
      .select("restaurant_id, grand_total, currency_code, payment_method, payment_status, gateway_provider")
      .eq("payment_status", "paid"),
    admin
      .from("refunds")
      .select("restaurant_id, amount, status"),
  ]);

  const billStats = new Map<
    string,
    { onlineCount: number; onlineVolume: number; totalBills: number; totalVolume: number }
  >();
  for (const b of billsRes.data || []) {
    const cur = billStats.get(b.restaurant_id) || {
      onlineCount: 0,
      onlineVolume: 0,
      totalBills: 0,
      totalVolume: 0,
    };
    const amt = Number(b.grand_total) || 0;
    cur.totalBills += 1;
    cur.totalVolume = Number((cur.totalVolume + amt).toFixed(2));
    if (["razorpay", "stripe", "paypal", "adyen", "online_upi", "counter_upi"].includes(b.payment_method)) {
      cur.onlineCount += 1;
      cur.onlineVolume = Number((cur.onlineVolume + amt).toFixed(2));
    }
    billStats.set(b.restaurant_id, cur);
  }

  const refundStats = new Map<string, { count: number; amount: number }>();
  for (const rf of refundsRes.data || []) {
    const cur = refundStats.get(rf.restaurant_id) || { count: 0, amount: 0 };
    cur.count += 1;
    cur.amount = Number((cur.amount + (Number(rf.amount) || 0)).toFixed(2));
    refundStats.set(rf.restaurant_id, cur);
  }

  const rows = (restRes.data || []).map((r) => {
    const s = Array.isArray(r.restaurant_settings)
      ? r.restaurant_settings[0]
      : r.restaurant_settings;
    const provider = s?.payment_gateway || "none";
    const configured = Boolean(
      provider !== "none" && s?.gateway_key_id && s?.gateway_key_secret_enc
    );
    const stats = billStats.get(r.id) || {
      onlineCount: 0,
      onlineVolume: 0,
      totalBills: 0,
      totalVolume: 0,
    };
    const rf = refundStats.get(r.id) || { count: 0, amount: 0 };

    return {
      restaurantId: r.id,
      restaurantCode: r.restaurant_code || "REST",
      name: r.name,
      countryCode: r.country_code || "IN",
      currencyCode: s?.currency_code || "INR",
      currencySymbol: s?.currency_symbol || "₹",
      paymentGateway: provider,
      gatewayMode: s?.gateway_mode || "test",
      gatewayKeyId: s?.gateway_key_id || null,
      connectionStatus:
        provider === "none"
          ? "not_connected"
          : configured
            ? "connected_direct"
            : "pending_credentials",
      upiId: s?.upi_id || null,
      allowOnlinePay: s?.allow_table_online_pay !== false,
      allowCashPay: s?.allow_table_cash_pay !== false,
      settlementTarget: "Direct to Restaurant Bank Account (0% Misti Agency Cut)",
      onlineCount: stats.onlineCount,
      onlineVolume: stats.onlineVolume,
      totalBills: stats.totalBills,
      totalVolume: stats.totalVolume,
      refundCount: rf.count,
      refundVolume: rf.amount,
    };
  });

  return NextResponse.json({ ok: true, restaurants: rows });
}
