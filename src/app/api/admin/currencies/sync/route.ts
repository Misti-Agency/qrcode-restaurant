import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const admin = createAdminSupabaseClient();
    const { data: activeCurrencies } = await admin
      .from("currencies")
      .select("currency_code")
      .eq("is_active", true);

    const targets = (activeCurrencies || [])
      .map((c) => c.currency_code)
      .filter((code) => code !== "USD");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const apiRes = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
      cache: "no-store",
    }).finally(() => clearTimeout(timer));

    if (!apiRes.ok) {
      return NextResponse.json(
        {
          error:
            "Live exchange-rate feed unavailable right now. You can enter a manual rate override below.",
        },
        { status: 502 }
      );
    }

    const payload = await apiRes.json();
    const ratesObj: Record<string, number> = payload?.rates || {};
    const rowsToInsert = targets
      .filter((code) => typeof ratesObj[code] === "number" && ratesObj[code] > 0)
      .map((code) => ({
        base_currency: "USD",
        target_currency: code,
        rate: Number(ratesObj[code].toFixed(6)),
        source: "auto_api",
        notes: `Synced from open.er-api.com (${payload?.time_last_update_utc || "live"})`,
        updated_by: guard.auth.userId,
      }));

    if (rowsToInsert.length === 0) {
      return NextResponse.json(
        { error: "No matching currency rates returned by upstream feed." },
        { status: 502 }
      );
    }

    const { error } = await admin.from("exchange_rates").insert(rowsToInsert);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "exchange_rates.synced_auto",
      entityType: "exchange_rate",
      entityId: "USD",
      metadata: { syncedPairs: rowsToInsert.length },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({
      ok: true,
      syncedCount: rowsToInsert.length,
    });
  } catch (err) {
    console.error("Exchange rate sync error:", err);
    return NextResponse.json(
      {
        error:
          "Could not reach live exchange rate provider. Use manual override if offline.",
      },
      { status: 502 }
    );
  }
}
