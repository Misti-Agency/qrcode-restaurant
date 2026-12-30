import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const upsertCurrencySchema = z.object({
  action: z.literal("upsert_currency"),
  currencyCode: z.string().trim().min(3).max(5),
  currencyName: z.string().trim().min(2).max(60),
  symbol: z.string().trim().min(1).max(8),
  decimalPlaces: z.number().int().min(0).max(4).default(2),
  thousandSeparator: z.string().max(2).default(","),
  decimalSeparator: z.string().max(2).default("."),
  symbolPosition: z.enum(["before", "after"]).default("before"),
  isActive: z.boolean().default(true),
});

const upsertCountrySchema = z.object({
  action: z.literal("upsert_country"),
  countryCode: z.string().trim().min(2).max(5),
  countryName: z.string().trim().min(2).max(80),
  callingCode: z.string().trim().min(1).max(10),
  defaultCurrencyCode: z.string().trim().min(3).max(5),
  defaultTimezone: z.string().trim().min(3).max(60),
  defaultLanguage: z.string().trim().min(2).max(12).default("en"),
  defaultTaxLabel: z.string().trim().min(1).max(25),
  defaultTaxIdLabel: z.string().trim().min(1).max(25),
  defaultTaxPercent: z.number().min(0).max(40),
  recommendedGateway: z.enum(["stripe", "razorpay", "paypal", "adyen"]).default("stripe"),
  isActive: z.boolean().default(true),
});

const manualRateSchema = z.object({
  action: z.literal("manual_rate"),
  baseCurrency: z.string().trim().min(3).max(5),
  targetCurrency: z.string().trim().min(3).max(5),
  rate: z.number().positive(),
  notes: z.string().trim().max(180).optional().default(""),
});

const reportingCurrencySchema = z.object({
  action: z.literal("set_reporting_currency"),
  currencyCode: z.string().trim().min(3).max(5),
  symbol: z.string().trim().min(1).max(8),
});

const postSchema = z.discriminatedUnion("action", [
  upsertCurrencySchema,
  upsertCountrySchema,
  manualRateSchema,
  reportingCurrencySchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [countriesRes, currenciesRes, ratesRes, historyRes, sysRes] =
    await Promise.all([
      admin.from("countries").select("*").order("country_name", { ascending: true }),
      admin.from("currencies").select("*").order("currency_code", { ascending: true }),
      admin
        .from("exchange_rates")
        .select("*")
        .order("effective_at", { ascending: false })
        .limit(120),
      admin
        .from("currency_change_history")
        .select("*, restaurants ( name, restaurant_code )")
        .order("created_at", { ascending: false })
        .limit(40),
      admin
        .from("system_settings")
        .select("setting_value")
        .eq("setting_key", "reporting_currency")
        .maybeSingle(),
    ]);

  // Compute latest rate per base->target pair
  const latestMap = new Map<string, (typeof ratesRes.data extends Array<infer U> | null ? U : never)>();
  for (const r of ratesRes.data || []) {
    const key = `${r.base_currency}:${r.target_currency}`;
    if (!latestMap.has(key)) latestMap.set(key, r);
  }

  return NextResponse.json({
    ok: true,
    countries: countriesRes.data || [],
    currencies: currenciesRes.data || [],
    latestRates: Array.from(latestMap.values()),
    rateHistory: (ratesRes.data || []).slice(0, 40),
    currencyChangeHistory: historyRes.data || [],
    reportingCurrency: sysRes.data?.setting_value || {
      currencyCode: "USD",
      symbol: "$",
    },
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const ip = getClientIpFromHeaders(request.headers);

    if (d.action === "upsert_currency") {
      const code = d.currencyCode.toUpperCase();
      const { error } = await admin.from("currencies").upsert(
        {
          currency_code: code,
          currency_name: d.currencyName,
          symbol: d.symbol,
          decimal_places: d.decimalPlaces,
          thousand_separator: d.thousandSeparator,
          decimal_separator: d.decimalSeparator,
          symbol_position: d.symbolPosition,
          is_active: d.isActive,
        },
        { onConflict: "currency_code" }
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "currency.upserted",
        entityType: "currency",
        entityId: code,
        metadata: { code, symbol: d.symbol, decimalPlaces: d.decimalPlaces },
        ipAddress: ip,
      });
      return NextResponse.json({ ok: true });
    }

    if (d.action === "upsert_country") {
      const code = d.countryCode.toUpperCase();
      const { error } = await admin.from("countries").upsert(
        {
          country_code: code,
          country_name: d.countryName,
          calling_code: d.callingCode,
          default_currency_code: d.defaultCurrencyCode.toUpperCase(),
          default_timezone: d.defaultTimezone,
          default_language: d.defaultLanguage,
          default_tax_label: d.defaultTaxLabel,
          default_tax_id_label: d.defaultTaxIdLabel,
          default_tax_percent: d.defaultTaxPercent,
          recommended_gateway: d.recommendedGateway,
          is_active: d.isActive,
        },
        { onConflict: "country_code" }
      );
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "country.upserted",
        entityType: "country",
        entityId: code,
        metadata: { code, currency: d.defaultCurrencyCode.toUpperCase() },
        ipAddress: ip,
      });
      return NextResponse.json({ ok: true });
    }

    if (d.action === "manual_rate") {
      const base = d.baseCurrency.toUpperCase();
      const target = d.targetCurrency.toUpperCase();
      if (base === target) {
        return NextResponse.json(
          { error: "Base and target currencies must be different." },
          { status: 400 }
        );
      }
      const { error } = await admin.from("exchange_rates").insert({
        base_currency: base,
        target_currency: target,
        rate: d.rate,
        source: "manual_override",
        notes: d.notes || "Manual Super Admin override",
        updated_by: guard.auth.userId,
      });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: null,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "exchange_rate.manual_override",
        entityType: "exchange_rate",
        entityId: `${base}:${target}`,
        metadata: { base, target, rate: d.rate },
        ipAddress: ip,
      });
      return NextResponse.json({ ok: true });
    }

    // set_reporting_currency
    const { error } = await admin.from("system_settings").upsert(
      {
        setting_key: "reporting_currency",
        setting_value: {
          currencyCode: d.currencyCode.toUpperCase(),
          symbol: d.symbol,
        },
        updated_by: guard.auth.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "system.reporting_currency_changed",
      entityType: "system_settings",
      entityId: "reporting_currency",
      metadata: { currencyCode: d.currencyCode.toUpperCase() },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Countries/Currencies API error:", err);
    return NextResponse.json(
      { error: "Failed to save global currency setting." },
      { status: 500 }
    );
  }
}
