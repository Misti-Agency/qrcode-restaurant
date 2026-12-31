import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const createNotificationSchema = z.object({
  targetRestaurantId: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(2, "Title is required.").max(140),
  message: z.string().trim().min(3, "Message is required.").max(1500),
  severity: z.enum(["info", "success", "warning", "urgent"]).default("info"),
  actionLabel: z.string().trim().max(50).optional().nullable(),
  actionUrl: z.string().trim().max(300).optional().nullable(),
  isPinned: z.boolean().optional().default(false),
});

const patchNotificationSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean().optional(),
  isPinned: z.boolean().optional(),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [notifsRes, restsRes, readsRes] = await Promise.all([
    admin
      .from("agency_notifications")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("restaurants")
      .select("id, name, slug, status")
      .order("name", { ascending: true }),
    admin.from("agency_notification_reads").select("notification_id"),
  ]);

  if (notifsRes.error) {
    return NextResponse.json(
      { error: notifsRes.error.message },
      { status: 500 }
    );
  }

  const restMap = new Map<string, string>();
  for (const r of restsRes.data || []) {
    restMap.set(r.id, r.name);
  }

  const readCounts = new Map<string, number>();
  for (const rd of readsRes.data || []) {
    readCounts.set(
      rd.notification_id,
      (readCounts.get(rd.notification_id) || 0) + 1
    );
  }

  const notifications = (notifsRes.data || []).map((n) => ({
    id: n.id,
    targetRestaurantId: n.target_restaurant_id,
    targetRestaurantName: n.target_restaurant_id
      ? restMap.get(n.target_restaurant_id) || "Specific Restaurant"
      : "All Restaurants (Broadcast)",
    title: n.title,
    message: n.message,
    severity: n.severity,
    actionLabel: n.action_label,
    actionUrl: n.action_url,
    isPinned: Boolean(n.is_pinned),
    isActive: Boolean(n.is_active),
    sentByName: n.sent_by_name || "Misti Agency",
    readCount: readCounts.get(n.id) || 0,
    createdAt: n.created_at,
  }));

  return NextResponse.json({
    notifications,
    restaurants: (restsRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status,
    })),
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid notification data." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  const { data, error } = await admin
    .from("agency_notifications")
    .insert({
      target_restaurant_id: d.targetRestaurantId || null,
      title: d.title,
      message: d.message,
      severity: d.severity,
      action_label: d.actionLabel || null,
      action_url: d.actionUrl || null,
      is_pinned: d.isPinned,
      is_active: true,
      sent_by_name: "Misti Agency",
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, notification: data }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = patchNotificationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const updates: Record<string, boolean> = {};
  if (typeof parsed.data.isActive === "boolean") {
    updates.is_active = parsed.data.isActive;
  }
  if (typeof parsed.data.isPinned === "boolean") {
    updates.is_pinned = parsed.data.isPinned;
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("agency_notifications")
    .update(updates)
    .eq("id", parsed.data.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Notification ID required." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("agency_notifications")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
