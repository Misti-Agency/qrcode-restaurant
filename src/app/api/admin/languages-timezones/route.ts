import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const toggleLangSchema = z.object({
  action: z.literal("toggle_language"),
  langCode: z.string().trim().min(2).max(10),
  isEnabled: z.boolean(),
});

const addLangSchema = z.object({
  action: z.literal("upsert_language"),
  langCode: z.string().trim().min(2).max(10),
  langName: z.string().trim().min(2).max(50),
  nativeName: z.string().trim().min(1).max(60),
  isRtl: z.boolean().default(false),
});

const adminPrefsSchema = z.object({
  action: z.literal("update_admin_locale"),
  timezone: z.string().trim().min(3).max(60),
  language: z.string().trim().min(2).max(10),
  rtl: z.boolean().default(false),
});

const updateBranchTzSchema = z.object({
  action: z.literal("update_branch_global"),
  branchId: z.string().uuid(),
  timezone: z.string().trim().min(3).max(60),
  managerName: z.string().trim().max(100).optional().nullable(),
  openingHours: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["active", "inactive", "closed"]),
});

const postSchema = z.discriminatedUnion("action", [
  toggleLangSchema,
  addLangSchema,
  adminPrefsSchema,
  updateBranchTzSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [langsRes, prefsRes, branchesRes] = await Promise.all([
    admin
      .from("platform_languages")
      .select("*")
      .order("is_default", { ascending: false })
      .order("lang_name", { ascending: true }),
    admin
      .from("system_settings")
      .select("setting_value")
      .eq("setting_key", "admin_locale_preferences")
      .maybeSingle(),
    admin
      .from("restaurant_branches")
      .select("*, restaurants ( id, name, restaurant_code, country_code )")
      .order("created_at", { ascending: false }),
  ]);

  return NextResponse.json({
    ok: true,
    languages: langsRes.data || [],
    adminLocale: prefsRes.data?.setting_value || {
      timezone: "Asia/Kolkata",
      language: "en",
      rtl: false,
    },
    branches: branchesRes.data || [],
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
      { error: parsed.error.issues[0]?.message || "Invalid locale request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const ip = getClientIpFromHeaders(request.headers);

  if (d.action === "toggle_language") {
    const { error } = await admin
      .from("platform_languages")
      .update({ is_enabled: d.isEnabled })
      .eq("lang_code", d.langCode.toLowerCase());
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "upsert_language") {
    const { error } = await admin.from("platform_languages").upsert(
      {
        lang_code: d.langCode.toLowerCase(),
        lang_name: d.langName,
        native_name: d.nativeName,
        is_rtl: d.isRtl,
        is_enabled: true,
      },
      { onConflict: "lang_code" }
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "update_admin_locale") {
    const { error } = await admin.from("system_settings").upsert(
      {
        setting_key: "admin_locale_preferences",
        setting_value: {
          timezone: d.timezone,
          language: d.language,
          rtl: d.rtl,
        },
        updated_by: guard.auth.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  // update_branch_global
  const { data: br, error } = await admin
    .from("restaurant_branches")
    .update({
      timezone: d.timezone,
      manager_name: d.managerName || null,
      opening_hours: d.openingHours || null,
      status: d.status,
      closed_at: d.status === "closed" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", d.branchId)
    .select("id, restaurant_id, branch_code, timezone, status")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: br.restaurant_id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "branch.updated_global",
    entityType: "restaurant_branch",
    entityId: br.id,
    metadata: { timezone: br.timezone, status: br.status },
    ipAddress: ip,
  });

  return NextResponse.json({ ok: true });
}
