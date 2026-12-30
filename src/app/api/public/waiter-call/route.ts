import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/audit";
import { generateSessionToken } from "@/lib/security/orderSecurity";

const waiterCallSchema = z.object({
  slug: z.string().trim().min(1),
  qrToken: z.string().trim().min(6),
  sessionToken: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(2).max(80).default("Need Assistance"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = waiterCallSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid waiter call request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const clientIp = getClientIpFromHeaders(request.headers);

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id, status")
      .eq("slug", d.slug.toLowerCase())
      .maybeSingle();

    if (!restaurant || restaurant.status !== "active") {
      return NextResponse.json({ error: "Restaurant unavailable." }, { status: 403 });
    }

    const [{ data: table }, { data: settings }] = await Promise.all([
      admin
        .from("restaurant_tables")
        .select("id, table_number, is_active")
        .eq("restaurant_id", restaurant.id)
        .eq("qr_token", d.qrToken)
        .maybeSingle(),
      admin
        .from("restaurant_settings")
        .select("feature_flags, session_expiry_hours")
        .eq("restaurant_id", restaurant.id)
        .maybeSingle(),
    ]);

    if (!table || !table.is_active) {
      return NextResponse.json({ error: "Invalid or closed table." }, { status: 403 });
    }

    const flags = (settings?.feature_flags || {}) as Record<string, boolean>;
    if (flags.waiter_call === false) {
      return NextResponse.json(
        { error: "Waiter call button is disabled by this restaurant." },
        { status: 403 }
      );
    }

    // Anti-spam cooldown: max 1 call per table every 60 seconds
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000).toISOString();
    const { data: recentCall } = await admin
      .from("waiter_calls")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .gte("created_at", oneMinuteAgo)
      .limit(1)
      .maybeSingle();

    if (recentCall) {
      return NextResponse.json(
        { error: "Waiter has already been notified! Please wait a moment." },
        { status: 429 }
      );
    }

    const nowIso = new Date().toISOString();
    let activeSessionId: string | null = null;
    let activeSessionToken: string | null = d.sessionToken || null;

    if (d.sessionToken) {
      const { data: sess } = await admin
        .from("table_sessions")
        .select("id, session_token")
        .eq("restaurant_id", restaurant.id)
        .eq("table_id", table.id)
        .eq("session_token", d.sessionToken)
        .gt("expires_at", nowIso)
        .maybeSingle();

      if (sess) {
        activeSessionId = sess.id;
        activeSessionToken = sess.session_token;
      }
    }

    // Auto-create a table session if customer calls waiter before ordering
    if (!activeSessionId) {
      const expiryHours = Number(settings?.session_expiry_hours) || 4;
      const newToken = generateSessionToken();
      const { data: createdSess, error: sessErr } = await admin
        .from("table_sessions")
        .insert({
          restaurant_id: restaurant.id,
          table_id: table.id,
          session_token: newToken,
          status: "active",
          last_ip: clientIp,
          expires_at: new Date(
            Date.now() + expiryHours * 60 * 60 * 1000
          ).toISOString(),
        })
        .select("id, session_token")
        .single();

      if (sessErr || !createdSess) {
        return NextResponse.json(
          { error: sessErr?.message || "Could not start table session." },
          { status: 500 }
        );
      }
      activeSessionId = createdSess.id;
      activeSessionToken = createdSess.session_token;
    }

    const { data: created, error } = await admin
      .from("waiter_calls")
      .insert({
        restaurant_id: restaurant.id,
        table_id: table.id,
        table_session_id: activeSessionId,
        session_id: activeSessionId,
        reason: d.reason,
        status: "open",
      })
      .select("id")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Failed to notify waiter." },
        { status: 500 }
      );
    }

    try {
      await admin.from("audit_logs").insert({
        restaurant_id: restaurant.id,
        actor_id: null,
        actor_role: "customer",
        action: "waiter.called",
        entity_type: "waiter_call",
        entity_id: created.id,
        metadata: { tableNumber: table.table_number, reason: d.reason },
        ip_address: clientIp,
      });
    } catch {
      // non-blocking
    }

    return NextResponse.json(
      { ok: true, id: created.id, sessionToken: activeSessionToken },
      { status: 201 }
    );
  } catch (err) {
    console.error("Waiter call error:", err);
    return NextResponse.json(
      { error: "Could not send waiter call." },
      { status: 500 }
    );
  }
}
