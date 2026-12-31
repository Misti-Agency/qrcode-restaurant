import { checkRateLimit } from "@/lib/security/rateLimiter";
import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

interface CountryPriceEntry {
  currency: string;
  monthly_minor: number;
  yearly_minor: number | null;
  is_custom?: boolean;
}

export async function GET(request: Request) {
  try {
    const rlIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit({ key: "pub_pricing:" + rlIp, limit: 120, windowMs: 60000 });
    if (!rl.allowed) {
      return NextResponse.json({ error: "Too many requests. Please wait a moment and try again." }, { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } });
    }
    const { searchParams } = new URL(request.url);
    const countryParam = (searchParams.get("country") || "IN")
      .trim()
      .toUpperCase();

    const admin = createAdminSupabaseClient();
    const [plansRes, currenciesRes, trialRes, offerRes] = await Promise.all([
      admin
        .from("subscription_plans")
        .select(
          "plan_code, name, description, billing_cycle, base_currency, monthly_price_minor, yearly_price_minor, country_pricing, max_branches, max_tables, max_staff, is_most_popular, is_custom_pricing, display_order, features"
        )
        .eq("is_active", true)
        .eq("is_archived", false)
        .eq("is_publicly_visible", true)
        .order("display_order", { ascending: true }),
      admin
        .from("currencies")
        .select("currency_code, symbol, decimal_places, symbol_position")
        .eq("is_active", true),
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
    ]);

    const currMap = new Map(
      (currenciesRes.data || []).map((c) => [c.currency_code, c])
    );

    const publishedPlans = (plansRes.data || []).map((p) => {
      const cpMap = (p.country_pricing || {}) as Record<string, CountryPriceEntry>;
      // Never auto-convert to USD: pick requested country if configured, else US, else plan base
      const matched =
        cpMap[countryParam] ||
        cpMap["US"] || {
          currency: p.base_currency || "INR",
          monthly_minor: p.monthly_price_minor || 0,
          yearly_minor: p.yearly_price_minor ?? null,
          is_custom: Boolean(p.is_custom_pricing),
        };

      const currMeta = currMap.get(matched.currency) || {
        currency_code: matched.currency,
        symbol: matched.currency === "INR" ? "₹" : "$",
        decimal_places: 2,
        symbol_position: "before",
      };

      const monthlyMajor = Number(((matched.monthly_minor || 0) / 100).toFixed(2));
      const yearlyMajor =
        matched.yearly_minor !== null && matched.yearly_minor !== undefined
          ? Number((matched.yearly_minor / 100).toFixed(2))
          : null;

      const annualizedMonthly = monthlyMajor * 12;
      const yearlySavingsAmount =
        yearlyMajor !== null && annualizedMonthly > yearlyMajor
          ? Number((annualizedMonthly - yearlyMajor).toFixed(2))
          : 0;
      const yearlySavingsPercent =
        yearlyMajor !== null && annualizedMonthly > 0
          ? Math.round(((annualizedMonthly - yearlyMajor) / annualizedMonthly) * 100)
          : 0;

      return {
        planCode: p.plan_code,
        name: p.name,
        description: p.description,
        isMostPopular: Boolean(p.is_most_popular),
        isCustomPricing: Boolean(p.is_custom_pricing || matched.is_custom),
        currency: {
          code: currMeta.currency_code,
          symbol: currMeta.symbol,
          symbolPosition: currMeta.symbol_position,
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

    return NextResponse.json(
      {
        ok: true,
        brand: "Misti Agency",
        countryCode: countryParam,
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
        paymentSeparationNotice:
          "Subscription fees are billed by Misti Agency. Restaurant customer food-order payments settle directly through each restaurant's own payment gateway with 0% food-order commission.",
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "public, max-age=60, stale-while-revalidate=120",
        },
      }
    );
  } catch (err) {
    console.error("Public pricing API error:", err);
    return NextResponse.json(
      { error: "Unable to load published pricing plans." },
      { status: 500 }
    );
  }
}
