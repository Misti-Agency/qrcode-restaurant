import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const restaurantId = searchParams.get("restaurantId");
  const fromDate = searchParams.get("from");
  const toDate = searchParams.get("to");
  const admin = createAdminSupabaseClient();

  if (!restaurantId) {
    const { data: restaurants, error } = await admin
      .from("restaurants")
      .select("id, name, slug, phone, status, created_at")
      .order("name", { ascending: true });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ restaurants: restaurants || [] });
  }

  let billsQuery = admin
    .from("bills")
    .select(
      `
      id, bill_number, table_id, subtotal, discount_amount,
      service_charge_percent, service_charge_amount, gst_enabled,
      tax_percent, tax_amount, grand_total, payment_status,
      payment_method, payment_reference, customer_name, customer_phone,
      notes, paid_at, created_at, items_snapshot,
      restaurant_tables ( table_number, zone )
    `
    )
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(500);

  if (fromDate) {
    billsQuery = billsQuery.gte("created_at", `${fromDate}T00:00:00.000Z`);
  }
  if (toDate) {
    billsQuery = billsQuery.lte("created_at", `${toDate}T23:59:59.999Z`);
  }

  const [restRes, settingsRes, branchesRes, subRes, membersRes, billsRes, logsRes] =
    await Promise.all([
      admin
        .from("restaurants")
        .select("id, name, slug, phone, address, country_code, status, created_at")
        .eq("id", restaurantId)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select("currency_code, currency_symbol, gst_enabled, tax_percent, gstin, tax_label")
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      admin
        .from("restaurant_branches")
        .select("branch_code, branch_name, city, address, manager_name, contact_phone, is_primary, status")
        .eq("restaurant_id", restaurantId)
        .order("is_primary", { ascending: false }),
      admin
        .from("subscriptions")
        .select("plan_name, plan_code, status, billing_cycle, current_period_start, current_period_end")
        .eq("restaurant_id", restaurantId)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("restaurant_members")
        .select("role_code, is_active, created_at, profiles ( full_name, email, username )")
        .eq("restaurant_id", restaurantId)
        .is("deleted_at", null),
      billsQuery,
      admin
        .from("audit_logs")
        .select("id, actor_role, action, entity_type, entity_id, ip_address, created_at")
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: false })
        .limit(150),
    ]);

  if (!restRes.data) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  const bills = (billsRes.data || []).map((b) => {
    const tbl = Array.isArray(b.restaurant_tables)
      ? b.restaurant_tables[0]
      : b.restaurant_tables;
    return {
      id: b.id,
      billNumber: b.bill_number || `BILL-${String(b.id).slice(0, 6).toUpperCase()}`,
      tableNumber: tbl?.table_number || "-",
      tableZone: tbl?.zone || "Main Hall",
      subtotal: Number(b.subtotal) || 0,
      discountAmount: Number(b.discount_amount) || 0,
      serviceChargeAmount: Number(b.service_charge_amount) || 0,
      taxPercent: Number(b.tax_percent) || 0,
      taxAmount: Number(b.tax_amount) || 0,
      grandTotal: Number(b.grand_total) || 0,
      paymentStatus: b.payment_status || "unpaid",
      paymentMethod: b.payment_method || "cash",
      paymentReference: b.payment_reference || null,
      customerName: b.customer_name || null,
      customerPhone: b.customer_phone || null,
      notes: b.notes || null,
      paidAt: b.paid_at || b.created_at,
      createdAt: b.created_at,
      items: Array.isArray(b.items_snapshot) ? b.items_snapshot : [],
    };
  });

  const paidBills = bills.filter((b) => b.paymentStatus === "paid");
  const totalRevenue = paidBills.reduce((s, b) => s + b.grandTotal, 0);
  const totalTax = paidBills.reduce((s, b) => s + b.taxAmount, 0);
  const cashTotal = paidBills
    .filter((b) => String(b.paymentMethod).toLowerCase() === "cash")
    .reduce((s, b) => s + b.grandTotal, 0);
  const onlineTotal = totalRevenue - cashTotal;

  const staff = (membersRes.data || []).map((m) => {
    const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return {
      fullName: p?.full_name || "Staff",
      email: p?.email || p?.username || "-",
      roleCode: m.role_code,
      isActive: Boolean(m.is_active),
    };
  });

  return NextResponse.json({
    restaurant: restRes.data,
    settings: settingsRes.data || {
      currency_code: "INR",
      currency_symbol: "₹",
      gst_enabled: false,
      tax_percent: 0,
      gstin: null,
      tax_label: "GST",
    },
    subscription: subRes.data || null,
    branches: branchesRes.data || [],
    staff,
    bills,
    auditLogs: logsRes.data || [],
    summary: {
      totalBills: bills.length,
      paidBills: paidBills.length,
      totalRevenue,
      totalTax,
      cashTotal,
      onlineTotal,
    },
  });
}
