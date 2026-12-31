import { PublicMarketingWebsite } from "@/components/marketing/PublicMarketingWebsite";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  PUBLIC_COUNTRY_OPTIONS,
  getLiveUsdExchangeRates,
  getPublicCountryOption,
} from "@/lib/billing/liveExchangeRates";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  try {
    const countryOpt = getPublicCountryOption("IN");
    const admin = createAdminSupabaseClient();

    const [plansRes, trialRes, offerRes, profileRes, fxSnap] = await Promise.all([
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
      getLiveUsdExchangeRates(),
    ]);

    const plans = (plansRes.data || []).map((p) => {
      const cpMap = (p.country_pricing || {}) as Record<
        string,
        { currency: string; monthly_minor: number; yearly_minor: number | null; is_custom?: boolean }
      >;
      const inEntry = cpMap["IN"];
      const mo = Number((((inEntry?.monthly_minor ?? p.monthly_price_minor) || 0) / 100).toFixed(2));
      const yrMin = inEntry?.yearly_minor !== undefined ? inEntry.yearly_minor : p.yearly_price_minor;
      const yr = yrMin !== null && yrMin !== undefined ? Number((yrMin / 100).toFixed(2)) : null;
      const annualized = mo * 12;
      const saveAmt = yr !== null && annualized > yr ? Math.round(annualized - yr) : 0;
      const savePct = yr !== null && annualized > 0 ? Math.round(((annualized - yr) / annualized) * 100) : 0;

      return {
        planId: p.id,
        planCode: p.plan_code,
        name: p.name,
        description: p.description || "",
        isMostPopular: Boolean(p.is_most_popular),
        isCustomPricing: Boolean(p.is_custom_pricing),
        pricingSource: "india_local",
        currency: {
          code: countryOpt.currencyCode,
          symbol: countryOpt.symbol,
          decimals: countryOpt.decimals,
          symbolPosition: countryOpt.symbolPosition,
        },
        pricing: {
          monthly: mo,
          yearly: yr,
          yearlySavingsAmount: saveAmt,
          yearlySavingsPercent: savePct,
        },
        limits: {
          branches: p.max_branches === null ? "Unlimited" : p.max_branches,
          tablesAndQr: p.max_tables === null ? "Unlimited" : p.max_tables,
          staffAccounts: p.max_staff === null ? "Unlimited" : p.max_staff,
        },
        features: Array.isArray(p.features) ? (p.features as string[]) : [],
      };
    });

    const offer = offerRes.data;
    const spotsLeft =
      offer && offer.max_redemptions
        ? Math.max(0, offer.max_redemptions - (offer.redemption_count || 0))
        : null;

    return (
      <PublicMarketingWebsite
        initialData={{
          countryCode: "IN",
          countryName: "India",
          currency: countryOpt,
          countries: PUBLIC_COUNTRY_OPTIONS,
          exchangeRate: {
            base: "USD",
            target: "INR",
            rate: fxSnap.rates["INR"] || 85,
            source: fxSnap.source,
            updatedAt: fxSnap.fetchedAt,
          },
          contact: (profileRes.data?.setting_value as Record<string, string>) || {
            supportEmail: "agencymisti@gmail.com",
            registeredAddress: "Surat, Gujarat, India",
          },
          trial: (trialRes.data?.setting_value as {
            enabled: boolean;
            trialDays: number;
            trialPlanCode: string;
            creditCardRequired: boolean;
          }) || {
            enabled: true,
            trialDays: 14,
            trialPlanCode: "growth",
            creditCardRequired: false,
          },
          launchOffer: offer
            ? {
                code: offer.code,
                campaignName: offer.campaign_name || offer.code,
                description: offer.description || "",
                discountValue: Number(offer.discount_value),
                spotsRemaining: spotsLeft,
              }
            : null,
          plans,
        }}
      />
    );
  } catch {
    return <PublicMarketingWebsite initialData={null} />;
  }
}
