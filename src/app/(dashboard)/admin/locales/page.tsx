import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import {
  AdminLocalesWorkspace,
  type AdminRestaurantLocaleRow,
} from "@/components/admin/AdminLocalesWorkspace";

export const dynamic = "force-dynamic";

async function AdminLocalesContent() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const admin = createAdminSupabaseClient();
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, is_super_admin")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_super_admin) redirect("/login");

  const { data: restaurants } = await admin
    .from("restaurants")
    .select(
      `
      id,
      name,
      slug,
      status,
      restaurant_settings (
        country_code,
        currency_code,
        currency_symbol,
        timezone,
        tax_label,
        tax_id_label,
        tax_percent,
        payment_gateway
      )
    `
    )
    .order("created_at", { ascending: false });

  const rows: AdminRestaurantLocaleRow[] = (restaurants || []).map((r) => {
    const s = Array.isArray(r.restaurant_settings)
      ? r.restaurant_settings[0]
      : r.restaurant_settings;
    return {
      restaurantId: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status,
      countryCode: s?.country_code || "IN",
      currencyCode: s?.currency_code || "INR",
      currencySymbol: s?.currency_symbol || "₹",
      timezone: s?.timezone || "Asia/Kolkata",
      taxLabel: s?.tax_label || "GST",
      taxIdLabel: s?.tax_id_label || "GSTIN",
      taxPercent: Number(s?.tax_percent) || 5,
      paymentGateway: s?.payment_gateway || "none",
    };
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title="Misti Orders SaaS"
        subtitle="Super Admin Global Country & Currency Control"
        userName={profile.full_name || "Super Admin"}
        roleBadge="SUPER ADMIN"
        accentColor="#ea580c"
        navItems={[
          { label: "Super Admin", href: "/admin" },
          { label: "Country & Currency", href: "/admin/locales" },
        ]}
      />
      <AdminLocalesWorkspace initialRows={rows} />
    </div>
  );
}

export default function AdminLocalesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Global Currency Settings...
        </div>
      }
    >
      <AdminLocalesContent />
    </Suspense>
  );
}
