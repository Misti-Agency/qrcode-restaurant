import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { TablesQrWorkspace } from "@/components/owner/TablesQrWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";
import { normalizeQrDesign } from "@/types/qrDesign";
import type { RestaurantTableItem } from "@/types/tables";

async function OwnerTablesContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const restaurantId = auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const [tablesRes, settingsRes] = await Promise.all([
    admin
      .from("restaurant_tables")
      .select(
        "id, table_number, display_name, zone, capacity, qr_token, qr_version, qr_rotated_at, is_active, sort_order"
      )
      .eq("restaurant_id", restaurantId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    admin
      .from("restaurant_settings")
      .select("qr_design")
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
  ]);

  const tables: RestaurantTableItem[] = (tablesRes.data || []).map((r) => ({
    id: r.id,
    table_number: r.table_number,
    display_name: r.display_name ?? null,
    zone: r.zone || "Main Hall",
    capacity: Number(r.capacity) || 4,
    qr_token: r.qr_token,
    qr_version: Number(r.qr_version) || 1,
    qr_rotated_at: r.qr_rotated_at,
    is_active: r.is_active ?? true,
    sort_order: Number(r.sort_order) || 0,
  }));

  const initialQrDesign = normalizeQrDesign(settingsRes.data?.qr_design);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Tables, Custom Branded QR Studio & Printable A4 PDF Sheets"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      <TablesQrWorkspace
        restaurantName={auth.membership.restaurant.name}
        restaurantSlug={auth.membership.restaurant.slug}
        primaryColor={auth.membership.restaurant.primaryColor}
        tables={tables}
        initialQrDesign={initialQrDesign}
      />
    </div>
  );
}

export default function OwnerTablesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Tables &amp; QR Manager...
        </div>
      }
    >
      <OwnerTablesContent />
    </Suspense>
  );
}
