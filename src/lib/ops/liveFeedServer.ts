import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { computeCashierTodaySplit } from "@/lib/analytics/sales";
import { calculateDistanceMeters } from "@/lib/security/orderSecurity";
import type {
  LiveOperationsPayload,
  LiveOrderAddon,
  LiveOrderCard,
  LiveOtpSessionCard,
  LiveWaiterCallCard,
} from "@/types/liveOps";

export async function fetchRestaurantLiveFeed(params: {
  restaurantId: string;
  includeCashierSplit: boolean;
}): Promise<LiveOperationsPayload> {
  const { restaurantId, includeCashierSplit } = params;
  const admin = createAdminSupabaseClient();

  const ordersSinceIso = new Date(Date.now() - 18 * 60 * 60 * 1000).toISOString();
  const billsSinceIso = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  const [restRes, settingsRes, ordersRes, otpRes, callsRes, billsRes] =
    await Promise.all([
      admin
        .from("restaurants")
        .select("latitude, longitude")
        .eq("id", restaurantId)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select("currency_symbol, gps_radius_meters")
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      admin
        .from("orders")
        .select(
          `
          id,
          order_number,
          status,
          subtotal,
          customer_notes,
          rejection_reason,
          payment_reference,
          is_billed,
          security_mode_used,
          risk_score,
          risk_flags,
          customer_lat,
          customer_lng,
          table_id,
          table_session_id,
          created_at,
          restaurant_tables (
            table_number,
            zone
          ),
          order_items (
            id,
            item_name_snapshot,
            variant_name_snapshot,
            quantity,
            unit_price,
            line_total,
            addons_snapshot,
            item_notes
          )
        `
        )
        .eq("restaurant_id", restaurantId)
        .gte("created_at", ordersSinceIso)
        .order("created_at", { ascending: false })
        .limit(80),
      admin
        .from("table_sessions")
        .select(
          "id, table_id, otp_code, created_at, restaurant_tables ( table_number, zone )"
        )
        .eq("restaurant_id", restaurantId)
        .eq("status", "pending_otp")
        .gt("expires_at", nowIso)
        .not("otp_code", "is", null)
        .order("created_at", { ascending: false })
        .limit(20),
      admin
        .from("waiter_calls")
        .select(
          "id, table_id, reason, status, created_at, restaurant_tables ( table_number, zone )"
        )
        .eq("restaurant_id", restaurantId)
        .in("status", ["open", "acknowledged"])
        .order("created_at", { ascending: false })
        .limit(25),
      includeCashierSplit
        ? admin
            .from("bills")
            .select(
              "subtotal, tax_amount, grand_total, payment_status, payment_method, paid_at, created_at"
            )
            .eq("restaurant_id", restaurantId)
            .eq("payment_status", "paid")
            .gte("created_at", billsSinceIso)
        : Promise.resolve({ data: [] }),
    ]);

  const restLat =
    restRes.data?.latitude !== null && restRes.data?.latitude !== undefined
      ? Number(restRes.data.latitude)
      : null;
  const restLng =
    restRes.data?.longitude !== null && restRes.data?.longitude !== undefined
      ? Number(restRes.data.longitude)
      : null;

  const currencySymbol = settingsRes.data?.currency_symbol || "₹";
  const gpsRadiusMeters = Number(settingsRes.data?.gps_radius_meters) || 100;

  const orders: LiveOrderCard[] = (ordersRes.data || []).map((o) => {
    const tbl = Array.isArray(o.restaurant_tables)
      ? o.restaurant_tables[0]
      : o.restaurant_tables;
    const rawItems = Array.isArray(o.order_items) ? o.order_items : [];

    const custLat =
      o.customer_lat !== null && o.customer_lat !== undefined
        ? Number(o.customer_lat)
        : null;
    const custLng =
      o.customer_lng !== null && o.customer_lng !== undefined
        ? Number(o.customer_lng)
        : null;

    let distanceMeters: number | null = null;
    if (
      restLat !== null &&
      restLng !== null &&
      custLat !== null &&
      custLng !== null &&
      Number.isFinite(restLat) &&
      Number.isFinite(restLng) &&
      Number.isFinite(custLat) &&
      Number.isFinite(custLng)
    ) {
      distanceMeters = calculateDistanceMeters(restLat, restLng, custLat, custLng);
    }

    return {
      id: o.id,
      orderNumber: o.order_number,
      status: o.status,
      subtotal: Number(o.subtotal) || 0,
      customerNotes: o.customer_notes ?? null,
      rejectionReason: o.rejection_reason ?? null,
      paymentReference: o.payment_reference ?? null,
      isBilled: Boolean(o.is_billed),
      securityModeUsed: o.security_mode_used || "simple_manual",
      riskScore: Number(o.risk_score) || 0,
      riskFlags: Array.isArray(o.risk_flags) ? o.risk_flags : [],
      customerLat: custLat,
      customerLng: custLng,
      distanceMeters,
      gpsRadiusMeters,
      tableId: o.table_id,
      tableNumber: tbl?.table_number || "-",
      tableZone: tbl?.zone || "Main Hall",
      tableSessionId: o.table_session_id ?? null,
      createdAt: o.created_at,
      items: rawItems.map((it) => ({
        id: it.id,
        itemName: it.item_name_snapshot,
        variantName: it.variant_name_snapshot ?? null,
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unit_price) || 0,
        lineTotal: Number(it.line_total) || 0,
        addons: Array.isArray(it.addons_snapshot)
          ? (it.addons_snapshot as LiveOrderAddon[])
          : [],
        itemNotes: it.item_notes ?? null,
      })),
    };
  });

  const pendingOtps: LiveOtpSessionCard[] = (otpRes.data || [])
    .filter((s) => Boolean(s.otp_code))
    .map((s) => {
      const tbl = Array.isArray(s.restaurant_tables)
        ? s.restaurant_tables[0]
        : s.restaurant_tables;
      return {
        id: s.id,
        tableId: s.table_id,
        tableNumber: tbl?.table_number || "-",
        tableZone: tbl?.zone || "Main Hall",
        otpCode: String(s.otp_code),
        createdAt: s.created_at,
      };
    });

  const waiterCalls: LiveWaiterCallCard[] = (callsRes.data || []).map((c) => {
    const tbl = Array.isArray(c.restaurant_tables)
      ? c.restaurant_tables[0]
      : c.restaurant_tables;
    return {
      id: c.id,
      tableId: c.table_id,
      tableNumber: tbl?.table_number || "-",
      tableZone: tbl?.zone || "Main Hall",
      reason: c.reason || "Need Assistance",
      status: (c.status as "open" | "acknowledged" | "resolved") || "open",
      createdAt: c.created_at,
    };
  });

  return {
    restaurantId,
    currencySymbol,
    gpsRadiusMeters,
    fetchedAt: nowIso,
    orders,
    pendingOtps,
    waiterCalls,
    todaySplit: includeCashierSplit
      ? computeCashierTodaySplit(billsRes.data || [])
      : undefined,
  };
}
