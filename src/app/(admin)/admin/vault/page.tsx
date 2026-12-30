import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { RestaurantDataVaultWorkspace } from "@/components/admin/RestaurantDataVaultWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminDataVaultPage(props: {
  searchParams: Promise<{ restaurantId?: string; tab?: string }>;
}) {
  const sp = await props.searchParams;
  const admin = createAdminSupabaseClient();
  const { data: restaurants } = await admin
    .from("restaurants")
    .select("id, restaurant_code, name, slug, status")
    .order("created_at", { ascending: false });

  const list = restaurants || [];
  const initialId =
    sp.restaurantId && list.some((r) => r.id === sp.restaurantId)
      ? sp.restaurantId
      : list[0]?.id || "";

  return (
    <RestaurantDataVaultWorkspace
      restaurants={list}
      initialRestaurantId={initialId}
      initialTab={sp.tab}
    />
  );
}
