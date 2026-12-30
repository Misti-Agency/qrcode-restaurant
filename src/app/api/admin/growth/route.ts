import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const createLeadSchema = z.object({
  action: z.literal("create_lead"),
  restaurantName: z.string().trim().min(2).max(120),
  contactName: z.string().trim().min(2).max(100),
  email: z.string().trim().optional().default(""),
  phone: z.string().trim().optional().default(""),
  countryCode: z.string().trim().min(2).max(5).default("IN"),
  city: z.string().trim().optional().default(""),
  estimatedBranches: z.number().int().min(1).max(500).default(1),
  source: z.string().trim().optional().default("inbound"),
  notes: z.string().trim().max(300).optional().default(""),
});

const updateLeadStageSchema = z.object({
  action: z.literal("update_lead_stage"),
  leadId: z.string().uuid(),
  stage: z.enum(["new", "contacted", "demo_scheduled", "proposal_sent", "won", "lost"]),
});

const createReferralSchema = z.object({
  action: z.literal("create_referral"),
  referralCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, "Code must be 3-24 uppercase alphanumeric chars."),
  partnerName: z.string().trim().min(2).max(100),
  partnerEmail: z.string().trim().optional().default(""),
  partnerType: z.enum(["affiliate", "restaurant_referral", "agency_partner"]).default("affiliate"),
  countryCode: z.string().trim().default("GLOBAL"),
  rewardPercent: z.number().min(0).max(50).default(10),
});

const createAnnouncementSchema = z.object({
  action: z.literal("create_announcement"),
  title: z.string().trim().min(3).max(140),
  message: z.string().trim().min(5).max(500),
  announcementType: z.enum(["update", "offer", "maintenance", "compliance"]).default("update"),
  targetCountries: z.array(z.string().trim()).min(1).default(["ALL"]),
});

const toggleAnnouncementSchema = z.object({
  action: z.literal("toggle_announcement"),
  id: z.string().uuid(),
  isActive: z.boolean(),
});

const postSchema = z.discriminatedUnion("action", [
  createLeadSchema,
  updateLeadStageSchema,
  createReferralSchema,
  createAnnouncementSchema,
  toggleAnnouncementSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [leadsRes, refRes, annRes] = await Promise.all([
    admin
      .from("restaurant_leads")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(80),
    admin
      .from("referrals")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(60),
    admin
      .from("platform_announcements")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
  ]);

  return NextResponse.json({
    ok: true,
    leads: leadsRes.data || [],
    referrals: refRes.data || [],
    announcements: annRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid growth input." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const ip = getClientIpFromHeaders(request.headers);

  if (d.action === "create_lead") {
    const { data, error } = await admin
      .from("restaurant_leads")
      .insert({
        restaurant_name: d.restaurantName,
        contact_name: d.contactName,
        email: d.email || null,
        phone: d.phone || null,
        country_code: d.countryCode.toUpperCase(),
        city: d.city || null,
        estimated_branches: d.estimatedBranches,
        source: d.source,
        notes: d.notes || null,
        assigned_to: guard.auth.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "growth.lead_created",
      entityType: "restaurant_lead",
      entityId: data.id,
      metadata: { restaurantName: d.restaurantName, country: d.countryCode },
      ipAddress: ip,
    });
    return NextResponse.json({ ok: true, lead: data }, { status: 201 });
  }

  if (d.action === "update_lead_stage") {
    const { error } = await admin
      .from("restaurant_leads")
      .update({ stage: d.stage, updated_at: new Date().toISOString() })
      .eq("id", d.leadId);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "create_referral") {
    const { data, error } = await admin
      .from("referrals")
      .insert({
        referral_code: d.referralCode,
        partner_name: d.partnerName,
        partner_email: d.partnerEmail || null,
        partner_type: d.partnerType,
        country_code: d.countryCode.toUpperCase(),
        reward_percent: d.rewardPercent,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, referral: data }, { status: 201 });
  }

  if (d.action === "create_announcement") {
    const { data, error } = await admin
      .from("platform_announcements")
      .insert({
        title: d.title,
        message: d.message,
        announcement_type: d.announcementType,
        target_countries: d.targetCountries,
        created_by: guard.auth.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, announcement: data }, { status: 201 });
  }

  // toggle_announcement
  await admin
    .from("platform_announcements")
    .update({ is_active: d.isActive })
    .eq("id", d.id);
  return NextResponse.json({ ok: true });
}
