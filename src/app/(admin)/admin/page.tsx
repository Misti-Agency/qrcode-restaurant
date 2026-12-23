import { Suspense } from "react";
import { requireSuperAdminPage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  SuperAdminConsole,
  type AdminAuditRow,
  type AdminRestaurantRow,
} from "@/components/admin/SuperAdminConsole";
import { computeSalesAnalytics } from "@/lib/analytics/sales";

async function SuperAdminContent() {
  const auth = await requireSuperAdminPage();
  const admin = createAdminSupabaseClient();

  const [restaurantsRes, membersRes, ordersRes, billsRes, auditsRes] =
    await Promise.all([
      admin
        .from("restaurants")
        .select("id, name, slug, status, phone, created_at")
        .order("created_at", { ascending: false }),
      admin.from("restaurant_members").select("restaurant_id, deleted_at"),
      admin.from("orders").select("restaurant_id"),
      admin
        .from("bills")
        .select(
          "restaurant_id, subtotal, tax_amount, grand_total, payment_status, payment_method, paid_at, created_at"
        ),
      admin
        .from("audit_logs")
        .select("id, action, entity_type, actor_role, created_at, metadata")
        .order("created_at", { ascending: false })
        .limit(25),
    ]);

  const staffMap = new Map<string, number>();
  for (const m of membersRes.data || []) {
    if (!m.deleted_at) {
      staffMap.set(m.restaurant_id, (staffMap.get(m.restaurant_id) || 0) + 1);
    }
  }

  const orderMap = new Map<string, number>();
  for (const o of ordersRes.data || []) {
    orderMap.set(o.restaurant_id, (orderMap.get(o.restaurant_id) || 0) + 1);
  }

  const revMap = new Map<string, number>();
  const taxMap = new Map<string, number>();

  const allBills = billsRes.data || [];
  for (const b of allBills) {
    if (b.payment_status === "paid") {
      revMap.set(
        b.restaurant_id,
        (revMap.get(b.restaurant_id) || 0) + (Number(b.grand_total) || 0)
      );
      taxMap.set(
        b.restaurant_id,
        (taxMap.get(b.restaurant_id) || 0) + (Number(b.tax_amount) || 0)
      );
    }
  }

  const restaurants: AdminRestaurantRow[] = (restaurantsRes.data || []).map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.slug,
    status: r.status as "active" | "suspended",
    phone: r.phone,
    created_at: r.created_at,
    staffCount: staffMap.get(r.id) || 0,
    ordersCount: orderMap.get(r.id) || 0,
    revenueTotal: revMap.get(r.id) || 0,
    taxTotal: taxMap.get(r.id) || 0,
  }));

  const totalStaffCount = Array.from(staffMap.values()).reduce((a, b) => a + b, 0);
  const platformAnalytics = computeSalesAnalytics(allBills);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title="Misti Agency — Super Admin"
        subtitle="Master Control Panel (All Cafes, Live Charts, Staff, Orders & GST)"
        userName={auth.fullName}
        roleBadge="SUPER ADMIN"
        accentColor="#0f172a"
        navItems={[
          { label: "Live Sales Charts", href: "/admin#charts" },
          { label: "All Cafes", href: "/admin#cafes", badge: String(restaurants.length) },
          { label: "Add New Cafe", href: "/admin#add-cafe" },
          { label: "Platform Audit Logs", href: "/admin#audits" },
        ]}
      />
      <SuperAdminConsole
        restaurants={restaurants}
        auditLogs={(auditsRes.data || []) as AdminAuditRow[]}
        totalOrdersCount={(ordersRes.data || []).length}
        totalStaffCount={totalStaffCount}
        platformAnalytics={platformAnalytics}
      />
    </div>
  );
}

export default function SuperAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Super Admin console...
        </div>
      }
    >
      <SuperAdminContent />
    </Suspense>
  );
}
