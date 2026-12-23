import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  OwnerSettingsWorkspace,
  type OwnerRestaurantData,
  type OwnerSettingsData,
  type StaffMemberItem,
} from "@/components/owner/OwnerSettingsWorkspace";
import { computeSalesAnalytics } from "@/lib/analytics/sales";
import { isSyntheticAuthEmail } from "@/lib/auth/username";

async function OwnerPageContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const restaurantId = auth.membership.restaurantId;
  const supabase = await createServerSupabaseClient();

  const [restaurantRes, settingsRes, membersRes, billsRes] = await Promise.all([
    supabase
      .from("restaurants")
      .select(
        "id, name, slug, phone, address, primary_color, secondary_color, welcome_message_en, welcome_message_gu, welcome_message_hi, latitude, longitude"
      )
      .eq("id", restaurantId)
      .single(),
    supabase
      .from("restaurant_settings")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .single(),
    supabase
      .from("restaurant_members")
      .select(
        `
        id,
        user_id,
        role_code,
        is_active,
        profiles (
          full_name,
          username,
          email
        )
      `
      )
      .eq("restaurant_id", restaurantId)
      .is("deleted_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("bills")
      .select(
        "subtotal, tax_amount, grand_total, payment_status, payment_method, paid_at, created_at"
      )
      .eq("restaurant_id", restaurantId)
      .eq("payment_status", "paid"),
  ]);

  if (!restaurantRes.data || !settingsRes.data) {
    return (
      <div className="p-8 text-center text-sm text-red-600">
        Unable to load restaurant settings. Please try refreshing.
      </div>
    );
  }

  const staff: StaffMemberItem[] = (membersRes.data || []).map((row) => {
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    const rawEmail = profile?.email || "";
    return {
      id: row.id,
      userId: row.user_id,
      fullName: profile?.full_name || "Staff",
      username: profile?.username || null,
      email: isSyntheticAuthEmail(rawEmail) ? "" : rawEmail,
      roleCode: row.role_code as StaffMemberItem["roleCode"],
      isActive: row.is_active,
    };
  });

  const ownerAnalytics = computeSalesAnalytics(billsRes.data || []);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={restaurantRes.data.name}
        subtitle={`Owner Control Center • /r/${restaurantRes.data.slug}`}
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={restaurantRes.data.primary_color}
        navItems={[
          { label: "Owner Panel & Charts", href: "/owner" },
          { label: "Cashier Monitor", href: "/cashier" },
          { label: "Kitchen Monitor", href: "/kitchen" },
          { label: "Waiter Monitor", href: "/waiter" },
        ]}
      />
      <OwnerSettingsWorkspace
        restaurant={restaurantRes.data as OwnerRestaurantData}
        settings={settingsRes.data as OwnerSettingsData}
        staff={staff}
        currentUserId={auth.userId}
        salesAnalytics={ownerAnalytics}
      />
    </div>
  );
}

export default function OwnerPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Owner dashboard...
        </div>
      }
    >
      <OwnerPageContent />
    </Suspense>
  );
}
