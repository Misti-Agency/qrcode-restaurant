import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const maintSchema = z.object({
  enabled: z.boolean(),
  message: z.string().trim().max(240),
});

export async function GET() {
  const start = Date.now();
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const dbStart = Date.now();

  const [
    maintRes,
    webhooksRes,
    errorsRes,
    backupsRes,
    gatewaysRes,
    exportsRes,
    restCountRes,
    orderCountRes,
    billCountRes,
    menuBucketsRes,
  ] = await Promise.all([
    admin
      .from("system_settings")
      .select("setting_value, updated_at")
      .eq("setting_key", "maintenance_mode")
      .maybeSingle(),
    admin
      .from("webhook_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("system_error_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("backup_logs")
      .select("backup_code, status, created_at")
      .order("created_at", { ascending: false })
      .limit(1),
    admin
      .from("platform_payment_gateways")
      .select("provider, display_name, is_enabled, mode, connection_status"),
    admin
      .from("data_export_jobs")
      .select("id, status, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
    admin.from("restaurants").select("id", { count: "exact", head: true }),
    admin.from("orders").select("id", { count: "exact", head: true }),
    admin.from("bills").select("id", { count: "exact", head: true }),
    admin.storage.listBuckets(),
  ]);

  const dbLatencyMs = Date.now() - dbStart;

  return NextResponse.json({
    ok: true,
    runtime: {
      nodeVersion: process.version,
      uptimeSeconds: Math.floor(process.uptime()),
      memoryRssMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      dbLatencyMs,
      apiLatencyMs: Date.now() - start,
      environment: process.env.NODE_ENV || "development",
      checkedAt: new Date().toISOString(),
    },
    maintenanceMode: maintRes.data?.setting_value || {
      enabled: false,
      message: "Scheduled maintenance in progress.",
    },
    storageBuckets: (menuBucketsRes.data || []).map((b) => ({
      id: b.id,
      name: b.name,
      public: b.public,
    })),
    databaseFootprint: {
      restaurants: restCountRes.count || 0,
      orders: orderCountRes.count || 0,
      bills: billCountRes.count || 0,
    },
    latestBackup: backupsRes.data?.[0] || null,
    integrations: gatewaysRes.data || [],
    recentExportJobs: exportsRes.data || [],
    webhookLogs: webhooksRes.data || [],
    errorLogs: errorsRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = maintSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid maintenance setting." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  await admin.from("system_settings").upsert(
    {
      setting_key: "maintenance_mode",
      setting_value: parsed.data,
      updated_by: guard.auth.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "setting_key" }
  );

  await writeAuditLog({
    restaurantId: null,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: parsed.data.enabled
      ? "system.maintenance_enabled"
      : "system.maintenance_disabled",
    entityType: "system_settings",
    entityId: "maintenance_mode",
    metadata: parsed.data,
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
