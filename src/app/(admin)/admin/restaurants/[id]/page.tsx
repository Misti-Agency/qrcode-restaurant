import { notFound } from "next/navigation";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { EnterpriseRestaurantManager } from "@/components/admin/EnterpriseRestaurantManager";

export const dynamic = "force-dynamic";

export default async function AdminRestaurantDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const admin = createAdminSupabaseClient();

  const [restRes, ownerRes, memberRes, branchesRes, docsRes, ordersRes, staffRes, tablesRes] =
    await Promise.all([
      admin.from("restaurants").select("*").eq("id", id).maybeSingle(),
      admin
        .from("restaurant_owners")
        .select("*")
        .eq("restaurant_id", id)
        .maybeSingle(),
      admin
        .from("restaurant_members")
        .select("profiles ( username )")
        .eq("restaurant_id", id)
        .eq("role_code", "owner")
        .limit(1)
        .maybeSingle(),
      admin
        .from("restaurant_branches")
        .select("*")
        .eq("restaurant_id", id)
        .order("is_primary", { ascending: false }),
      admin
        .from("restaurant_documents")
        .select("*")
        .eq("restaurant_id", id)
        .order("uploaded_at", { ascending: false }),
      admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", id),
      admin
        .from("restaurant_members")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", id)
        .eq("is_active", true),
      admin
        .from("restaurant_tables")
        .select("id", { count: "exact", head: true })
        .eq("restaurant_id", id),
    ]);

  if (!restRes.data) notFound();

  const ownerProfile = Array.isArray(memberRes.data?.profiles)
    ? memberRes.data?.profiles[0]
    : memberRes.data?.profiles;

  return (
    <EnterpriseRestaurantManager
      restaurant={restRes.data}
      owner={ownerRes.data}
      ownerUsername={ownerProfile?.username ?? null}
      branches={branchesRes.data || []}
      documents={docsRes.data || []}
      metrics={{
        totalOrders: ordersRes.count || 0,
        totalStaff: staffRes.count || 0,
        totalTables: tablesRes.count || 0,
      }}
    />
  );
}
