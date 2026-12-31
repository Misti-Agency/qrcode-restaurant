import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders } from "@/lib/audit";
import { decryptGatewaySecret } from "@/lib/security/secretVault";
import { getCountryPreset } from "@/lib/billing/countryPresets";
import { registerRestaurantEnterprise } from "@/lib/admin/restaurantRegistrationService";
import { sendAdminTelegramNotification } from "@/lib/notifications/telegram";

const verifySchema = z.object({
  draftId: z.string().uuid(),
  provider: z.enum(["razorpay", "stripe"]),
  razorpayOrderId: z.string().trim().optional(),
  razorpayPaymentId: z.string().trim().optional(),
  razorpaySignature: z.string().trim().optional(),
  stripeSessionId: z.string().trim().optional(),
});

function slugifyBase(text: string): string {
  const clean = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 26);
  return clean.length >= 2 ? clean : "cafe";
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payment verification request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();

    const [{ data: draft }, { data: gw }] = await Promise.all([
      admin
        .from("restaurant_registration_drafts")
        .select("*")
        .eq("id", d.draftId)
        .maybeSingle(),
      admin
        .from("platform_payment_gateways")
        .select("*")
        .eq("provider", d.provider)
        .maybeSingle(),
    ]);

    if (!draft || !draft.payload) {
      return NextResponse.json(
        { error: "Checkout session not found." },
        { status: 404 }
      );
    }

    if (draft.status === "converted") {
      return NextResponse.json({
        ok: true,
        alreadyActivated: true,
        message: "Your restaurant account is already active!",
      });
    }

    const secretKey = decryptGatewaySecret(gw?.secret_key_enc);
    if (!secretKey) {
      return NextResponse.json(
        { error: "Gateway secret unavailable for verification." },
        { status: 500 }
      );
    }

    let verifiedRef = "";

    // 1. Cryptographic / Server-Side Verification
    if (d.provider === "razorpay") {
      if (!d.razorpayOrderId || !d.razorpayPaymentId || !d.razorpaySignature) {
        return NextResponse.json(
          { error: "Missing Razorpay signature details." },
          { status: 400 }
        );
      }
      const expected = crypto
        .createHmac("sha256", secretKey)
        .update(`${d.razorpayOrderId}|${d.razorpayPaymentId}`)
        .digest("hex");
      const a = Buffer.from(d.razorpaySignature, "utf8");
      const b = Buffer.from(expected, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json(
          { error: "Payment signature verification failed." },
          { status: 403 }
        );
      }
      verifiedRef = d.razorpayPaymentId;
    } else {
      if (!d.stripeSessionId) {
        return NextResponse.json(
          { error: "Missing Stripe checkout session ID." },
          { status: 400 }
        );
      }
      const vRes = await fetch(
        `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(
          d.stripeSessionId
        )}`,
        {
          headers: { Authorization: `Bearer ${secretKey}` },
          cache: "no-store",
        }
      );
      const sJson = await vRes.json();
      if (!vRes.ok || sJson?.payment_status !== "paid") {
        return NextResponse.json(
          { error: "Stripe payment not completed." },
          { status: 402 }
        );
      }
      verifiedRef = sJson.payment_intent || sJson.id || d.stripeSessionId;
    }

    // 2. Auto-Provision & Activate Restaurant Account Immediately!
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const p = draft.payload as Record<string, any>;
    const preset = getCountryPreset(p.countryCode || "IN");
    const suffix = Math.floor(100 + Math.random() * 899);
    const uniqueSlug = `${slugifyBase(p.restaurantName || "cafe")}-${suffix}`;
    const uniqueUsername = `${slugifyBase(p.restaurantName || "owner")
      .replace(/-/g, "")
      .slice(0, 14)}.${suffix}`;

    const originUrl = new URL(request.url).origin;
    const reg = await registerRestaurantEnterprise({
      input: {
        name: String(p.restaurantName || "New Restaurant"),
        legalBusinessName: String(p.restaurantName || "New Restaurant"),
        slug: uniqueSlug,
        businessType: "restaurant",
        categoryDescription: "",
        websiteUrl: "",
        registrationNumber: "",
        establishmentYear: null,
        instagramUrl: "",
        ownerFullName: String(p.ownerFullName || "Owner"),
        ownerDesignation: "Owner",
        ownerUsername: uniqueUsername,
        ownerEmail: String(p.ownerEmail || ""),
        countryCallingCode: preset.countryCode === "IN" ? "+91" : "+1",
        ownerMobile: String(p.ownerPhone || ""),
        ownerWhatsapp: String(p.ownerPhone || ""),
        alternativeContact: String(p.telegramUsername || ""),
        preferredContactMethod: "whatsapp",
        preferredLanguage: "en",
        countryCode: preset.countryCode,
        stateProvince: "",
        city: String(p.city || ""),
        address: "",
        postalCode: "",
        latitude: null,
        longitude: null,
        currencyCode: String(p.currencyCode || preset.currencyCode),
        currencySymbol: preset.currencySymbol,
        timezone: preset.timezone,
        dateFormat: "DD/MM/YYYY",
        timeFormat: "12h",
        primaryBranchName: "Main Branch",
        branchManagerName: String(p.ownerFullName || "Owner"),
        branchPhone: String(p.ownerPhone || ""),
        openingHours: "10:00 AM - 11:00 PM",
        planCode: p.billingCycle === "yearly" ? "yearly" : "monthly",
        planName: String(p.planName || "Growth Plan"),
        billingCurrency: String(p.currencyCode || "INR"),
        planPrice: Number(p.finalMajor) || 0,
        trialDays: 0,
        gstEnabled: true,
        taxLabel: preset.taxLabel,
        taxIdLabel: preset.taxIdLabel,
        taxPercent: preset.defaultTaxPercent,
        serviceChargePercent: 0,
        taxRegistrationNumber: "",
        paymentGateway: "none",
        gatewayMode: "test",
        gatewayKeyId: "",
        gatewayKeySecret: "",
        upiId: "",
        initialStatus: "active",
        draftId: draft.id,
      },
      source: "super_admin",
      actorId: null,
      ipAddress: getClientIpFromHeaders(request.headers),
      originUrl,
    });

    if (!reg.ok) {
      return NextResponse.json({ error: reg.error }, { status: reg.status });
    }

    // 3. Link exact official Plan + Record Paid Misti Agency SaaS Invoice + Coupon Usage
    const now = new Date();
    const nowIso = now.toISOString();
    const finalMinor = Math.round((Number(p.finalMajor) || 0) * 100);
    const subtotalMinor = Math.round((Number(p.subtotalMajor) || 0) * 100);
    const discountMinor = Math.round((Number(p.discountMajor) || 0) * 100);

    const { data: subRow } = await admin
      .from("subscriptions")
      .select("id")
      .eq("restaurant_id", reg.restaurant.id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (subRow) {
      await admin
        .from("subscriptions")
        .update({
          plan_id: p.planId || null,
          plan_code: p.planCode || "growth",
          plan_name: p.planName || "Growth Plan",
          billing_cycle: p.billingCycle || "monthly",
          billing_currency: String(p.currencyCode || "INR").toUpperCase(),
          price_minor: finalMinor,
          coupon_code: p.appliedCoupon || null,
          discount_minor: discountMinor,
          status: "active",
        })
        .eq("id", subRow.id);
    }

    const invNum = `MST-SUB-${now.getUTCFullYear()}${String(
      now.getUTCMonth() + 1
    ).padStart(2, "0")}-${String(Math.floor(10000 + Math.random() * 89999))}`;

    await admin.from("subscription_payments").insert({
      subscription_id: subRow?.id || null,
      restaurant_id: reg.restaurant.id,
      invoice_number: invNum,
      currency_code: String(p.currencyCode || "INR").toUpperCase(),
      subtotal_minor: subtotalMinor,
      discount_minor: discountMinor,
      tax_label: String(p.currencyCode) === "INR" ? "GST" : "Tax",
      tax_percent: 0,
      tax_minor: 0,
      amount_minor: finalMinor,
      status: "paid",
      gateway_provider: d.provider,
      gateway_reference: verifiedRef,
      paid_at: nowIso,
      notes: `Online Website Subscription: ${p.planName} (${p.billingCycle})`,
    });

    if (p.appliedCoupon) {
      const { data: cRow } = await admin
        .from("coupons")
        .select("id, redemption_count")
        .eq("code", p.appliedCoupon)
        .maybeSingle();
      if (cRow) {
        await Promise.all([
          admin
            .from("coupons")
            .update({ redemption_count: (cRow.redemption_count || 0) + 1 })
            .eq("id", cRow.id),
          admin.from("coupon_usage_history").insert({
            coupon_id: cRow.id,
            coupon_code: p.appliedCoupon,
            restaurant_id: reg.restaurant.id,
            subscription_id: subRow?.id || null,
            currency_code: String(p.currencyCode || "INR").toUpperCase(),
            original_minor: subtotalMinor,
            discount_minor: discountMinor,
            final_minor: finalMinor,
          }),
        ]);
      }
    }

    // 4. Instant Telegram Notification to Misti Agency Admin with Client Credentials
    await sendAdminTelegramNotification(
      `✅ NEW PAID CLIENT AUTO-ACTIVATED!\nRestaurant: ${reg.restaurant.name} (${reg.restaurant.restaurant_code})\nPlan: ${p.planName} (${p.billingCycle})\nPaid: ${p.currencyCode} ${p.finalMajor} via ${d.provider.toUpperCase()}\nInvoice: ${invNum}\nRef: ${verifiedRef}\nOwner: ${p.ownerFullName} (${p.ownerEmail})\nPhone: ${p.ownerPhone}\nTelegram: ${p.telegramUsername || "-"}\nLogin ID: ${reg.ownerUsername}\nPrivate Portal: ${originUrl}/login\nPassword Setup Link: ${reg.passwordSetupLink || "Generate from /admin"}`
    );

    return NextResponse.json({
      ok: true,
      restaurantCode: reg.restaurant.restaurant_code,
      restaurantName: reg.restaurant.name,
      ownerUsername: reg.ownerUsername,
      invoiceNumber: invNum,
      portalLoginUrl: `${originUrl}/login`,
      passwordSetupLink: reg.passwordSetupLink,
    });
  } catch (err) {
    console.error("Verify website subscription error:", err);
    return NextResponse.json(
      { error: "Could not verify payment and activate account." },
      { status: 500 }
    );
  }
}
