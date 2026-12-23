import { Suspense } from "react";
import { requireSuperAdminPage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  SuperAdminConsole,
  type AdminAuditRow,
  type AdminRestaurantRow,
} from "@/components/admin/SuperAdminConsole";

async function SuperAdminContent() {
  const auth = await requireSuperAdminPage();
  const admin = createAdminSupabaseClient();

  const [restaurantsRes, ordersCountRes, auditsRes] = await Promise.all([
    admin
      .from("restaurants")
      .select("id, name, slug, status, phone, created_at")
      .order("created_at", { ascending: false }),
    admin.from("orders").select("id", { count: "exact", head: true }),
    admin
      .from("audit_logs")
      .select("id, action, entity_type, actor_role, created_at, metadata")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title="Misti Orders Platform"
        subtitle="Super Admin Control Panel"
        userName={auth.fullName}
        roleBadge="SUPER ADMIN"
        accentColor="#0f172a"
      />
      <SuperAdminConsole
        restaurants={(restaurantsRes.data || []) as AdminRestaurantRow[]}
        auditLogs={(auditsRes.data || []) as AdminAuditRow[]}
        totalOrdersCount={ordersCountRes.count || 0}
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