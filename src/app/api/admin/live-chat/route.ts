import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const adminSendSchema = z.object({
  restaurantId: z.string().uuid(),
  message: z.string().trim().min(1, "Message cannot be empty.").max(2000),
});

export async function GET(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const restaurantId = searchParams.get("restaurantId");
  const markSeen = searchParams.get("markSeen") === "1";
  const admin = createAdminSupabaseClient();

  if (restaurantId && markSeen) {
    await admin
      .from("agency_chat_messages")
      .update({ seen_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("sender_role", "owner")
      .is("seen_at", null);
  }

  const [restsRes, allMsgsRes, activeMsgsRes] = await Promise.all([
    admin
      .from("restaurants")
      .select("id, name, slug, phone, status")
      .order("name", { ascending: true }),
    admin
      .from("agency_chat_messages")
      .select("restaurant_id, sender_role, message, seen_at, created_at")
      .order("created_at", { ascending: false })
      .limit(1000),
    restaurantId
      ? admin
          .from("agency_chat_messages")
          .select("id, sender_role, sender_name, message, seen_at, created_at")
          .eq("restaurant_id", restaurantId)
          .order("created_at", { ascending: true })
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const lastMsgMap = new Map<
    string,
    { message: string; createdAt: string; senderRole: string }
  >();
  const unreadMap = new Map<string, number>();

  for (const m of allMsgsRes.data || []) {
    if (!lastMsgMap.has(m.restaurant_id)) {
      lastMsgMap.set(m.restaurant_id, {
        message: m.message,
        createdAt: m.created_at,
        senderRole: m.sender_role,
      });
    }
    if (m.sender_role === "owner" && !m.seen_at) {
      unreadMap.set(m.restaurant_id, (unreadMap.get(m.restaurant_id) || 0) + 1);
    }
  }

  const threads = (restsRes.data || [])
    .map((r) => {
      const last = lastMsgMap.get(r.id);
      return {
        restaurantId: r.id,
        restaurantName: r.name,
        slug: r.slug,
        phone: r.phone || "",
        status: r.status || "active",
        unreadCount: unreadMap.get(r.id) || 0,
        lastMessage: last?.message || null,
        lastSenderRole: last?.senderRole || null,
        lastMessageAt: last?.createdAt || null,
      };
    })
    .sort((a, b) => {
      if (b.unreadCount !== a.unreadCount) return b.unreadCount - a.unreadCount;
      if (a.lastMessageAt && b.lastMessageAt) {
        return (
          new Date(b.lastMessageAt).getTime() -
          new Date(a.lastMessageAt).getTime()
        );
      }
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return a.restaurantName.localeCompare(b.restaurantName);
    });

  const messages = (activeMsgsRes.data || []).map((m) => ({
    id: m.id,
    senderRole: m.sender_role as "owner" | "super_admin",
    senderName: m.sender_name,
    message: m.message,
    seenAt: m.seen_at,
    createdAt: m.created_at,
  }));

  return NextResponse.json({ threads, messages });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = adminSendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid message." },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("agency_chat_messages")
    .insert({
      restaurant_id: parsed.data.restaurantId,
      sender_id: guard.auth.userId,
      sender_role: "super_admin",
      sender_name: guard.auth.fullName || "Misti Agency",
      message: parsed.data.message,
    })
    .select("id, sender_role, sender_name, message, seen_at, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json(
    {
      message: {
        id: data.id,
        senderRole: data.sender_role,
        senderName: data.sender_name,
        message: data.message,
        seenAt: data.seen_at,
        createdAt: data.created_at,
      },
    },
    { status: 201 }
  );
}
