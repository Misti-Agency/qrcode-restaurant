import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/audit";

const verifyOtpSchema = z.object({
  slug: z.string().trim().min(1),
  qrToken: z.string().trim().min(6),
  sessionToken: z.string().trim().min(10),
  otp: z.string().trim().regex(/^\d{4}$/, "Please enter the 4-digit OTP code."),
});

const MAX_OTP_ATTEMPTS = 5;

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifyOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid OTP code." },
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
      return NextResponse.json(
        { error: "Restaurant not active." },
        { status: 403 }
      );
    }

    const { data: table } = await admin
      .from("restaurant_tables")
      .select("id, table_number, is_active")
      .eq("restaurant_id", restaurant.id)
      .eq("qr_token", d.qrToken)
      .maybeSingle();

    if (!table || !table.is_active) {
      return NextResponse.json(
        { error: "Table QR is invalid or closed." },
        { status: 403 }
      );
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id, otp_code, otp_attempts, otp_verified_at, status, expires_at")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("session_token", d.sessionToken)
      .maybeSingle();

    if (!session) {
      return NextResponse.json(
        { error: "Table session not found. Please place your order again." },
        { status: 404 }
      );
    }

    if (session.otp_verified_at || session.status === "verified") {
      return NextResponse.json({ ok: true, alreadyVerified: true });
    }

    if ((Number(session.otp_attempts) || 0) >= MAX_OTP_ATTEMPTS) {
      return NextResponse.json(
        {
          error:
            "Too many wrong OTP attempts. Please ask your waiter or cashier to verify your table.",
        },
        { status: 429 }
      );
    }

    if (!session.otp_code || session.otp_code !== d.otp) {
      const nextAttempts = (Number(session.otp_attempts) || 0) + 1;
      await admin
        .from("table_sessions")
        .update({ otp_attempts: nextAttempts })
        .eq("id", session.id);

      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
      return NextResponse.json(
        {
          error: `Incorrect OTP code. ${remaining} attempt(s) remaining. Ask your waiter/cashier for Table ${table.table_number} OTP.`,
        },
        { status: 400 }
      );
    }

    // OTP Matched! Mark session verified and promote pending_otp orders
    const { data: settings } = await admin
      .from("restaurant_settings")
      .select("auto_approve_after_verified")
      .eq("restaurant_id", restaurant.id)
      .maybeSingle();

    const nextOrderStatus = settings?.auto_approve_after_verified
      ? "approved"
      : "pending_approval";

    const nowIso = new Date().toISOString();

    await Promise.all([
      admin
        .from("table_sessions")
        .update({
          status: "verified",
          otp_verified_at: nowIso,
        })
        .eq("id", session.id),
      admin
        .from("orders")
        .update({ status: nextOrderStatus })
        .eq("restaurant_id", restaurant.id)
        .eq("session_id", session.id)
        .eq("status", "pending_otp"),
    ]);

    try {
      await admin.from("audit_logs").insert({
        restaurant_id: restaurant.id,
        actor_id: null,
        actor_role: "customer",
        action: "order.otp_verified",
        entity_type: "table_session",
        entity_id: session.id,
        metadata: {
          tableNumber: table.table_number,
          promotedStatus: nextOrderStatus,
        },
        ip_address: clientIp,
      });
    } catch {
      // non-blocking
    }

    return NextResponse.json({
      ok: true,
      promotedStatus: nextOrderStatus,
    });
  } catch (err) {
    console.error("Verify OTP error:", err);
    return NextResponse.json(
      { error: "Failed to verify OTP." },
      { status: 500 }
    );
  }
}
