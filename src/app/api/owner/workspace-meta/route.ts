import { NextResponse } from "next/server";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getRestaurantPlanLimits } from "@/lib/billing/planLimits";

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const [plan, notifsRes, readsRes] = await Promise.all([
    getRestaurantPlanLimits(restaurantId),
    admin
      .from("agency_notifications")
      .select("*")
      .eq("is_active", true)
      .or(`target_restaurant_id.is.null,target_restaurant_id.eq.${restaurantId}`)
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(25),
    admin
      .from("agency_notification_reads")
      .select("notification_id")
      .eq("restaurant_id", restaurantId),
  ]);

  const readIds = new Set((readsRes.data || []).map((r) => r.notification_id));
  const now = Date.now();

  const notifications = (notifsRes.data || [])
    .filter((n) => !n.expires_at || new Date(n.expires_at).getTime() > now)
    .map((n) => ({
      id: n.id,
      title: n.title,
      message: n.message,
      severity: n.severity || "info",
      actionLabel: n.action_label || null,
      actionUrl: n.action_url || null,
      isPinned: Boolean(n.is_pinned),
      isRead: readIds.has(n.id),
      sentByName: n.sent_by_name || "Misti Agency",
      createdAt: n.created_at,
    }));

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  return NextResponse.json({ plan, notifications, unreadCount });
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) return NextResponse.json({ error: guard.error }, { status: guard.status });

  const restaurantId = guard.auth.membership.restaurantId;
  const body = await request.json().catch(() => ({}));
  const admin = createAdminSupabaseClient();

  if (body.markAll) {
    const { data: activeNotifs } = await admin
      .from("agency_notifications")
      .select("id")
      .eq("is_active", true)
      .or(`target_restaurant_id.is.null,target_restaurant_id.eq.${restaurantId}`);

    const rows = (activeNotifs || []).map((n) => ({
      notification_id: n.id,
      restaurant_id: restaurantId,
    }));
    if (rows.length > 0) {
      await admin
        .from("agency_notification_reads")
        .upsert(rows, { onConflict: "notification_id,restaurant_id" });
    }
    return NextResponse.json({ ok: true });
  }

  if (typeof body.notificationId === "string" && body.notificationId) {
    await admin
      .from("agency_notification_reads")
      .upsert(
        { notification_id: body.notificationId, restaurant_id: restaurantId },
        { onConflict: "notification_id,restaurant_id" }
      );
  }

  return NextResponse.json({ ok: true });
}
