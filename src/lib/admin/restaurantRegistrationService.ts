import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";
import {
  USERNAME_REGEX,
  buildSyntheticAuthEmail,
  normalizeUsername,
} from "@/lib/auth/username";
import { getCountryPreset } from "@/lib/billing/countryPresets";
import { encryptGatewaySecret } from "@/lib/security/secretVault";

export const fullRestaurantWizardSchema = z.object({
  // Step 1: Business Information
  name: z.string().trim().min(2, "Restaurant name is required.").max(120),
  legalBusinessName: z.string().trim().max(150).optional().default(""),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain only lowercase letters, numbers, and hyphens."
    ),
  businessType: z
    .enum([
      "restaurant",
      "cafe",
      "fast_food",
      "bakery",
      "cloud_kitchen",
      "fine_dining",
      "bar_lounge",
      "food_court",
    ])
    .default("restaurant"),
  categoryDescription: z.string().trim().max(300).optional().default(""),
  websiteUrl: z.string().trim().max(200).optional().default(""),
  registrationNumber: z.string().trim().max(80).optional().default(""),
  establishmentYear: z.number().int().min(1900).max(2100).nullable().optional(),
  instagramUrl: z.string().trim().max(200).optional().default(""),

  // Step 2: Owner & Contact Details
  ownerFullName: z.string().trim().min(2, "Owner full name is required.").max(120),
  ownerDesignation: z.string().trim().max(80).optional().default("Owner"),
  ownerUsername: z
    .string()
    .transform((v) => normalizeUsername(v))
    .refine(
      (v) => USERNAME_REGEX.test(v),
      "Owner Login ID must be 3-30 chars (letters, numbers, dot, underscore, hyphen)."
    ),
  ownerEmail: z
    .string()
    .trim()
    .email("Please enter a valid owner email or leave blank.")
    .optional()
    .or(z.literal("")),
  countryCallingCode: z.string().trim().max(10).optional().default("+91"),
  ownerMobile: z.string().trim().max(30).optional().default(""),
  ownerWhatsapp: z.string().trim().max(30).optional().default(""),
  alternativeContact: z.string().trim().max(40).optional().default(""),
  preferredContactMethod: z
    .enum(["whatsapp", "email", "phone"])
    .default("whatsapp"),
  preferredLanguage: z.string().trim().max(15).optional().default("en"),

  // Step 3: Country, Location, Currency & Timezone
  countryCode: z.string().trim().min(2).max(5).default("IN"),
  stateProvince: z.string().trim().max(80).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  postalCode: z.string().trim().max(25).optional().default(""),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  currencyCode: z.string().trim().min(3).max(5).optional(),
  currencySymbol: z.string().trim().min(1).max(8).optional(),
  timezone: z.string().trim().min(3).max(60).optional(),
  dateFormat: z.string().trim().max(20).optional().default("DD/MM/YYYY"),
  timeFormat: z.enum(["12h", "24h"]).optional().default("12h"),

  // Step 4: Branch Configuration
  primaryBranchName: z.string().trim().min(2).max(100).default("Main Branch"),
  branchManagerName: z.string().trim().max(100).optional().default(""),
  branchPhone: z.string().trim().max(30).optional().default(""),
  openingHours: z.string().trim().max(120).optional().default("10:00 AM - 11:00 PM"),

  // Step 5: Subscription & Pricing (Misti Agency Revenue)
  planCode: z
    .enum(["free_trial", "monthly", "yearly", "custom"])
    .default("free_trial"),
  planName: z.string().trim().max(80).optional().default("Free Trial (14 Days)"),
  billingCurrency: z.string().trim().min(3).max(5).default("INR"),
  planPrice: z.number().min(0).max(1000000).default(0),
  trialDays: z.number().int().min(0).max(365).default(14),

  // Step 6: Tax & Legal Details
  gstEnabled: z.boolean().default(true),
  taxLabel: z.string().trim().max(25).optional(),
  taxIdLabel: z.string().trim().max(25).optional(),
  taxPercent: z.number().min(0).max(40).default(5),
  serviceChargePercent: z.number().min(0).max(30).default(0),
  taxRegistrationNumber: z.string().trim().max(40).optional().default(""),

  // Step 7: Payment Configuration (Direct to Restaurant Bank — BYOK)
  paymentGateway: z
    .enum(["none", "razorpay", "stripe", "paypal", "adyen"])
    .default("none"),
  gatewayMode: z.enum(["test", "live"]).default("test"),
  gatewayKeyId: z.string().trim().max(140).optional().default(""),
  gatewayKeySecret: z.string().trim().max(200).optional().default(""),
  upiId: z.string().trim().max(80).optional().default(""),

  // Activation Options
  initialStatus: z
    .enum(["active", "trial", "pending_approval"])
    .optional(),
  draftId: z.string().uuid().optional().nullable(),
});

export type FullRestaurantWizardInput = z.infer<typeof fullRestaurantWizardSchema>;

export async function registerRestaurantEnterprise(params: {
  input: FullRestaurantWizardInput;
  source: "super_admin" | "self_registration";
  actorId: string | null;
  ipAddress: string | null;
  originUrl: string;
}) {
  const { input, source, actorId, ipAddress, originUrl } = params;
  const admin = createAdminSupabaseClient();
  const preset = getCountryPreset(input.countryCode);

  // 1. Validate uniqueness of slug & permanent reserved_usernames
  const [{ data: existingSlug }, { data: existingReserved }] = await Promise.all([
    admin.from("restaurants").select("id").eq("slug", input.slug).maybeSingle(),
    admin
      .from("reserved_usernames")
      .select("username")
      .eq("username", input.ownerUsername)
      .maybeSingle(),
  ]);

  if (existingSlug) {
    return {
      ok: false as const,
      status: 409,
      error: `URL slug "${input.slug}" is already used by another restaurant.`,
    };
  }
  if (existingReserved) {
    return {
      ok: false as const,
      status: 409,
      error: `Owner Login ID "${input.ownerUsername}" is already used or reserved permanently.`,
    };
  }

  // 2. Generate cryptographically secure random initial password (never stored in DB!)
  const ephemeralRandomPassword = `Mst!${crypto.randomBytes(14).toString("base64url")}9A`;
  const hasRealEmail = Boolean(input.ownerEmail && input.ownerEmail.trim().length > 0);
  const authEmail = hasRealEmail
    ? input.ownerEmail!.trim().toLowerCase()
    : buildSyntheticAuthEmail(input.ownerUsername);

  const { data: createdUser, error: authErr } = await admin.auth.admin.createUser({
    email: authEmail,
    password: ephemeralRandomPassword,
    email_confirm: true,
    user_metadata: {
      full_name: input.ownerFullName,
      username: input.ownerUsername,
      must_change_password: true,
    },
  });

  if (authErr || !createdUser.user) {
    return {
      ok: false as const,
      status: 400,
      error:
        authErr?.message ||
        "Could not create owner login account (email or username may already exist).",
    };
  }

  const ownerId = createdUser.user.id;
  const resolvedStatus =
    source === "self_registration"
      ? "pending_approval"
      : input.initialStatus ||
        (input.planCode === "free_trial" ? "trial" : "active");

  const nowIso = new Date().toISOString();

  // 3. Insert Restaurant with full enterprise metadata
  const { data: restaurant, error: restErr } = await admin
    .from("restaurants")
    .insert({
      name: input.name,
      legal_business_name: input.legalBusinessName || input.name,
      slug: input.slug,
      business_type: input.businessType,
      category_description: input.categoryDescription || null,
      website_url: input.websiteUrl || null,
      social_links: input.instagramUrl ? { instagram: input.instagramUrl } : {},
      registration_number: input.registrationNumber || null,
      establishment_year: input.establishmentYear ?? null,
      phone: input.ownerMobile || input.branchPhone || null,
      address: input.address || null,
      country_code: preset.countryCode,
      state_province: input.stateProvince || null,
      city: input.city || null,
      postal_code: input.postalCode || null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      date_format: input.dateFormat || "DD/MM/YYYY",
      time_format: input.timeFormat || "12h",
      status: resolvedStatus,
      activated_at:
        resolvedStatus === "active" || resolvedStatus === "trial" ? nowIso : null,
    })
    .select("id, restaurant_code, name, slug, status, created_at")
    .single();

  if (restErr || !restaurant) {
    await admin.auth.admin.deleteUser(ownerId);
    return {
      ok: false as const,
      status: 500,
      error: restErr?.message || "Failed to create restaurant record.",
    };
  }

  // 4. Upsert Profile & Link Owner Membership
  const { data: existingProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("id", ownerId)
    .maybeSingle();

  const { error: profErr } = existingProfile
    ? await admin
        .from("profiles")
        .update({
          full_name: input.ownerFullName,
          email: authEmail,
          username: input.ownerUsername,
          is_super_admin: false,
        })
        .eq("id", ownerId)
    : await admin.from("profiles").insert({
        id: ownerId,
        full_name: input.ownerFullName,
        email: authEmail,
        username: input.ownerUsername,
        is_super_admin: false,
      });

  if (profErr) {
    await admin.from("restaurants").delete().eq("id", restaurant.id);
    await admin.auth.admin.deleteUser(ownerId);
    return {
      ok: false as const,
      status: 409,
      error: `Owner Login ID "${input.ownerUsername}" could not be reserved.`,
    };
  }

  await Promise.all([
    admin
      .from("reserved_usernames")
      .update({ restaurant_id: restaurant.id, first_user_id: ownerId })
      .eq("username", input.ownerUsername),
    admin.from("restaurant_members").insert({
      restaurant_id: restaurant.id,
      user_id: ownerId,
      role_code: "owner",
      is_active: true,
    }),
    admin.from("restaurant_owners").insert({
      restaurant_id: restaurant.id,
      profile_id: ownerId,
      full_name: input.ownerFullName,
      designation: input.ownerDesignation || "Owner",
      email: hasRealEmail ? authEmail : null,
      mobile_number: input.ownerMobile || null,
      whatsapp_number: input.ownerWhatsapp || input.ownerMobile || null,
      country_calling_code: input.countryCallingCode || "+91",
      alternative_contact: input.alternativeContact || null,
      preferred_contact_method: input.preferredContactMethod,
      preferred_language: input.preferredLanguage || "en",
      must_change_password: true,
    }),
  ]);

  // 5. Create Primary Branch (generates MST-BR-XXXXXX automatically)
  const { data: branch } = await admin
    .from("restaurant_branches")
    .insert({
      restaurant_id: restaurant.id,
      branch_name: input.primaryBranchName || "Main Branch",
      address: input.address || null,
      city: input.city || null,
      state_province: input.stateProvince || null,
      country_code: preset.countryCode,
      postal_code: input.postalCode || null,
      contact_phone: input.branchPhone || input.ownerMobile || null,
      manager_name: input.branchManagerName || input.ownerFullName,
      timezone: input.timezone || preset.timezone,
      opening_hours: input.openingHours || "10:00 AM - 11:00 PM",
      is_primary: true,
      status: "active",
    })
    .select("id, branch_code, branch_name")
    .single();

  // 6. Configure Restaurant Settings (Locale, Currency, Tax & Direct BYOK Gateway)
  const gatewayEnc =
    input.paymentGateway !== "none" && input.gatewayKeySecret
      ? encryptGatewaySecret(input.gatewayKeySecret)
      : null;

  await admin
    .from("restaurant_settings")
    .upsert(
      {
        restaurant_id: restaurant.id,
        country_code: preset.countryCode,
        currency_code: (input.currencyCode || preset.currencyCode).toUpperCase(),
        currency_symbol: input.currencySymbol || preset.currencySymbol,
        timezone: input.timezone || preset.timezone,
        tax_label: input.taxLabel || preset.taxLabel,
        tax_id_label: input.taxIdLabel || preset.taxIdLabel,
        gst_enabled: input.gstEnabled,
        tax_percent: input.taxPercent,
        service_charge_percent: input.serviceChargePercent,
        gstin: input.taxRegistrationNumber
          ? input.taxRegistrationNumber.toUpperCase()
          : null,
        payment_gateway: input.paymentGateway,
        gateway_mode: input.gatewayMode,
        gateway_key_id:
          input.paymentGateway !== "none" && input.gatewayKeyId
            ? input.gatewayKeyId
            : null,
        gateway_key_secret_enc: gatewayEnc,
        upi_id: input.upiId || null,
      },
      { onConflict: "restaurant_id" }
    );

  // 7. Assign Misti Agency Subscription (Strictly Separate from Restaurant Food Sales)
  const periodDays =
    input.planCode === "yearly"
      ? 365
      : input.planCode === "monthly"
        ? 30
        : Math.max(1, input.trialDays || 14);
  const periodEndIso = new Date(
    Date.now() + periodDays * 24 * 60 * 60 * 1000
  ).toISOString();

  await admin.from("subscriptions").insert({
    restaurant_id: restaurant.id,
    plan_code: input.planCode,
    plan_name:
      input.planName ||
      (input.planCode === "yearly"
        ? "Annual SaaS Plan"
        : input.planCode === "monthly"
          ? "Monthly SaaS Plan"
          : `Free Trial (${periodDays} Days)`),
    billing_cycle:
      input.planCode === "free_trial" ? "trial" : input.planCode,
    billing_currency: input.billingCurrency.toUpperCase(),
    price_minor: Math.round((input.planPrice || 0) * 100),
    status: input.planCode === "free_trial" ? "trialing" : "active",
    starts_at: nowIso,
    current_period_end: periodEndIso,
  });

  // 8. Generate One-Time Secure Password Setup Link (No plaintext password stored)
  let passwordSetupLink: string | null = null;
  try {
    const { data: linkData } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: authEmail,
      options: { redirectTo: `${originUrl}/login` },
    });
    passwordSetupLink = linkData?.properties?.action_link ?? null;
  } catch {
    passwordSetupLink = null;
  }

  // Mark registration draft converted if applicable
  if (input.draftId) {
    await admin
      .from("restaurant_registration_drafts")
      .update({ status: "converted", updated_at: nowIso })
      .eq("id", input.draftId);
  }

  await writeAuditLog({
    restaurantId: restaurant.id,
    actorId,
    actorRole: source === "super_admin" ? "super_admin" : "self_registration",
    action: "restaurant.registered_enterprise",
    entityType: "restaurant",
    entityId: restaurant.id,
    metadata: {
      restaurantCode: restaurant.restaurant_code,
      branchCode: branch?.branch_code || null,
      ownerUsername: input.ownerUsername,
      countryCode: preset.countryCode,
      planCode: input.planCode,
      status: resolvedStatus,
      source,
    },
    ipAddress,
  });

  return {
    ok: true as const,
    restaurant,
    branch,
    ownerUsername: input.ownerUsername,
    passwordSetupLink,
    hasRealEmail,
  };
}
