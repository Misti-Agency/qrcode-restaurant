import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rateLimiter";
import {
  PUBLIC_COUNTRY_OPTIONS,
  getLiveUsdExchangeRates,
  getPublicCountryOption,
  roundForCurrency,
} from "@/lib/billing/liveExchangeRates";

export const dynamic = "force-dynamic";

interface CountryPriceEntry {
  currency: string;
  monthly_minor: number;
  yearly_minor: number | null;
  is_custom?: boolean;
}

export async function GET(request: Request) {
  try {
    const rlIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit({
      key: `pub_pricing:${rlIp}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const { searchParams } = new URL(request.url);
    const countryOpt = getPublicCountryOption(searchParams.get("country") || "IN");
    const countryParam = countryOpt.countryCode;

    const admin = createAdminSupabaseClient();
    const [plansRes, trialRes, offerRes, profileRes, platformGwRes, fxSnap] =
      await Promise.all([
        admin
          .from("subscription_plans")
          .select(
            "id, plan_code, name, description, billing_cycle, base_currency, monthly_price_minor, yearly_price_minor, country_pricing, max_branches, max_tables, max_staff, is_most_popular, is_custom_pricing, display_order, features"
          )
          .eq("is_active", true)
          .eq("is_archived", false)
          .eq("is_publicly_visible", true)
          .order("display_order", { ascending: true }),
        admin
          .from("system_settings")
          .select("setting_value")
          .eq("setting_key", "trial_policy")
          .maybeSingle(),
        admin
          .from("coupons")
          .select(
            "code, campaign_name, description, discount_type, discount_value, applies_to_cycle, max_redemptions, redemption_count, valid_until"
          )
          .eq("is_active", true)
          .eq("is_public_offer", true)
          .order("created_at", { ascending: true })
          .limit(1)
          .maybeSingle(),
        admin
          .from("system_settings")
          .select("setting_value")
          .eq("setting_key", "platform_profile")
          .maybeSingle(),
        admin
          .from("platform_payment_gateways")
          .select("provider, is_enabled, mode, connection_status")
          .eq("is_enabled", true),
        getLiveUsdExchangeRates(),
      ]);

    const liveRateFromUsd = fxSnap.rates[countryOpt.currencyCode] || 1;
    const isIndia = countryParam === "IN";

    const publishedPlans = (plansRes.data || []).map((p) => {
      const cpMap = (p.country_pricing || {}) as Record<string, CountryPriceEntry>;
      const inEntry = cpMap["IN"];
      const usEntry = cpMap["US"];
      const directEntry = cpMap[countryParam];

      const isCustom = Boolean(
        p.is_custom_pricing || (!isIndia && usEntry?.is_custom)
      );

      let monthlyMajor = 0;
      let yearlyMajor: number | null = null;
      let pricingSource: "india_local" | "usd_base" | "live_fx_converted" =
        "live_fx_converted";

      if (isIndia) {
        // India keeps exact INR pricing from DB (₹699, ₹1,499, ₹2,499, ₹4,999+)
        monthlyMajor = Number(
          (((inEntry?.monthly_minor ?? p.monthly_price_minor) || 0) / 100).toFixed(2)
        );
        const yrMin =
          inEntry?.yearly_minor !== undefined
            ? inEntry.yearly_minor
            : p.yearly_price_minor;
        yearlyMajor =
          yrMin !== null && yrMin !== undefined
            ? Number((yrMin / 100).toFixed(2))
            : null;
        pricingSource = "india_local";
      } else if (countryParam === "US") {
        // USA keeps exact USD international base ($19, $39, $69, Custom)
        monthlyMajor = Number((((usEntry?.monthly_minor) || 0) / 100).toFixed(2));
        yearlyMajor =
          usEntry?.yearly_minor !== null && usEntry?.yearly_minor !== undefined
            ? Number((usEntry.yearly_minor / 100).toFixed(2))
            : null;
        pricingSource = "usd_base";
      } else {
        // All other countries dynamically calculate from USD international base using LIVE hourly exchange rate
        const usdMo = Number((((usEntry?.monthly_minor) || 0) / 100).toFixed(2));
        const usdYr =
          usEntry?.yearly_minor !== null && usEntry?.yearly_minor !== undefined
            ? Number((usEntry.yearly_minor / 100).toFixed(2))
            : usdMo > 0
              ? usdMo * 10
              : null;

        if (usdMo > 0) {
          monthlyMajor = roundForCurrency(usdMo * liveRateFromUsd, countryOpt.decimals);
          yearlyMajor =
            usdYr !== null
              ? roundForCurrency(usdYr * liveRateFromUsd, countryOpt.decimals)
              : null;
        } else if (directEntry?.monthly_minor) {
          monthlyMajor = Number((directEntry.monthly_minor / 100).toFixed(2));
          yearlyMajor =
            directEntry.yearly_minor !== null && directEntry.yearly_minor !== undefined
              ? Number((directEntry.yearly_minor / 100).toFixed(2))
              : null;
        }
        pricingSource = "live_fx_converted";
      }

      const annualizedMonthly = monthlyMajor * 12;
      const yearlySavingsAmount =
        yearlyMajor !== null && annualizedMonthly > yearlyMajor
          ? roundForCurrency(annualizedMonthly - yearlyMajor, countryOpt.decimals)
          : 0;
      const yearlySavingsPercent =
        yearlyMajor !== null && annualizedMonthly > 0
          ? Math.round(((annualizedMonthly - yearlyMajor) / annualizedMonthly) * 100)
          : 0;

      return {
        planId: p.id,
        planCode: p.plan_code,
        name: p.name,
        description: p.description,
        isMostPopular: Boolean(p.is_most_popular),
        isCustomPricing: isCustom,
        pricingSource,
        currency: {
          code: countryOpt.currencyCode,
          symbol: countryOpt.symbol,
          decimals: countryOpt.decimals,
          symbolPosition: countryOpt.symbolPosition,
        },
        pricing: {
          monthly: monthlyMajor,
          yearly: yearlyMajor,
          yearlySavingsAmount,
          yearlySavingsPercent,
        },
        limits: {
          branches: p.max_branches === null ? "Unlimited" : p.max_branches,
          tablesAndQr: p.max_tables === null ? "Unlimited" : p.max_tables,
          staffAccounts: p.max_staff === null ? "Unlimited" : p.max_staff,
        },
        features: Array.isArray(p.features) ? p.features : [],
      };
    });

    const offer = offerRes.data;
    const offerSpotsLeft =
      offer && offer.max_redemptions
        ? Math.max(0, offer.max_redemptions - (offer.redemption_count || 0))
        : null;
    const offerValid =
      Boolean(offer) &&
      (offerSpotsLeft === null || offerSpotsLeft > 0) &&
      (!offer?.valid_until || new Date(offer.valid_until).getTime() > Date.now());

    const activeGateways = (platformGwRes.data || [])
      .filter((g) => g.connection_status === "configured" || g.connection_status === "verified")
      .map((g) => g.provider);

    return NextResponse.json(
      {
        ok: true,
        brand: "Misti Agency",
        countryCode: countryParam,
        countryName: countryOpt.countryName,
        currency: countryOpt,
        countries: PUBLIC_COUNTRY_OPTIONS,
        exchangeRate: {
          base: "USD",
          target: countryOpt.currencyCode,
          rate: liveRateFromUsd,
          source: fxSnap.source,
          updatedAt: fxSnap.fetchedAt,
        },
        activePlatformGateways: activeGateways,
        contact: profileRes.data?.setting_value || {
          companyName: "Misti Agency",
          productName: "Misti QR Cafe",
          supportEmail: "agencymisti@gmail.com",
          supportPhone: "",
          supportWhatsapp: "",
          registeredAddress: "Surat, Gujarat, India",
        },
        trial: trialRes.data?.setting_value || {
          enabled: true,
          trialDays: 14,
          trialPlanCode: "growth",
          creditCardRequired: false,
          autoChargeAfterExpiry: false,
        },
        launchOffer: offerValid
          ? {
              code: offer!.code,
              campaignName: offer!.campaign_name || offer!.code,
              description: offer!.description,
              discountType: offer!.discount_type,
              discountValue: Number(offer!.discount_value),
              appliesToCycle: offer!.applies_to_cycle,
              spotsRemaining: offerSpotsLeft,
            }
          : null,
        plans: publishedPlans,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (err) {
    console.error("Public pricing API error:", err);
    return NextResponse.json(
      { error: "Unable to load live pricing plans." },
      { status: 500 }
    );
  }
}
