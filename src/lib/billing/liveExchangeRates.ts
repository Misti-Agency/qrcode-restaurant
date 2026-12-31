import "server-only";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface PublicCountryOption {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  symbol: string;
  decimals: number;
  symbolPosition: "before" | "after";
}

export const PUBLIC_COUNTRY_OPTIONS: PublicCountryOption[] = [
  { countryCode: "IN", countryName: "India", currencyCode: "INR", symbol: "₹", decimals: 0, symbolPosition: "before" },
  { countryCode: "US", countryName: "United States", currencyCode: "USD", symbol: "$", decimals: 2, symbolPosition: "before" },
  { countryCode: "GB", countryName: "United Kingdom", currencyCode: "GBP", symbol: "£", decimals: 2, symbolPosition: "before" },
  { countryCode: "AE", countryName: "UAE", currencyCode: "AED", symbol: "AED ", decimals: 0, symbolPosition: "before" },
  { countryCode: "DE", countryName: "Europe (EUR)", currencyCode: "EUR", symbol: "€", decimals: 2, symbolPosition: "before" },
  { countryCode: "RU", countryName: "Russia", currencyCode: "RUB", symbol: "₽", decimals: 0, symbolPosition: "after" },
  { countryCode: "CA", countryName: "Canada", currencyCode: "CAD", symbol: "C$", decimals: 2, symbolPosition: "before" },
  { countryCode: "AU", countryName: "Australia", currencyCode: "AUD", symbol: "A$", decimals: 2, symbolPosition: "before" },
  { countryCode: "SG", countryName: "Singapore", currencyCode: "SGD", symbol: "S$", decimals: 2, symbolPosition: "before" },
  { countryCode: "SA", countryName: "Saudi Arabia", currencyCode: "SAR", symbol: "SAR ", decimals: 0, symbolPosition: "before" },
  { countryCode: "JP", countryName: "Japan", currencyCode: "JPY", symbol: "¥", decimals: 0, symbolPosition: "before" },
  { countryCode: "CN", countryName: "China", currencyCode: "CNY", symbol: "¥", decimals: 0, symbolPosition: "before" },
  { countryCode: "BR", countryName: "Brazil", currencyCode: "BRL", symbol: "R$", decimals: 2, symbolPosition: "before" },
  { countryCode: "ZA", countryName: "South Africa", currencyCode: "ZAR", symbol: "R", decimals: 0, symbolPosition: "before" },
];

// Reasonable emergency fallback rates only if BOTH live FX API and DB exchange_rates are unavailable
const EMERGENCY_USD_RATES: Record<string, number> = {
  USD: 1,
  INR: 85.0,
  GBP: 0.79,
  AED: 3.6725,
  EUR: 0.92,
  RUB: 96.0,
  CAD: 1.4,
  AUD: 1.55,
  SGD: 1.35,
  SAR: 3.75,
  JPY: 155.0,
  CNY: 7.25,
  BRL: 5.9,
  ZAR: 18.2,
};

interface CachedFxSnapshot {
  rates: Record<string, number>;
  source: "live_api" | "db_exchange_rates" | "fallback";
  fetchedAt: string;
  expiresAtMs: number;
}

const ONE_HOUR_MS = 60 * 60 * 1000;
let fxCache: CachedFxSnapshot | null = null;

export async function getLiveUsdExchangeRates(): Promise<CachedFxSnapshot> {
  const now = Date.now();
  if (fxCache && fxCache.expiresAtMs > now) {
    return fxCache;
  }

  // 1. Try live real-time hourly FX feed
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch("https://open.er-api.com/v6/latest/USD", {
      signal: controller.signal,
      cache: "no-store",
    }).finally(() => clearTimeout(timer));

    if (res.ok) {
      const json = await res.json();
      if (json?.rates && typeof json.rates === "object") {
        const cleanRates: Record<string, number> = { USD: 1 };
        for (const c of PUBLIC_COUNTRY_OPTIONS) {
          const val = Number(json.rates[c.currencyCode]);
          if (Number.isFinite(val) && val > 0) {
            cleanRates[c.currencyCode] = Number(val.toFixed(6));
          }
        }
        fxCache = {
          rates: { ...EMERGENCY_USD_RATES, ...cleanRates },
          source: "live_api",
          fetchedAt: new Date().toISOString(),
          expiresAtMs: now + ONE_HOUR_MS,
        };
        return fxCache;
      }
    }
  } catch {
    // Fall through to DB rates
  }

  // 2. Fallback to latest rates stored in Supabase exchange_rates table
  try {
    const admin = createAdminSupabaseClient();
    const { data } = await admin
      .from("exchange_rates")
      .select("target_currency, rate, effective_at")
      .eq("base_currency", "USD")
      .order("effective_at", { ascending: false })
      .limit(100);

    if (data && data.length > 0) {
      const dbRates: Record<string, number> = { ...EMERGENCY_USD_RATES, USD: 1 };
      const seen = new Set<string>();
      for (const row of data) {
        if (!seen.has(row.target_currency)) {
          seen.add(row.target_currency);
          dbRates[row.target_currency] = Number(row.rate);
        }
      }
      fxCache = {
        rates: dbRates,
        source: "db_exchange_rates",
        fetchedAt: data[0].effective_at || new Date().toISOString(),
        expiresAtMs: now + 15 * 60 * 1000,
      };
      return fxCache;
    }
  } catch {
    // Fall through to emergency fallback
  }

  return {
    rates: EMERGENCY_USD_RATES,
    source: "fallback",
    fetchedAt: new Date().toISOString(),
    expiresAtMs: now + 5 * 60 * 1000,
  };
}

export function getPublicCountryOption(code?: string | null): PublicCountryOption {
  const upper = (code || "IN").trim().toUpperCase();
  return (
    PUBLIC_COUNTRY_OPTIONS.find((c) => c.countryCode === upper) ||
    PUBLIC_COUNTRY_OPTIONS[0]
  );
}

export function roundForCurrency(amount: number, decimals: number): number {
  if (decimals <= 0) return Math.round(amount);
  const factor = Math.pow(10, decimals);
  return Math.round((amount + Number.EPSILON) * factor) / factor;
}
