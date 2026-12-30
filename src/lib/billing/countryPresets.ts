export interface CountryLocalePreset {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  currencySymbol: string;
  minorUnitMultiplier: number;
  timezone: string;
  taxLabel: string;
  taxIdLabel: string;
  defaultTaxPercent: number;
  recommendedGateway: "razorpay" | "stripe";
}

export const COUNTRY_LOCALE_PRESETS: CountryLocalePreset[] = [
  {
    countryCode: "IN",
    countryName: "India",
    currencyCode: "INR",
    currencySymbol: "₹",
    minorUnitMultiplier: 100,
    timezone: "Asia/Kolkata",
    taxLabel: "GST",
    taxIdLabel: "GSTIN",
    defaultTaxPercent: 5,
    recommendedGateway: "razorpay",
  },
  {
    countryCode: "US",
    countryName: "United States",
    currencyCode: "USD",
    currencySymbol: "$",
    minorUnitMultiplier: 100,
    timezone: "America/New_York",
    taxLabel: "Sales Tax",
    taxIdLabel: "Tax ID / EIN",
    defaultTaxPercent: 8.25,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "AE",
    countryName: "United Arab Emirates",
    currencyCode: "AED",
    currencySymbol: "AED ",
    minorUnitMultiplier: 100,
    timezone: "Asia/Dubai",
    taxLabel: "VAT",
    taxIdLabel: "TRN",
    defaultTaxPercent: 5,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "GB",
    countryName: "United Kingdom",
    currencyCode: "GBP",
    currencySymbol: "£",
    minorUnitMultiplier: 100,
    timezone: "Europe/London",
    taxLabel: "VAT",
    taxIdLabel: "VAT Reg No.",
    defaultTaxPercent: 20,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "EU",
    countryName: "Europe (Eurozone)",
    currencyCode: "EUR",
    currencySymbol: "€",
    minorUnitMultiplier: 100,
    timezone: "Europe/Berlin",
    taxLabel: "VAT",
    taxIdLabel: "VAT ID",
    defaultTaxPercent: 10,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "CA",
    countryName: "Canada",
    currencyCode: "CAD",
    currencySymbol: "C$",
    minorUnitMultiplier: 100,
    timezone: "America/Toronto",
    taxLabel: "GST/HST",
    taxIdLabel: "BN / GST No.",
    defaultTaxPercent: 5,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "AU",
    countryName: "Australia",
    currencyCode: "AUD",
    currencySymbol: "A$",
    minorUnitMultiplier: 100,
    timezone: "Australia/Sydney",
    taxLabel: "GST",
    taxIdLabel: "ABN",
    defaultTaxPercent: 10,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "SG",
    countryName: "Singapore",
    currencyCode: "SGD",
    currencySymbol: "S$",
    minorUnitMultiplier: 100,
    timezone: "Asia/Singapore",
    taxLabel: "GST",
    taxIdLabel: "GST Reg No.",
    defaultTaxPercent: 9,
    recommendedGateway: "stripe",
  },
  {
    countryCode: "SA",
    countryName: "Saudi Arabia",
    currencyCode: "SAR",
    currencySymbol: "SAR ",
    minorUnitMultiplier: 100,
    timezone: "Asia/Riyadh",
    taxLabel: "VAT",
    taxIdLabel: "VAT No.",
    defaultTaxPercent: 15,
    recommendedGateway: "stripe",
  },
];

export function getCountryPreset(code?: string | null): CountryLocalePreset {
  const upper = (code || "IN").toUpperCase();
  return (
    COUNTRY_LOCALE_PRESETS.find((c) => c.countryCode === upper) ||
    COUNTRY_LOCALE_PRESETS[0]
  );
}

export function getMinorUnitMultiplier(currencyCode?: string | null): number {
  const zeroDecimal = new Set(["JPY", "KRW", "VND"]);
  return zeroDecimal.has((currencyCode || "INR").toUpperCase()) ? 1 : 100;
}
