import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const updateEnterpriseDetailsSchema = z.object({
  // Business
  name: z.string().trim().min(2).max(120),
  legalBusinessName: z.string().trim().max(150).optional().nullable(),
  businessType: z.string().trim().max(40).optional().nullable(),
  categoryDescription: z.string().trim().max(300).optional().nullable(),
  websiteUrl: z.string().trim().max(200).optional().nullable(),
  registrationNumber: z.string().trim().max(80).optional().nullable(),
  establishmentYear: z.number().int().min(1900).max(2100).nullable().optional(),
  status: z.enum([
    "active",
    "inactive",
    "suspended",
    "closed",
    "trial",
    "pending_approval",
  ]),
  closureReason: z.string().trim().max(240).optional().nullable(),
  // Location
  countryCode: z.string().trim().min(2).max(5).optional(),
  stateProvince: z.string().trim().max(80).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  postalCode: z.string().trim().max(25).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  // Owner
  ownerFullName: z.string().trim().min(2).max(120).optional(),
  ownerDesignation: z.string().trim().max(80).optional().nullable(),
  ownerEmail: z.string().trim().max(120).optional().nullable(),
  ownerMobile: z.string().trim().max(30).optional().nullable(),
  ownerWhatsapp: z.string().trim().max(30).optional().nullable(),
  countryCallingCode: z.string().trim().max(10).optional().nullable(),
  preferredContactMethod: z.string().trim().max(20).optional().nullable(),
  preferredLanguage: z.string().trim().max(15).optional().nullable(),
  emailVerified: z.boolean().optional(),
  phoneVerified: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = updateEnterpriseDetailsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid restaurant details." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const nowIso = new Date().toISOString();

    const restPatch: Record<string, unknown> = {
      name: d.name,
      legal_business_name: d.legalBusinessName || d.name,
      business_type: d.businessType || "restaurant",
      category_description: d.categoryDescription || null,
      website_url: d.websiteUrl || null,
      registration_number: d.registrationNumber || null,
      establishment_year: d.establishmentYear ?? null,
      status: d.status,
      closure_reason: d.status === "closed" ? d.closureReason || null : null,
      closed_at: d.status === "closed" ? nowIso : null,
      country_code: (d.countryCode || "IN").toUpperCase(),
      state_province: d.stateProvince || null,
      city: d.city || null,
      postal_code: d.postalCode || null,
      address: d.address || null,
      phone: d.phone || null,
    };

    if (d.status === "active") {
      restPatch.activated_at = nowIso;
    }

    const { error: restErr } = await admin
      .from("restaurants")
      .update(restPatch)
      .eq("id", id);

    if (restErr) {
      return NextResponse.json({ error: restErr.message }, { status: 500 });
    }

    if (d.ownerFullName) {
      await admin.from("restaurant_owners").upsert(
        {
          restaurant_id: id,
          full_name: d.ownerFullName,
          designation: d.ownerDesignation || "Owner",
          email: d.ownerEmail || null,
          mobile_number: d.ownerMobile || null,
          whatsapp_number: d.ownerWhatsapp || null,
          country_calling_code: d.countryCallingCode || "+91",
          preferred_contact_method: d.preferredContactMethod || "whatsapp",
          preferred_language: d.preferredLanguage || "en",
          email_verified: Boolean(d.emailVerified),
          phone_verified: Boolean(d.phoneVerified),
          updated_at: nowIso,
        },
        { onConflict: "restaurant_id" }
      );
    }

    await writeAuditLog({
      restaurantId: id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "restaurant.profile_updated_enterprise",
      entityType: "restaurant",
      entityId: id,
      metadata: { status: d.status, name: d.name, countryCode: d.countryCode },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update enterprise details error:", err);
    return NextResponse.json(
      { error: "Failed to update restaurant details." },
      { status: 500 }
    );
  }
}
