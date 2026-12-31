import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const start = Date.now();
  try {
    const admin = createAdminSupabaseClient();
    const { error } = await admin
      .from("restaurants")
      .select("id", { count: "exact", head: true });

    const dbLatencyMs = Date.now() - start;

    if (error) {
      return NextResponse.json(
        {
          ok: false,
          status: "degraded",
          database: "unreachable",
          latencyMs: dbLatencyMs,
          timestamp: new Date().toISOString(),
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      service: "Misti Agency — Misti Orders SaaS",
      status: "operational",
      database: "healthy",
      latencyMs: dbLatencyMs,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, status: "error", timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
