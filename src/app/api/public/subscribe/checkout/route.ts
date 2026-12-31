import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rateLimiter";
import { decryptGatewaySecret } from "@/lib/security/secretVault";
import { getMinorUnitMultiplier } from "@/lib/billing/countryPresets";
import {
  getLiveUsdExchangeRates,
  getPublicCountryOption,
  roundForCurrency,
} from "@/lib/billing/liveExchangeRates";
import { sendAdminTelegramNotification } from "@/lib/notifications/telegram";

const checkoutSchema = z.object({
  planCode: z.string().trim().min(2).max(40),
  billingCycle: z.enum(["monthly", "yearly"]),
  countryCode: z.string().trim().min(2).max(5).default("IN"),
  couponCode: z.string().trim().toUpperCase().optional().nullable(),
  restaurantName: z.string().trim().min(2, "Restaurant name is required.").max(120),
  ownerFullName: z.string().trim().min(2, "Owner full name is required.").max(120),
  ownerEmail: z.string().trim().email("Enter a valid email address."),
  ownerPhone: z.string().trim().min(6, "Phone / WhatsApp number is required.").max(30),
  telegramUsername: z.string().trim().max(60).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
});

export async function POST(request: Request) {
  try {
    const rlIp =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    const rl = checkRateLimit({
      key: `pub_sub_checkout:${rlIp}`,
      limit: 15,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many checkout attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = checkoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please fill all required fields." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const countryOpt = getPublicCountryOption(d.countryCode);
    const admin = createAdminSupabaseClient();

    const [{ data: plan }, fxSnap, { data: platformGateways }] = await Promise.all([
      admin
        .from("subscription_plans")
        .select("*")
        .eq("plan_code", d.planCode)
        .eq("is_active", true)
        .eq("is_archived", false)
        .maybeSingle(),
      getLiveUsdExchangeRates(),
      admin
        .from("platform_payment_gateways")
        .select("*")
        .eq("is_enabled", true),
    ]);

    if (!plan) {
      return NextResponse.json({ error: "Selected plan not available." }, { status: 404 });
    }

    // Recompute exact live price server-side (never trust client price!)
    const cpMap = (plan.country_pricing || {}) as Record<
      string,
      { currency: string; monthly_minor: number; yearly_minor: number | null; is_custom?: boolean }
    >;
    const rateFromUsd = fxSnap.rates[countryOpt.currencyCode] || 1;

    let subtotalMajor = 0;
    if (countryOpt.countryCode === "IN") {
      const inEntry = cpMap["IN"];
      subtotalMajor =
        d.billingCycle === "yearly"
          ? ((inEntry?.yearly_minor ?? plan.yearly_price_minor ?? 0) / 100)
          : ((inEntry?.monthly_minor ?? plan.monthly_price_minor ?? 0) / 100);
    } else if (countryOpt.countryCode === "US") {
      const usEntry = cpMap["US"];
      subtotalMajor =
        d.billingCycle === "yearly"
          ? ((usEntry?.yearly_minor ?? 0) / 100)
          : ((usEntry?.monthly_minor ?? 0) / 100);
    } else {
      const usEntry = cpMap["US"];
      const usdBase =
        d.billingCycle === "yearly"
          ? ((usEntry?.yearly_minor ?? (usEntry?.monthly_minor || 0) * 10) / 100)
          : ((usEntry?.monthly_minor ?? 0) / 100);
      subtotalMajor = roundForCurrency(usdBase * rateFromUsd, countryOpt.decimals);
    }

    if (subtotalMajor <= 0 || plan.is_custom_pricing) {
      // Custom enterprise plan -> log lead + notify admin on Telegram
      await admin.from("restaurant_leads").insert({
        restaurant_name: d.restaurantName,
        contact_name: d.ownerFullName,
        email: d.ownerEmail,
        phone: d.ownerPhone,
        country_code: countryOpt.countryCode,
        city: d.city || null,
        source: "website_enterprise_inquiry",
        notes: `Enterprise Plan Inquiry • Telegram: ${d.telegramUsername || "-"}`,
      });
      await sendAdminTelegramNotification(
        `🏢 NEW ENTERPRISE INQUIRY\nRestaurant: ${d.restaurantName}\nOwner: ${d.ownerFullName}\nCountry: ${countryOpt.countryName}\nEmail: ${d.ownerEmail}\nPhone/WA: ${d.ownerPhone}\nTelegram: ${d.telegramUsername || "-"}`
      );
      return NextResponse.json({
        ok: true,
        mode: "inquiry_logged",
        message:
          "Enterprise inquiry received! Misti Agency team will contact you shortly on Email & Telegram with custom pricing.",
      });
    }

    // Apply coupon if provided & valid
    let discountMajor = 0;
    let appliedCoupon: string | null = null;
    if (d.couponCode) {
      const { data: coupon } = await admin
        .from("coupons")
        .select("*")
        .eq("code", d.couponCode)
        .eq("is_active", true)
        .maybeSingle();

      if (
        coupon &&
        (coupon.applies_to_cycle === "any" ||
          coupon.applies_to_cycle === d.billingCycle) &&
        (!coupon.max_redemptions ||
          coupon.redemption_count < coupon.max_redemptions) &&
        (!coupon.valid_until ||
          new Date(coupon.valid_until).getTime() > Date.now())
      ) {
        appliedCoupon = coupon.code;
        if (coupon.discount_type === "percent") {
          discountMajor = roundForCurrency(
            (subtotalMajor * Number(coupon.discount_value)) / 100,
            countryOpt.decimals
          );
        } else {
          discountMajor = Math.min(subtotalMajor, Number(coupon.discount_value));
        }
      }
    }

    const finalMajor = Math.max(
      0,
      roundForCurrency(subtotalMajor - discountMajor, countryOpt.decimals)
    );
    const mult = getMinorUnitMultiplier(countryOpt.currencyCode);
    const amountMinor = Math.round(finalMajor * mult);

    // Choose configured Misti Agency Domain A subscription gateway
    const gws = (platformGateways || []).filter(
      (g) => g.public_key && g.secret_key_enc
    );
    const rzpGw = gws.find((g) => g.provider === "razorpay");
    const stripeGw = gws.find((g) => g.provider === "stripe");

    const preferredGw =
      countryOpt.countryCode === "IN"
        ? rzpGw || stripeGw
        : stripeGw || rzpGw;

    // If Misti Agency Domain A Live/Test Gateway keys are NOT configured yet -> Log real Lead + Notify Admin on Telegram
    if (!preferredGw) {
      await admin.from("restaurant_leads").insert({
        restaurant_name: d.restaurantName,
        contact_name: d.ownerFullName,
        email: d.ownerEmail,
        phone: d.ownerPhone,
        country_code: countryOpt.countryCode,
        city: d.city || null,
        stage: "proposal_sent",
        source: "website_subscription_request",
        notes: `Plan: ${plan.name} (${d.billingCycle}) • Amount: ${countryOpt.currencyCode} ${finalMajor}${appliedCoupon ? ` (Coupon ${appliedCoupon})` : ""} • Telegram: ${d.telegramUsername || "-"}`,
      });

      await sendAdminTelegramNotification(
        `💰 NEW SUBSCRIPTION REQUEST (Website)\nPlan: ${plan.name} (${d.billingCycle.toUpperCase()})\nAmount: ${countryOpt.currencyCode} ${finalMajor}${appliedCoupon ? ` (Coupon ${appliedCoupon})` : ""}\nRestaurant: ${d.restaurantName} (${countryOpt.countryName})\nOwner: ${d.ownerFullName}\nEmail: ${d.ownerEmail}\nPhone/WA: ${d.ownerPhone}\nTelegram: ${d.telegramUsername || "-"}\n\nAction: Send Razorpay/PayPal payment link & activate from /admin/restaurants/new.`
      );

      return NextResponse.json({
        ok: true,
        mode: "manual_payment_link",
        currencyCode: countryOpt.currencyCode,
        symbol: countryOpt.symbol,
        finalAmount: finalMajor,
        appliedCoupon,
        message:
          "Your subscription request is confirmed! Misti Agency will send your payment link & private portal credentials via Email & Telegram right away.",
      });
    }

    const secretKey = decryptGatewaySecret(preferredGw.secret_key_enc);
    if (!secretKey) {
      return NextResponse.json(
        { error: "Subscription gateway secret needs re-saving by Misti Agency Admin." },
        { status: 500 }
      );
    }

    // Store pending checkout draft in restaurant_registration_drafts so verify step can auto-provision cleanly
    const { data: draft, error: draftErr } = await admin
      .from("restaurant_registration_drafts")
      .insert({
        source: "self_registration",
        draft_name: `${d.restaurantName} (${plan.plan_code} ${d.billingCycle})`,
        current_step: 8,
        status: "submitted",
        payload: {
          ...d,
          planId: plan.id,
          planCode: plan.plan_code,
          planName: plan.name,
          currencyCode: countryOpt.currencyCode,
          subtotalMajor,
          discountMajor,
          finalMajor,
          appliedCoupon,
          exchangeRateUsed: rateFromUsd,
        },
      })
      .select("id")
      .single();

    if (draftErr || !draft) {
      return NextResponse.json(
        { error: "Could not initialize checkout session." },
        { status: 500 }
      );
    }

    // 1. RAZORPAY CHECKOUT (INDIA & INTERNATIONAL CARDS)
    if (preferredGw.provider === "razorpay") {
      const authHeader = Buffer.from(
        `${preferredGw.public_key}:${secretKey}`
      ).toString("base64");

      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: amountMinor,
          currency: countryOpt.currencyCode,
          receipt: `mst_sub_${draft.id.slice(0, 12)}`,
          notes: {
            draft_id: draft.id,
            plan_code: plan.plan_code,
            billing_cycle: d.billingCycle,
            restaurant_name: d.restaurantName,
          },
        }),
      });

      const rzpData = await rzpRes.json();
      if (!rzpRes.ok || !rzpData?.id) {
        return NextResponse.json(
          {
            error:
              rzpData?.error?.description ||
              "Razorpay could not initialize subscription order. Check currency enablement on Razorpay.",
          },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        mode: "razorpay",
        draftId: draft.id,
        keyId: preferredGw.public_key,
        orderId: rzpData.id,
        amountMinor,
        currencyCode: countryOpt.currencyCode,
        finalAmount: finalMajor,
        appliedCoupon,
        planName: plan.name,
      });
    }

    // 2. STRIPE CHECKOUT (INTERNATIONAL CARDS / APPLE PAY / GOOGLE PAY)
    const origin = new URL(request.url).origin;
    const form = new URLSearchParams();
    form.append("mode", "payment");
    form.append(
      "success_url",
      `${origin}/?sub_draft_id=${draft.id}&stripe_sub_session_id={CHECKOUT_SESSION_ID}`
    );
    form.append("cancel_url", `${origin}/?sub_cancelled=1`);
    form.append("customer_email", d.ownerEmail);
    form.append("line_items[0][quantity]", "1");
    form.append(
      "line_items[0][price_data][currency]",
      countryOpt.currencyCode.toLowerCase()
    );
    form.append("line_items[0][price_data][unit_amount]", String(amountMinor));
    form.append(
      "line_items[0][price_data][product_data][name]",
      `Misti QR Cafe — ${plan.name} (${d.billingCycle.toUpperCase()})`
    );
    form.append("metadata[draft_id]", draft.id);

    const stripeRes = await fetch(
      "https://api.stripe.com/v1/checkout/sessions",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      }
    );
    const stripeData = await stripeRes.json();
    if (!stripeRes.ok || !stripeData?.url) {
      return NextResponse.json(
        {
          error:
            stripeData?.error?.message ||
            "Stripe could not create subscription checkout session.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: "stripe",
      draftId: draft.id,
      checkoutUrl: stripeData.url,
      finalAmount: finalMajor,
      appliedCoupon,
    });
  } catch (err) {
    console.error("Public subscription checkout error:", err);
    return NextResponse.json(
      { error: "Unexpected error starting subscription checkout." },
      { status: 500 }
    );
  }
}
