"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Database,
  Globe2,
  Lock,
  Mail,
  QrCode,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from "lucide-react";
import { SubscribeCheckoutModal } from "@/components/marketing/SubscribeCheckoutModal";

interface CountryOpt {
  countryCode: string;
  countryName: string;
  currencyCode: string;
  symbol: string;
  decimals: number;
  symbolPosition: "before" | "after";
}

interface PublishedPlan {
  planId: string;
  planCode: string;
  name: string;
  description: string;
  isMostPopular: boolean;
  isCustomPricing: boolean;
  pricingSource: string;
  currency: {
    code: string;
    symbol: string;
    decimals: number;
    symbolPosition: "before" | "after";
  };
  pricing: {
    monthly: number;
    yearly: number | null;
    yearlySavingsAmount: number;
    yearlySavingsPercent: number;
  };
  limits: {
    branches: number | string;
    tablesAndQr: number | string;
    staffAccounts: number | string;
  };
  features: string[];
}

interface PricingPayload {
  countryCode: string;
  countryName: string;
  currency: CountryOpt;
  countries: CountryOpt[];
  exchangeRate: {
    base: string;
    target: string;
    rate: number;
    source: string;
    updatedAt: string;
  };
  contact: {
    companyName?: string;
    productName?: string;
    supportEmail?: string;
    supportPhone?: string;
    supportWhatsapp?: string;
    registeredAddress?: string;
  };
  trial: {
    enabled: boolean;
    trialDays: number;
    trialPlanCode: string;
    creditCardRequired: boolean;
  };
  launchOffer: {
    code: string;
    campaignName: string;
    description: string;
    discountValue: number;
    spotsRemaining: number | null;
  } | null;
  plans: PublishedPlan[];
}

const FEATURES = [
  {
    icon: QrCode,
    title: "Custom Branded Table QR Studio",
    desc: "Generate dynamic QR codes with your cafe logo, 4 premium themes, and printable A4 standee PDFs. Edit prices anytime without reprinting.",
  },
  {
    icon: Globe2,
    title: "52+ World Languages Customer Menu",
    desc: "International tourists and local guests browse your digital menu in their own language with instant AI translation & Arabic RTL support.",
  },
  {
    icon: ShieldCheck,
    title: "3 Anti-Fake Order Security Modes",
    desc: "Stop prank orders completely with Table Staff OTP, Smart GPS + Cafe WiFi verification, or 1-Tap Counter Approval.",
  },
  {
    icon: BellRing,
    title: "Live Cashier, Kitchen KDS & Waiter Boards",
    desc: "Real-time audio chimes and separate synced dashboards for Counter, Dark-Mode Kitchen Display, and Floor Waiters.",
  },
  {
    icon: Receipt,
    title: "Multi-Order Table Billing & 80mm Receipts",
    desc: "Automatically merges multiple table orders into 1 GST/VAT/Sales Tax invoice with 1-click 80mm Thermal Print and PDF bills.",
  },
  {
    icon: CreditCard,
    title: "Direct-to-Your-Bank Payments (0% Cut)",
    desc: "Connect your own Razorpay (India) or Stripe (Global) account. Food payments settle 100% directly to your bank—zero commission from Misti Agency.",
  },
];

export function PublicMarketingWebsite({
  initialData,
}: {
  initialData: PricingPayload | null;
}) {
  const [data, setData] = useState<PricingPayload | null>(initialData);
  const [country, setCountry] = useState(initialData?.countryCode || "IN");
  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("yearly");
  const [loadingRates, setLoadingRates] = useState(false);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PublishedPlan | null>(null);
  const [stripeBanner, setStripeBanner] = useState<string | null>(null);

  const fetchPricing = useCallback(async (cc: string) => {
    setLoadingRates(true);
    try {
      const res = await fetch(`/api/public/pricing?country=${encodeURIComponent(cc)}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoadingRates(false);
    }
  }, []);

  // Load initially if SSR had no data & verify Stripe redirect if returning from payment
  useEffect(() => {
    if (!data) fetchPricing("IN");

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const draftId = params.get("sub_draft_id");
      const stripeSessId = params.get("stripe_sub_session_id");
      if (draftId && stripeSessId) {
        setStripeBanner("Verifying your Stripe payment and activating your private workspace...");
        fetch("/api/public/subscribe/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            draftId,
            provider: "stripe",
            stripeSessionId: stripeSessId,
          }),
        })
          .then((r) => r.json())
          .then((res) => {
            if (res.ok) {
              setStripeBanner(
                `Payment Verified! Your Restaurant ID is ${res.restaurantCode} and Login ID is ${res.ownerUsername}. Check your Email/Telegram or visit /login.`
              );
            } else {
              setStripeBanner(res.error || "Could not verify payment automatically. Please contact agencymisti@gmail.com.");
            }
            window.history.replaceState({}, "", "/");
          })
          .catch(() => {});
      }
    }
  }, [data, fetchPricing]);

  function handleCountrySelect(nextCode: string) {
    setCountry(nextCode);
    fetchPricing(nextCode);
  }

  const supportEmail = data?.contact?.supportEmail || "agencymisti@gmail.com";
  const trialDays = data?.trial?.trialDays || 14;

  // Pre-filled Free Trial Email (Subject + Body ready — visitor only clicks Send!)
  const trialSubject = `Free Trial Request (${trialDays} Days) — Misti QR Cafe QR Restaurant Software`;
  const trialBody = [
    "Hello Misti Agency Team,",
    "",
    `I would like to start the ${trialDays}-Day Free Trial of Misti QR Cafe QR Restaurant Software for my restaurant.`,
    "",
    "Here are my details:",
    "- Restaurant / Cafe Name: ",
    "- City & Country: ",
    "- Total Tables: ",
    "- WhatsApp / Telegram Number or Username: ",
    "",
    "Please share my private demo/trial portal link and login credentials on Email & Telegram.",
    "",
    "Thank you!",
  ].join("\n");

  const mailtoTrialHref = `mailto:${supportEmail}?subject=${encodeURIComponent(
    trialSubject
  )}&body=${encodeURIComponent(trialBody)}`;

  const gmailTrialHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    supportEmail
  )}&su=${encodeURIComponent(trialSubject)}&body=${encodeURIComponent(trialBody)}`;

  function formatPlanPrice(plan: PublishedPlan, amt: number) {
    const num = amt.toLocaleString("en-US", {
      minimumFractionDigits: plan.currency.decimals,
      maximumFractionDigits: plan.currency.decimals,
    });
    return plan.currency.symbolPosition === "after"
      ? `${num} ${plan.currency.symbol}`
      : `${plan.currency.symbol}${num}`;
  }

  const quickCountries = ["IN", "US", "GB", "AE", "DE", "RU", "CA", "AU"];

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* STRIPE ACTIVATION BANNER */}
      {stripeBanner && (
        <div className="bg-emerald-600 px-4 py-3 text-center text-xs font-extrabold text-white">
          {stripeBanner}
        </div>
      )}

      {/* TOP LAUNCH OFFER STRIP */}
      {data?.launchOffer && (
        <div className="bg-[#0b1220] px-4 py-2 text-center text-xs font-bold text-slate-100">
          <span className="mr-2 rounded-full bg-cyan-400 px-2 py-0.5 text-[10px] font-black uppercase text-slate-950">
            LAUNCH OFFER
          </span>
          {data.launchOffer.campaignName} &bull; Use code{" "}
          <strong className="font-mono text-cyan-300">{data.launchOffer.code}</strong>{" "}
          {data.launchOffer.spotsRemaining !== null && (
            <span className="text-slate-300">
              ({data.launchOffer.spotsRemaining} spots remaining)
            </span>
          )}
        </div>
      )}

      {/* NAVBAR */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <img src="/logo.png" alt="Misti QR Cafe Logo" className="h-10 w-10 rounded-xl bg-white object-contain p-0.5 shadow-sm ring-1 ring-slate-200" />
            <div>
              <p className="text-sm font-black tracking-tight text-slate-900">
                MISTI QR CAFE
              </p>
              <p className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                by Misti Agency
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-7 text-xs font-bold text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-950">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-slate-950">
              How It Works
            </a>
            <a href="#pricing" className="hover:text-slate-950">
              Live Pricing
            </a>
            <a href="#contact" className="hover:text-slate-950">
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <a
              href={mailtoTrialHref}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700"
            >
              <Mail className="h-3.5 w-3.5" />
              {trialDays}-Day Free Trial
            </a>
            <Link
              href="/login"
              title="Private Login for Approved Restaurant Clients"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <Lock className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Client Login</span>
            </Link>
          </div>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#0b1220] via-[#0f172a] to-[#13213c] px-4 py-20 text-white sm:px-6 lg:py-24">
        <div className="mx-auto max-w-5xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-4 py-1 text-xs font-extrabold text-cyan-300">
            <Sparkles className="h-3.5 w-3.5" />
            Global Restaurant QR Ordering, Live Kitchen KDS &amp; Billing SaaS
          </span>

          <h1 className="mt-6 text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
            Run Your Restaurant Faster With{" "}
            <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
              Zero Food-Order Commission
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Give every table a branded multilingual QR menu, block prank orders
            with OTP &amp; GPS security, sync Cashier, Kitchen &amp; Waiters in
            real time, and accept direct online payments straight into your own
            bank account—worldwide.
          </p>

          {/* FREE TRIAL DIRECT EMAIL CTAs */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <a
              href={mailtoTrialHref}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 px-7 py-4 text-sm font-black text-white shadow-lg transition hover:opacity-95"
            >
              <Mail className="h-4 w-4" />
              Start {trialDays}-Day Free Trial (Direct Email)
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-600 bg-slate-800/60 px-6 py-4 text-sm font-extrabold text-white hover:bg-slate-800"
            >
              See Live Currency Pricing
            </a>
          </div>

          {/* EMAIL HELPER BAR (FOR DESKTOP CHROME USERS WITHOUT MAIL APP) */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-400">
            <span>No credit card required &bull; Private portal delivered via Telegram &amp; Email</span>
            <span>&bull;</span>
            <a
              href={gmailTrialHref}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-cyan-300 underline hover:text-cyan-200"
            >
              Open in Gmail Web
            </a>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(supportEmail);
                setCopiedEmail(true);
                setTimeout(() => setCopiedEmail(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-200 hover:bg-slate-700"
            >
              {copiedEmail ? (
                <Check className="h-3 w-3 text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              {copiedEmail ? "Email Copied!" : supportEmail}
            </button>
          </div>

          {/* KEY TRUST METRICS */}
          <div className="mt-14 grid grid-cols-2 gap-4 border-t border-slate-800 pt-10 sm:grid-cols-4">
            {[
              { k: "52+ Languages", v: "Instant Menu Translation" },
              { k: "0% Commission", v: "Food Sales Go to Your Bank" },
              { k: "14+ Currencies", v: "Live Hourly Exchange Rates" },
              { k: "100% Private", v: "Dedicated Client Access Only" },
            ].map((stat) => (
              <div key={stat.k} className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4">
                <p className="text-lg font-black text-cyan-300">{stat.k}</p>
                <p className="mt-0.5 text-xs text-slate-400">{stat.v}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SOFTWARE FACILITIES / FEATURES */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="rounded-full bg-blue-50 px-3.5 py-1 text-xs font-extrabold uppercase text-blue-700">
            All-In-One Restaurant OS
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Everything Inside Misti QR Cafe Software
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Built for cafes, fine dining, fast food, and multi-branch chains
            across India and worldwide.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs transition hover:border-blue-300 hover:shadow-md"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-extrabold text-slate-900">
                  {f.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {f.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* HOW PRIVATE ONBOARDING & PAYMENT SEPARATION WORK */}
      <section id="how-it-works" className="border-y border-slate-200 bg-slate-50 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="text-center">
            <h2 className="text-2xl font-black text-slate-900 sm:text-3xl">
              How Onboarding &amp; Direct Payments Work
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Our main software stays 100% private and secure—only approved &amp;
              subscribed restaurants receive portal access.
            </p>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {[
              {
                step: "01",
                title: "Request Free Trial or Subscribe",
                desc: "Tap Free Trial to send a pre-filled inquiry to agencymisti@gmail.com, OR subscribe online in your local currency for instant activation.",
              },
              {
                step: "02",
                title: "Receive Private Access on Telegram & Email",
                desc: "Once confirmed, we deliver your private restaurant portal link, unique Login ID, and secure password setup link via Telegram and Email.",
              },
              {
                step: "03",
                title: "Connect Your Own Bank Gateway",
                desc: "Paste your own Razorpay (India) or Stripe (Global) keys inside your dashboard. 100% of customer food payments go straight into your bank.",
              },
            ].map((s) => (
              <div
                key={s.step}
                className="rounded-3xl border border-slate-200 bg-white p-6"
              >
                <span className="inline-block rounded-xl bg-slate-900 px-3 py-1 font-mono text-xs font-black text-cyan-300">
                  STEP {s.step}
                </span>
                <h3 className="mt-3 text-base font-extrabold text-slate-900">
                  {s.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">
                  {s.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* LIVE MULTI-CURRENCY SUBSCRIPTION PRICING SECTION */}
      <section id="pricing" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3.5 py-1 text-xs font-extrabold text-emerald-900">
            <Zap className="h-3.5 w-3.5" />
            Live Hourly Currency Exchange Rates
          </span>
          <h2 className="mt-3 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">
            Simple Global Subscription Pricing
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            Select your country below—all international plan prices recalculate
            automatically using real-time hourly exchange rates.
          </p>
        </div>

        {/* LIVE CURRENCY & COUNTRY SWITCHER BAR (ABOVE SUBSCRIPTIONS) */}
        <div className="mx-auto mt-8 max-w-5xl rounded-3xl border-2 border-blue-100 bg-slate-50/90 p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                <Globe2 className="h-4 w-4 text-blue-600" />
                Select Country / Currency:
              </span>
              <select
                value={country}
                onChange={(e) => handleCountrySelect(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-extrabold text-slate-900 outline-none focus:border-blue-600"
              >
                {(data?.countries || []).map((c) => (
                  <option key={c.countryCode} value={c.countryCode}>
                    {c.countryName} — {c.currencyCode} ({c.symbol.trim()})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => fetchPricing(country)}
                title="Refresh Live Rate"
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingRates ? "animate-spin text-blue-600" : ""}`}
                />
                Live Rate
              </button>
            </div>

            {/* MONTHLY / YEARLY TOGGLE */}
            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setBillingCycle("monthly")}
                className={`rounded-xl px-4 py-2 transition ${
                  billingCycle === "monthly"
                    ? "bg-slate-900 text-white"
                    : "text-slate-600"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle("yearly")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 transition ${
                  billingCycle === "yearly"
                    ? "bg-blue-600 text-white"
                    : "text-slate-600"
                }`}
              >
                Yearly
                <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[10px] font-black text-slate-950">
                  SAVE 17%
                </span>
              </button>
            </div>
          </div>

          {/* QUICK COUNTRY PILLS + LIVE FX RATE TICKER */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3.5">
            <div className="flex flex-wrap gap-1.5">
              {(data?.countries || [])
                .filter((c) => quickCountries.includes(c.countryCode))
                .map((c) => (
                  <button
                    key={c.countryCode}
                    type="button"
                    onClick={() => handleCountrySelect(c.countryCode)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                      country === c.countryCode
                        ? "bg-slate-900 text-white"
                        : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {c.countryName} ({c.currencyCode})
                  </button>
                ))}
            </div>

            {data?.exchangeRate && (
              <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-900">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {country === "IN"
                  ? `India Local INR Pricing • Live FX: 1 USD = ₹${Number(data.exchangeRate.rate).toFixed(2)}`
                  : `Live Rate: 1 USD = ${Number(data.exchangeRate.rate).toFixed(2)} ${data.exchangeRate.target}`}
              </div>
            )}
          </div>
        </div>

        {/* 4 OFFICIAL PRICING CARDS */}
        <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {(data?.plans || []).map((plan) => {
            const activePrice =
              billingCycle === "yearly" && plan.pricing.yearly !== null
                ? plan.pricing.yearly
                : plan.pricing.monthly;

            return (
              <div
                key={plan.planCode}
                className={`flex flex-col justify-between rounded-3xl border-2 bg-white p-6 transition ${
                  plan.isMostPopular
                    ? "border-blue-600 shadow-xl ring-4 ring-blue-50"
                    : "border-slate-200 shadow-2xs hover:border-slate-300"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-black text-slate-900">
                      {plan.name}
                    </h3>
                    {plan.isMostPopular && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-2.5 py-0.5 text-[10px] font-extrabold text-white">
                        <Star className="h-3 w-3" />
                        POPULAR
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {plan.description}
                  </p>

                  <div className="mt-5 rounded-2xl bg-slate-50 p-4">
                    {plan.isCustomPricing && country !== "IN" ? (
                      <>
                        <p className="text-3xl font-black text-slate-900">
                          Custom
                        </p>
                        <p className="mt-1 text-xs font-semibold text-blue-700">
                          Tailored multi-branch international pricing
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="font-mono text-3xl font-black text-slate-900">
                          {formatPlanPrice(plan, activePrice)}
                          <span className="text-xs font-bold text-slate-500">
                            {plan.isCustomPricing
                              ? "+ /mo"
                              : billingCycle === "yearly"
                                ? " /yr"
                                : " /mo"}
                          </span>
                        </p>
                        {billingCycle === "yearly" &&
                          plan.pricing.yearlySavingsAmount > 0 && (
                            <p className="mt-1 text-xs font-extrabold text-emerald-700">
                              Save {formatPlanPrice(plan, plan.pricing.yearlySavingsAmount)} / year (
                              {plan.pricing.yearlySavingsPercent}% off)
                            </p>
                          )}
                        {plan.isCustomPricing && country === "IN" && (
                          <p className="mt-1 text-xs font-bold text-blue-700">
                            Starting price &bull; Custom multi-branch quotes
                          </p>
                        )}
                      </>
                    )}
                    <p className="mt-1 text-[10px] font-bold uppercase text-slate-400">
                      Currency: {plan.currency.code} &bull; {data?.countryName}
                    </p>
                  </div>

                  <ul className="mt-5 space-y-2 text-xs text-slate-700">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 space-y-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => setSelectedPlan(plan)}
                    className={`inline-flex w-full items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-extrabold transition ${
                      plan.isMostPopular
                        ? "bg-blue-600 text-white hover:bg-blue-700"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    {plan.isCustomPricing
                      ? "Request Enterprise Quote"
                      : "Subscribe Now"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>

                  <a
                    href={mailtoTrialHref}
                    className="inline-flex w-full items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Mail className="h-3.5 w-3.5 text-blue-600" />
                    Try {trialDays} Days Free First
                  </a>
                </div>
              </div>
            );
          })}
        </div>

        {/* STRICT FINANCIAL SEPARATION GUARANTEE */}
        <div className="mt-12 rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
          <p className="inline-flex items-center gap-2 text-sm font-black text-emerald-950">
            <Database className="h-4 w-4 text-emerald-700" />
            Strict Payment Separation Guarantee
          </p>
          <p className="mx-auto mt-1.5 max-w-3xl text-xs leading-relaxed text-emerald-900">
            You only pay Misti Agency your flat software subscription fee.
            Customer food-order payments go <strong>100% directly</strong>{" "}
            through your own connected Razorpay, Stripe, UPI, or Cash counter
            into your own bank account. Misti Agency never holds restaurant food
            money and charges <strong>0% food-order commission</strong>.
          </p>
        </div>
      </section>

      {/* CONTACT & FREE TRIAL DIRECT EMAIL SECTION */}
      <section id="contact" className="bg-[#0b1220] px-4 py-16 text-white sm:px-6">
        <div className="mx-auto max-w-4xl rounded-3xl border border-slate-800 bg-slate-900/70 p-8 text-center sm:p-10">
          <h2 className="text-2xl font-black sm:text-3xl">
            Want a Free {trialDays}-Day Trial or Live Demo?
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            Click below to open a pre-filled email directly to{" "}
            <strong className="text-cyan-300">{supportEmail}</strong>. Just fill
            your restaurant name and hit Send—we will deliver your private
            portal link &amp; credentials on Telegram and Email.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href={mailtoTrialHref}
              className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-6 py-3.5 text-sm font-extrabold text-white hover:bg-blue-500"
            >
              <Mail className="h-4 w-4" />
              Email {supportEmail} (Pre-Filled)
            </a>
            <a
              href={gmailTrialHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl border border-slate-700 bg-slate-800 px-6 py-3.5 text-sm font-bold text-white hover:bg-slate-700"
            >
              Open in Gmail Web
            </a>
          </div>
        </div>
      </section>

      {/* FOOTER WITH LEGAL LINKS FOR GATEWAY KYC APPROVAL */}
      <footer className="border-t border-slate-800 bg-[#070c16] px-4 py-10 text-xs text-slate-400 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="Misti QR Cafe" className="h-10 w-10 rounded-xl bg-white object-contain p-1" />
            <div>
            <p className="font-black text-white">
              MISTI QR CAFE &bull; Powered by Misti Agency
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              {data?.contact?.registeredAddress || "Surat, Gujarat, India"} &bull;{" "}
              {supportEmail}
            </p>
          </div>
          </div>

          <div className="flex flex-wrap gap-5 font-semibold">
            <Link href="/legal/privacy" className="hover:text-white">
              Privacy Policy
            </Link>
            <Link href="/legal/terms" className="hover:text-white">
              Terms of Service
            </Link>
            <Link href="/legal/refund-policy" className="hover:text-white">
              Refund Policy
            </Link>
            <Link href="/legal/contact" className="hover:text-white">
              Contact
            </Link>
            <Link href="/login" className="text-cyan-400 hover:text-cyan-300">
              Private Client Login
            </Link>
          </div>
        </div>
      </footer>

      {/* DIRECT SUBSCRIPTION CHECKOUT MODAL */}
      <SubscribeCheckoutModal
        open={Boolean(selectedPlan)}
        onClose={() => setSelectedPlan(null)}
        plan={selectedPlan}
        billingCycle={billingCycle}
        countryCode={country}
        countryName={data?.countryName || "India"}
        defaultCoupon={data?.launchOffer?.code || "LAUNCH20"}
        supportEmail={supportEmail}
      />
    </div>
  );
}
