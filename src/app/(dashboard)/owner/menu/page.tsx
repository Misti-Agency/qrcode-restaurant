import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { MenuManagerWorkspace } from "@/components/owner/MenuManagerWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";
import type {
  DietaryType,
  MenuAddOnItem,
  MenuCategoryItem,
  MenuDishItem,
  MenuVariantItem,
} from "@/types/menu";

async function OwnerMenuContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const restaurantId = auth.membership.restaurantId;
  const supabase = await createServerSupabaseClient();

  const [settingsRes, categoriesRes, itemsRes, variantsRes, addOnsRes, linksRes] =
    await Promise.all([
      supabase
        .from("restaurant_settings")
        .select("currency_symbol")
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      supabase
        .from("menu_categories")
        .select("id, name_en, name_gu, name_hi, sort_order, is_active")
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("menu_items")
        .select(
          "id, category_id, name_en, name_gu, name_hi, description_en, description_gu, description_hi, portion_label, taste_tags, base_price, dietary_type, image_url, is_available, is_active, allow_addons, allow_instructions, sort_order"
        )
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: false }),
      supabase
        .from("item_variants")
        .select(
          "id, menu_item_id, name_en, name_gu, name_hi, price, is_default, is_available, sort_order"
        )
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true }),
      supabase
        .from("add_ons")
        .select(
          "id, name_en, name_gu, name_hi, portion_label, price, is_available, auto_attach"
        )
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: true }),
      supabase
        .from("menu_item_add_ons")
        .select("menu_item_id, add_on_id")
        .eq("restaurant_id", restaurantId),
    ]);

  const variantsByItem = new Map<string, MenuVariantItem[]>();
  for (const v of variantsRes.data || []) {
    const arr = variantsByItem.get(v.menu_item_id) || [];
    arr.push({
      id: v.id,
      menu_item_id: v.menu_item_id,
      name_en: v.name_en,
      name_gu: v.name_gu,
      name_hi: v.name_hi,
      price: Number(v.price) || 0,
      is_default: v.is_default,
      is_available: v.is_available,
      sort_order: v.sort_order,
    });
    variantsByItem.set(v.menu_item_id, arr);
  }

  const addOnLinksByItem = new Map<string, string[]>();
  for (const link of linksRes.data || []) {
    const arr = addOnLinksByItem.get(link.menu_item_id) || [];
    arr.push(link.add_on_id);
    addOnLinksByItem.set(link.menu_item_id, arr);
  }

  const dishes: MenuDishItem[] = (itemsRes.data || []).map((item) => ({
    id: item.id,
    category_id: item.category_id,
    name_en: item.name_en,
    name_gu: item.name_gu,
    name_hi: item.name_hi,
    description_en: item.description_en,
    description_gu: item.description_gu,
    description_hi: item.description_hi,
    portion_label: item.portion_label ?? null,
    taste_tags: Array.isArray(item.taste_tags) ? item.taste_tags : [],
    base_price: Number(item.base_price) || 0,
    dietary_type: item.dietary_type as DietaryType,
    image_url: item.image_url,
    is_available: item.is_available,
    is_active: item.is_active,
    allow_addons: item.allow_addons ?? true,
    allow_instructions: item.allow_instructions ?? true,
    sort_order: item.sort_order,
    variants: variantsByItem.get(item.id) || [],
    addOnIds: addOnLinksByItem.get(item.id) || [],
  }));

  const addOns: MenuAddOnItem[] = (addOnsRes.data || []).map((a) => ({
    id: a.id,
    name_en: a.name_en,
    name_gu: a.name_gu,
    name_hi: a.name_hi,
    portion_label: a.portion_label ?? null,
    price: Number(a.price) || 0,
    is_available: a.is_available,
    auto_attach: a.auto_attach ?? true,
  }));

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Smart Menu Manager (Worldwide Catalog)"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      <MenuManagerWorkspace
        currencySymbol={settingsRes.data?.currency_symbol || "₹"}
        categories={(categoriesRes.data || []) as MenuCategoryItem[]}
        dishes={dishes}
        addOns={addOns}
      />
    </div>
  );
}

export default function OwnerMenuPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Smart Menu Manager...
        </div>
      }
    >
      <OwnerMenuContent />
    </Suspense>
  );
}
