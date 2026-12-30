import { Suspense } from "react";
import { AlertTriangle, ShieldAlert } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { CustomerMenuExperience } from "@/components/customer/CustomerMenuExperience";
import { normalizeQrDesign } from "@/types/qrDesign";
import type { DietaryType } from "@/types/menu";
import type { SecurityMode } from "@/types/database";
import type {
  CustomerAddOn,
  CustomerCategory,
  CustomerDish,
  CustomerVariant,
} from "@/types/customerMenu";

export const dynamic = "force-dynamic";

interface TableQrPageProps {
  params: Promise<{ slug: string; token: string }>;
}

async function TableQrMenuContent({ params }: TableQrPageProps) {
  const { slug, token } = await params;
  const admin = createAdminSupabaseClient();

  const { data: restaurant } = await admin
    .from("restaurants")
    .select(
      "id, name, slug, phone, address, status, primary_color, secondary_color, welcome_message_en, welcome_message_gu, welcome_message_hi"
    )
    .eq("slug", slug.toLowerCase())
    .maybeSingle();

  if (!restaurant) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Restaurant Not Found
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This QR link is invalid. Please scan the official QR code on your table.
          </p>
        </div>
      </main>
    );
  }

  if (restaurant.status !== "active") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            {restaurant.name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            QR ordering is temporarily paused for this restaurant. Please order
            with our staff directly.
          </p>
        </div>
      </main>
    );
  }

  const { data: table } = await admin
    .from("restaurant_tables")
    .select("id, table_number, display_name, zone, is_active, qr_token")
    .eq("restaurant_id", restaurant.id)
    .eq("qr_token", token)
    .maybeSingle();

  if (!table) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Invalid or Expired Table QR Code
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This QR code has been revoked or replaced for security. Please ask
            your waiter for the updated table QR.
          </p>
        </div>
      </main>
    );
  }

  if (!table.is_active) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Table {table.table_number} Is Currently Closed
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Ordering for this table is temporarily turned off. Please check with
            restaurant staff.
          </p>
        </div>
      </main>
    );
  }

  const [settingsRes, categoriesRes, itemsRes, variantsRes, addOnsRes, linksRes] =
    await Promise.all([
      admin
        .from("restaurant_settings")
        .select(
          "currency_symbol, gst_enabled, tax_percent, service_charge_percent, default_language, security_mode, feature_flags, qr_design, pay_first_enabled, upi_id, upi_payee_name"
        )
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
      admin
        .from("menu_categories")
        .select("id, name_en, name_gu, name_hi")
        .eq("restaurant_id", restaurant.id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      admin
        .from("menu_items")
        .select(
          "id, category_id, name_en, name_gu, name_hi, description_en, description_gu, description_hi, taste_tags, base_price, dietary_type, image_url, is_available, allow_addons, allow_instructions"
        )
        .eq("restaurant_id", restaurant.id)
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      admin
        .from("item_variants")
        .select("id, menu_item_id, name_en, name_gu, name_hi, price, is_default")
        .eq("restaurant_id", restaurant.id)
        .eq("is_available", true)
        .order("sort_order", { ascending: true }),
      admin
        .from("add_ons")
        .select("id, name_en, name_gu, name_hi, portion_label, price")
        .eq("restaurant_id", restaurant.id)
        .eq("is_available", true)
        .order("created_at", { ascending: true }),
      admin
        .from("menu_item_add_ons")
        .select("menu_item_id, add_on_id")
        .eq("restaurant_id", restaurant.id),
    ]);

  const settings = settingsRes.data;
  const qrDesign = normalizeQrDesign(settings?.qr_design);
  const featureFlags = (settings?.feature_flags || {}) as Record<string, boolean>;

  const variantsByItem = new Map<string, CustomerVariant[]>();
  for (const v of variantsRes.data || []) {
    const arr = variantsByItem.get(v.menu_item_id) || [];
    arr.push({
      id: v.id,
      name_en: v.name_en,
      name_gu: v.name_gu,
      name_hi: v.name_hi,
      price: Number(v.price) || 0,
      is_default: v.is_default,
    });
    variantsByItem.set(v.menu_item_id, arr);
  }

  const addOnLinksByItem = new Map<string, string[]>();
  for (const link of linksRes.data || []) {
    const arr = addOnLinksByItem.get(link.menu_item_id) || [];
    arr.push(link.add_on_id);
    addOnLinksByItem.set(link.menu_item_id, arr);
  }

  const dishes: CustomerDish[] = (itemsRes.data || []).map((item) => ({
    id: item.id,
    category_id: item.category_id,
    name_en: item.name_en,
    name_gu: item.name_gu,
    name_hi: item.name_hi,
    description_en: item.description_en,
    description_gu: item.description_gu,
    description_hi: item.description_hi,
    taste_tags: Array.isArray(item.taste_tags) ? item.taste_tags : [],
    base_price: Number(item.base_price) || 0,
    dietary_type: item.dietary_type as DietaryType,
    image_url: item.image_url,
    is_available: item.is_available,
    allow_addons: item.allow_addons ?? true,
    allow_instructions: item.allow_instructions ?? true,
    variants: variantsByItem.get(item.id) || [],
    addOnIds: addOnLinksByItem.get(item.id) || [],
  }));

  const addOns: CustomerAddOn[] = (addOnsRes.data || []).map((a) => ({
    id: a.id,
    name_en: a.name_en,
    name_gu: a.name_gu,
    name_hi: a.name_hi,
    portion_label: a.portion_label ?? null,
    price: Number(a.price) || 0,
  }));

  return (
    <CustomerMenuExperience
      restaurant={{
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        phone: restaurant.phone,
        address: restaurant.address,
        primaryColor: restaurant.primary_color || "#ea580c",
        secondaryColor: restaurant.secondary_color || "#0f172a",
        logoUrl: qrDesign.logoUrl,
        welcomeEn:
          restaurant.welcome_message_en ||
          "Welcome! Browse our menu and order directly from your table.",
        welcomeGu: restaurant.welcome_message_gu,
        welcomeHi: restaurant.welcome_message_hi,
        currencySymbol: settings?.currency_symbol || "₹",
        gstEnabled: Boolean(settings?.gst_enabled),
        taxPercent: Number(settings?.tax_percent) || 0,
        serviceChargePercent: Number(settings?.service_charge_percent) || 0,
        defaultLanguage: settings?.default_language || "en",
        securityMode: (settings?.security_mode as SecurityMode) || "simple_manual",
        waiterCallEnabled: featureFlags.waiter_call !== false,
        orderNotesEnabled: featureFlags.order_notes !== false,
        payFirstEnabled: Boolean(settings?.pay_first_enabled && settings?.upi_id),
        upiId: settings?.upi_id ?? null,
        upiPayeeName: settings?.upi_payee_name || restaurant.name,
      }}
      table={{
        id: table.id,
        tableNumber: table.table_number,
        displayName: table.display_name,
        zone: table.zone || "Main Hall",
        qrToken: table.qr_token,
      }}
      categories={(categoriesRes.data || []) as CustomerCategory[]}
      dishes={dishes}
      addOns={addOns}
    />
  );
}

export default function TableQrPage(props: TableQrPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading menu...
        </div>
      }
    >
      <TableQrMenuContent params={props.params} />
    </Suspense>
  );
}
