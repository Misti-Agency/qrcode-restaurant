import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const updatePolicySchema = z.object({
  action: z.literal("update_policy"),
  rateLimitPerMinute: z.number().int().min(10).max(5000),
  require2faForAdmins: z.boolean(),
  requireExtraAuthForSensitiveExports: z.boolean(),
  sessionTimeoutHours: z.number().int().min(1).max(168),
  maxFailedLogins: z.number().int().min(3).max(20),
});

const resolveEventSchema = z.object({
  action: z.literal("resolve_event"),
  eventId: z.string().uuid(),
});

const postSchema = z.discriminatedUnion("action", [
  updatePolicySchema,
  resolveEventSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [policyRes, loginsRes, eventsRes, authAuditRes] = await Promise.all([
    admin
      .from("system_settings")
      .select("setting_value, updated_at")
      .eq("setting_key", "security_policy")
      .maybeSingle(),
    admin
      .from("login_history")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    admin
      .from("security_events")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(40),
    admin
      .from("audit_logs")
      .select("id, actor_role, action, ip_address, created_at, metadata")
      .ilike("action", "auth.%")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return NextResponse.json({
    ok: true,
    policy: policyRes.data?.setting_value || {
      rateLimitPerMinute: 120,
      require2faForAdmins: true,
      requireExtraAuthForSensitiveExports: true,
      sessionTimeoutHours: 12,
      maxFailedLogins: 5,
    },
    encryptionStatus: {
      gatewaySecretVault: "AES-256-GCM",
      customSecretConfigured: Boolean(process.env.GATEWAY_ENCRYPTION_SECRET),
      auditLogTamperProtection: "PostgreSQL Append-Only Trigger Active",
      tenantIsolation: "Server-Side Role Guards + RLS Enabled",
    },
    loginHistory: loginsRes.data || [],
    authAuditEvents: authAuditRes.data || [],
    securityEvents: eventsRes.data || [],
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
      { error: parsed.error.issues[0]?.message || "Invalid security action." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const ip = getClientIpFromHeaders(request.headers);

  if (d.action === "update_policy") {
    const val = {
      rateLimitPerMinute: d.rateLimitPerMinute,
      require2faForAdmins: d.require2faForAdmins,
      requireExtraAuthForSensitiveExports: d.requireExtraAuthForSensitiveExports,
      sessionTimeoutHours: d.sessionTimeoutHours,
      maxFailedLogins: d.maxFailedLogins,
    };

    await admin.from("system_settings").upsert(
      {
        setting_key: "security_policy",
        setting_value: val,
        updated_by: guard.auth.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "security.policy_updated",
      entityType: "system_settings",
      entityId: "security_policy",
      metadata: val,
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true });
  }

  await admin
    .from("security_events")
    .update({
      resolved: true,
      resolved_by: guard.auth.userId,
      resolved_at: new Date().toISOString(),
    })
    .eq("id", d.eventId);

  return NextResponse.json({ ok: true });
}
