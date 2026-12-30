import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const slug = (searchParams.get("slug") || "").trim().toLowerCase();
    const qrToken = (searchParams.get("token") || "").trim();
    const sessionToken = (searchParams.get("sessionToken") || "").trim();

    if (!slug || !qrToken || !sessionToken) {
      return NextResponse.json({ ok: true, session: null, orders: [] });
    }

    const admin = createAdminSupabaseClient();

    const { data: restaurant } = await admin
      .from("restaurants")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    if (!restaurant) {
      return NextResponse.json({ ok: true, session: null, orders: [] });
    }

    const { data: table } = await admin
      .from("restaurant_tables")
      .select("id")
      .eq("restaurant_id", restaurant.id)
      .eq("qr_token", qrToken)
      .maybeSingle();

    if (!table) {
      return NextResponse.json({ ok: true, session: null, orders: [] });
    }

    const { data: session } = await admin
      .from("table_sessions")
      .select("id, status, otp_verified_at, expires_at")
      .eq("restaurant_id", restaurant.id)
      .eq("table_id", table.id)
      .eq("session_token", sessionToken)
      .maybeSingle();

    if (!session) {
      return NextResponse.json({ ok: true, session: null, orders: [] });
    }

    const { data: orders } = await admin
      .from("orders")
      .select(
        `
        id,
        order_number,
        status,
        subtotal,
        customer_notes,
        rejection_reason,
        created_at,
        order_items (
          id,
          item_name_snapshot,
          variant_name_snapshot,
          quantity,
          line_total,
          addons_snapshot,
          item_notes
        )
      `
      )
      .eq("restaurant_id", restaurant.id)
      .eq("table_session_id", session.id)
      .order("created_at", { ascending: false });

    return NextResponse.json({
      ok: true,
      session: {
        status: session.status,
        isVerified: Boolean(session.otp_verified_at || session.status === "verified"),
      },
      orders: orders || [],
    });
  } catch (err) {
    console.error("Order status fetch error:", err);
    return NextResponse.json(
      { error: "Could not load live order status." },
      { status: 500 }
    );
  }
}
