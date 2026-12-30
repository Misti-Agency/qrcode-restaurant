import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const role = (searchParams.get("role") || "").trim();
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const restaurantId = (searchParams.get("restaurantId") || "").trim();

  const admin = createAdminSupabaseClient();
  let query = admin
    .from("audit_logs")
    .select(
      "id, restaurant_id, actor_id, actor_role, action, entity_type, entity_id, reason, metadata, ip_address, created_at, restaurants ( name, restaurant_code )"
    )
    .order("created_at", { ascending: false })
    .limit(200);

  if (role && role !== "all") query = query.eq("actor_role", role);
  if (restaurantId && restaurantId !== "all")
    query = query.eq("restaurant_id", restaurantId);

  const [logsRes, restRes] = await Promise.all([
    query,
    admin
      .from("restaurants")
      .select("id, name, restaurant_code")
      .order("name", { ascending: true }),
  ]);

  const rows = (logsRes.data || []).filter(
    (r) => !q || JSON.stringify(r).toLowerCase().includes(q)
  );

  return NextResponse.json({
    ok: true,
    logs: rows,
    restaurants: restRes.data || [],
  });
}
