import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface VaultFilterOptions {
  dateFrom?: string | null;
  dateTo?: string | null;
  search?: string | null;
  status?: string | null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export async function fetchRestaurantDataVault(
  restaurantId: string,
  filters: VaultFilterOptions = {}
) {
  const admin = createAdminSupabaseClient();

  const fromIso = filters.dateFrom
    ? new Date(filters.dateFrom).toISOString()
    : null;
  const toIso = filters.dateTo
    ? (() => {
        const d = new Date(filters.dateTo);
        d.setUTCHours(23, 59, 59, 999);
        return d.toISOString();
      })()
    : null;

  let ordersQ = admin
    .from("orders")
    .select(
      `
      id, order_number, status, subtotal, customer_notes, rejection_reason,
      security_mode_used, risk_score, payment_status, payment_reference, is_billed, bill_id,
      created_at,
      restaurant_tables ( table_number, zone ),
      order_items ( id, item_name_snapshot, variant_name_snapshot, quantity, unit_price, addons_total, line_total )
    `
    )
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(250);

  if (fromIso) ordersQ = ordersQ.gte("created_at", fromIso);
  if (toIso) ordersQ = ordersQ.lte("created_at", toIso);
  if (filters.status && filters.status !== "all") {
    ordersQ = ordersQ.eq("status", filters.status);
  }

  let billsQ = admin
    .from("bills")
    .select(
      `
      id, bill_number, table_id, currency_code, subtotal, discount_amount,
      service_charge_percent, service_charge_amount, gst_enabled, tax_percent, tax_amount,
      grand_total, payment_status, payment_method, payment_reference,
      gateway_provider, gateway_order_id, customer_name, customer_phone, notes,
      paid_at, created_at, items_snapshot,
      restaurant_tables ( table_number, zone )
    `
    )
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(250);

  if (fromIso) billsQ = billsQ.gte("created_at", fromIso);
  if (toIso) billsQ = billsQ.lte("created_at", toIso);

  let auditQ = admin
    .from("audit_logs")
    .select(
      "id, actor_id, actor_role, action, entity_type, entity_id, previous_value, new_value, reason, metadata, ip_address, created_at"
    )
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: false })
    .limit(200);

  if (fromIso) auditQ = auditQ.gte("created_at", fromIso);
  if (toIso) auditQ = auditQ.lte("created_at", toIso);

  const [
    restRes,
    ownerRes,
    settingsRes,
    branchesRes,
    docsRes,
    tablesRes,
    qrHistoryRes,
    staffRes,
    categoriesRes,
    menuItemsRes,
    menuVersionsRes,
    ordersRes,
    orderHistoryRes,
    billsRes,
    refundsRes,
    subsRes,
    subPaymentsRes,
    ticketsRes,
    auditRes,
  ] = await Promise.all([
    admin.from("restaurants").select("*").eq("id", restaurantId).maybeSingle(),
    admin
      .from("restaurant_owners")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
    admin
      .from("restaurant_settings")
      .select(
        "country_code, currency_code, currency_symbol, timezone, tax_label, tax_id_label, gst_enabled, tax_percent, service_charge_percent, gstin, payment_gateway, gateway_mode, gateway_key_id, upi_id, pay_first_enabled, security_mode"
      )
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
    admin
      .from("restaurant_branches")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("is_primary", { ascending: false }),
    admin
      .from("restaurant_documents")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("uploaded_at", { ascending: false }),
    admin
      .from("restaurant_tables")
      .select("id, table_number, zone, capacity, qr_token, qr_version, qr_rotated_at, is_active, created_at")
      .eq("restaurant_id", restaurantId)
      .order("table_number", { ascending: true }),
    admin
      .from("qr_history")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("restaurant_members")
      .select(
        "id, user_id, role_code, is_active, created_at, profiles ( full_name, username, email )"
      )
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false }),
    admin
      .from("menu_categories")
      .select("id, name_en, sort_order, is_active")
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true }),
    admin
      .from("menu_items")
      .select(
        "id, category_id, name_en, description_en, base_price, dietary_type, is_available, is_active, image_url, created_at, updated_at"
      )
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false }),
    admin
      .from("menu_item_versions")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(150),
    ordersQ,
    admin
      .from("order_status_history")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(150),
    billsQ,
    admin
      .from("refunds")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("subscriptions")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false }),
    admin
      .from("subscription_payments")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false }),
    admin
      .from("support_tickets")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .order("created_at", { ascending: false }),
    auditQ,
  ]);

  if (!restRes.data) return null;

  const orders = ordersRes.data || [];
  const bills = billsRes.data || [];
  const refunds = refundsRes.data || [];
  const settings = settingsRes.data;

  // C. FINANCIAL SUMMARY (STRICTLY RESTAURANT FOOD ORDERS ONLY — NEVER MIXES MISTI SUBSCRIPTIONS)
  const now = new Date();
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  ).toISOString();
  const weekStart = new Date(now.getTime() - 7 * 86400000).toISOString();
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  ).toISOString();
  const yearStart = new Date(Date.UTC(now.getUTCFullYear(), 0, 1)).toISOString();

  const financial = {
    currencyCode: settings?.currency_code || "INR",
    currencySymbol: settings?.currency_symbol || "₹",
    totalSales: 0,
    dailySales: 0,
    weeklySales: 0,
    monthlySales: 0,
    annualSales: 0,
    totalDiscounts: 0,
    totalTaxes: 0,
    totalServiceCharges: 0,
    paidBillsCount: 0,
    unpaidOrdersCount: orders.filter(
      (o) => !o.is_billed && !["rejected", "cancelled"].includes(o.status)
    ).length,
    rejectedOrdersCount: orders.filter((o) =>
      ["rejected", "cancelled"].includes(o.status)
    ).length,
    totalRefunds: round2(
      refunds
        .filter((r) => r.status === "processed")
        .reduce((s, r) => s + (Number(r.amount) || 0), 0)
    ),
    byPaymentMethod: {} as Record<string, { amount: number; count: number }>,
    byCurrency: {} as Record<string, { amount: number; count: number }>,
  };

  for (const b of bills) {
    if (b.payment_status !== "paid") continue;
    const amt = Number(b.grand_total) || 0;
    const dt = b.paid_at || b.created_at;
    const curr = (b.currency_code || financial.currencyCode).toUpperCase();
    const method = b.payment_method || "cash";

    financial.totalSales = round2(financial.totalSales + amt);
    financial.totalDiscounts = round2(
      financial.totalDiscounts + (Number(b.discount_amount) || 0)
    );
    financial.totalTaxes = round2(
      financial.totalTaxes + (Number(b.tax_amount) || 0)
    );
    financial.totalServiceCharges = round2(
      financial.totalServiceCharges + (Number(b.service_charge_amount) || 0)
    );
    financial.paidBillsCount += 1;

    if (dt >= dayStart) financial.dailySales = round2(financial.dailySales + amt);
    if (dt >= weekStart) financial.weeklySales = round2(financial.weeklySales + amt);
    if (dt >= monthStart)
      financial.monthlySales = round2(financial.monthlySales + amt);
    if (dt >= yearStart) financial.annualSales = round2(financial.annualSales + amt);

    if (!financial.byPaymentMethod[method]) {
      financial.byPaymentMethod[method] = { amount: 0, count: 0 };
    }
    financial.byPaymentMethod[method].amount = round2(
      financial.byPaymentMethod[method].amount + amt
    );
    financial.byPaymentMethod[method].count += 1;

    if (!financial.byCurrency[curr]) {
      financial.byCurrency[curr] = { amount: 0, count: 0 };
    }
    financial.byCurrency[curr].amount = round2(
      financial.byCurrency[curr].amount + amt
    );
    financial.byCurrency[curr].count += 1;
  }

  // H. LAWFULLY COLLECTED CUSTOMER RECORDS (FROM SETTLED BILLS WHERE PROVIDED)
  const customerMap = new Map<
    string,
    {
      customerKey: string;
      customerName: string;
      customerPhone: string | null;
      visits: number;
      totalSpent: number;
      lastVisitAt: string;
    }
  >();

  for (const b of bills) {
    if (!b.customer_name && !b.customer_phone) continue;
    const key = (b.customer_phone || b.customer_name || "").trim().toLowerCase();
    if (!key) continue;
    const prev = customerMap.get(key);
    const amt = b.payment_status === "paid" ? Number(b.grand_total) || 0 : 0;
    const dt = b.paid_at || b.created_at;
    if (prev) {
      prev.visits += 1;
      prev.totalSpent = round2(prev.totalSpent + amt);
      if (dt > prev.lastVisitAt) prev.lastVisitAt = dt;
    } else {
      customerMap.set(key, {
        customerKey: key,
        customerName: b.customer_name || "Guest",
        customerPhone: b.customer_phone || null,
        visits: 1,
        totalSpent: amt,
        lastVisitAt: dt,
      });
    }
  }

  // UNIFIED CHRONOLOGICAL BUSINESS TIMELINE
  const timeline: Array<{
    id: string;
    category: string;
    title: string;
    detail: string;
    timestamp: string;
  }> = [
    {
      id: `reg-${restRes.data.id}`,
      category: "registration",
      title: `Restaurant Registered (${restRes.data.restaurant_code || "ID"})`,
      detail: `${restRes.data.name} • Status: ${restRes.data.status}`,
      timestamp: restRes.data.created_at,
    },
  ];

  for (const br of branchesRes.data || []) {
    timeline.push({
      id: `br-${br.id}`,
      category: "branch",
      title: `Branch Added: ${br.branch_name} (${br.branch_code || "BR"})`,
      detail: `${br.city || br.country_code} • ${br.status}`,
      timestamp: br.created_at,
    });
  }
  for (const doc of docsRes.data || []) {
    timeline.push({
      id: `doc-${doc.id}`,
      category: "document",
      title: `Document: ${doc.document_type.replace(/_/g, " ")}`,
      detail: `Status: ${doc.verification_status}${doc.document_number ? ` • ${doc.document_number}` : ""}`,
      timestamp: doc.uploaded_at,
    });
  }
  for (const b of bills.slice(0, 30)) {
    timeline.push({
      id: `bill-${b.id}`,
      category: "financial",
      title: `Bill ${b.bill_number || b.id.slice(0, 6)} Settled`,
      detail: `${b.currency_code || financial.currencyCode} ${Number(b.grand_total).toFixed(2)} via ${b.payment_method}`,
      timestamp: b.paid_at || b.created_at,
    });
  }
  for (const a of (auditRes.data || []).slice(0, 40)) {
    timeline.push({
      id: `aud-${a.id}`,
      category: "audit",
      title: a.action,
      detail: `Role: ${a.actor_role} • Entity: ${a.entity_type}`,
      timestamp: a.created_at,
    });
  }
  timeline.sort(
    (x, y) => new Date(y.timestamp).getTime() - new Date(x.timestamp).getTime()
  );

  // Apply optional search filter across orders, bills, menu, staff, audit
  const q = (filters.search || "").trim().toLowerCase();
  const matches = (obj: unknown) =>
    !q || JSON.stringify(obj).toLowerCase().includes(q);

  return {
    restaurant: restRes.data,
    owner: ownerRes.data,
    settings,
    branches: branchesRes.data || [],
    documents: docsRes.data || [],
    tables: tablesRes.data || [],
    qrHistory: qrHistoryRes.data || [],
    staff: (staffRes.data || []).map((m) => {
      const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      return {
        id: m.id,
        userId: m.user_id,
        roleCode: m.role_code,
        isActive: m.is_active,
        fullName: p?.full_name || "Staff Member",
        username: p?.username || "-",
        email: p?.email || null,
        createdAt: m.created_at,
      };
    }),
    categories: categoriesRes.data || [],
    menuItems: (menuItemsRes.data || []).filter(matches),
    menuVersions: (menuVersionsRes.data || []).filter(matches),
    orders: orders.filter(matches),
    orderStatusHistory: orderHistoryRes.data || [],
    bills: bills.filter(matches),
    refunds,
    financial,
    customers: Array.from(customerMap.values()).filter(matches),
    subscriptions: subsRes.data || [],
    subscriptionPayments: subPaymentsRes.data || [],
    supportTickets: ticketsRes.data || [],
    auditLogs: (auditRes.data || []).filter(matches),
    timeline: timeline.filter(matches).slice(0, 120),
  };
}
