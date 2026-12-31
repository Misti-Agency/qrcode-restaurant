import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  productName: z.string().trim().min(2).max(100),
  supportEmail: z.string().trim().email("Enter a valid support email."),
  supportPhone: z.string().trim().max(30).optional().default(""),
  supportWhatsapp: z.string().trim().max(30).optional().default(""),
  registeredAddress: z.string().trim().max(240).optional().default(""),
  websiteUrl: z.string().trim().max(180).optional().default(""),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("system_settings")
    .select("setting_value, updated_at")
    .eq("setting_key", "platform_profile")
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    profile: data?.setting_value || {
      companyName: "Misti Agency",
      productName: "Misti Orders",
      supportEmail: "agencymisti@gmail.com",
      supportPhone: "",
      supportWhatsapp: "",
      registeredAddress: "Surat, Gujarat, India",
      websiteUrl: "",
    },
  });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid settings." },
      { status: 400 }
    );
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("system_settings").upsert(
    {
      setting_key: "platform_profile",
      setting_value: parsed.data,
      updated_by: guard.auth.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: null,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "platform_profile.updated",
    entityType: "system_settings",
    entityId: "platform_profile",
    metadata: { companyName: parsed.data.companyName, supportEmail: parsed.data.supportEmail },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
