import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const sendSchema = z.object({
  message: z.string().trim().min(1, "Message cannot be empty.").max(2000),
});

export async function GET(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const restaurantId = guard.auth.membership.restaurantId;
  const { searchParams } = new URL(request.url);
  const markSeen = searchParams.get("markSeen") === "1";
  const admin = createAdminSupabaseClient();

  if (markSeen) {
    await admin
      .from("agency_chat_messages")
      .update({ seen_at: new Date().toISOString() })
      .eq("restaurant_id", restaurantId)
      .eq("sender_role", "super_admin")
      .is("seen_at", null);
  }

  const { data, error } = await admin
    .from("agency_chat_messages")
    .select("id, sender_role, sender_name, message, seen_at, created_at")
    .eq("restaurant_id", restaurantId)
    .order("created_at", { ascending: true })
    .limit(200);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const messages = (data || []).map((m) => ({
    id: m.id,
    senderRole: m.sender_role as "owner" | "super_admin",
    senderName: m.sender_name,
    message: m.message,
    seenAt: m.seen_at,
    createdAt: m.created_at,
  }));

  return NextResponse.json({ messages });
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid message." },
      { status: 400 }
    );
  }

  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const { data, error } = await admin
    .from("agency_chat_messages")
    .insert({
      restaurant_id: restaurantId,
      sender_id: guard.auth.userId,
      sender_role: "owner",
      sender_name: guard.auth.fullName || "Restaurant Owner",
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
