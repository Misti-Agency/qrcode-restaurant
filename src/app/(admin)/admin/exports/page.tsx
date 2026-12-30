import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { ExportCenterWorkspace } from "@/components/admin/ExportCenterWorkspace";

export const dynamic = "force-dynamic";

export default async function AdminExportCenterPage(props: {
  searchParams: Promise<{ restaurantId?: string }>;
}) {
  const sp = await props.searchParams;
  const admin = createAdminSupabaseClient();
  const { data: restaurants } = await admin
    .from("restaurants")
    .select("id, restaurant_code, name")
    .order("created_at", { ascending: false });

  const list = restaurants || [];
  const initialId =
    sp.restaurantId && list.some((r) => r.id === sp.restaurantId)
      ? sp.restaurantId
      : list[0]?.id || "";

  return (
    <ExportCenterWorkspace
      restaurants={list}
      initialRestaurantId={initialId}
    />
  );
}
