import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const runBackupSchema = z.object({
  action: z.literal("run_manual_backup"),
  notes: z.string().trim().max(240).optional().default(""),
});

const verifyBackupSchema = z.object({
  action: z.literal("verify_backup"),
  backupId: z.string().uuid(),
});

const updateRetentionSchema = z.object({
  action: z.literal("update_retention"),
  policyKey: z.string().trim().min(2),
  retentionDays: z.number().int().min(30).max(3650),
  autoArchive: z.boolean(),
});

const createDeletionReqSchema = z.object({
  action: z.literal("create_deletion_request"),
  restaurantId: z.string().uuid().optional().nullable(),
  requestType: z.enum(["account_closure", "customer_pii_erasure", "data_portability_export"]),
  requesterEmail: z.string().trim().email(),
  reason: z.string().trim().min(5).max(300),
});

const updateDeletionStatusSchema = z.object({
  action: z.literal("update_deletion_status"),
  requestId: z.string().uuid(),
  status: z.enum(["pending_review", "approved", "completed", "rejected"]),
  resolutionNotes: z.string().trim().max(240).optional().default(""),
});

const postSchema = z.discriminatedUnion("action", [
  runBackupSchema,
  verifyBackupSchema,
  updateRetentionSchema,
  createDeletionReqSchema,
  updateDeletionStatusSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [backupsRes, policiesRes, deletionsRes, restRes] = await Promise.all([
    admin
      .from("backup_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(30),
    admin
      .from("data_retention_policies")
      .select("*")
      .order("retention_days", { ascending: false }),
    admin
      .from("data_deletion_requests")
      .select("*, restaurants ( name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(40),
    admin
      .from("restaurants")
      .select("id, name, restaurant_code")
      .order("name", { ascending: true }),
  ]);

  return NextResponse.json({
    ok: true,
    backups: backupsRes.data || [],
    retentionPolicies: policiesRes.data || [],
    deletionRequests: deletionsRes.data || [],
    restaurants: restRes.data || [],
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
      { error: parsed.error.issues[0]?.message || "Invalid backup request." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const ip = getClientIpFromHeaders(request.headers);

  if (d.action === "run_manual_backup") {
    const [restC, branchC, menuC, orderC, billC, subC, auditC] =
      await Promise.all([
        admin.from("restaurants").select("id", { count: "exact", head: true }),
        admin.from("restaurant_branches").select("id", { count: "exact", head: true }),
        admin.from("menu_items").select("id", { count: "exact", head: true }),
        admin.from("orders").select("id", { count: "exact", head: true }),
        admin.from("bills").select("id", { count: "exact", head: true }),
        admin.from("subscriptions").select("id", { count: "exact", head: true }),
        admin.from("audit_logs").select("id", { count: "exact", head: true }),
      ]);

    const counts = {
      restaurants: restC.count || 0,
      branches: branchC.count || 0,
      menu_items: menuC.count || 0,
      orders: orderC.count || 0,
      bills: billC.count || 0,
      subscriptions: subC.count || 0,
      audit_logs: auditC.count || 0,
    };

    const ts = new Date().toISOString();
    const code = `BKP-${ts.slice(0, 10).replace(/-/g, "")}-${Math.floor(1000 + Math.random() * 8999)}`;
    const checksum = crypto
      .createHash("sha256")
      .update(JSON.stringify({ code, ts, counts }))
      .digest("hex");

    const { data: created, error } = await admin
      .from("backup_logs")
      .insert({
        backup_code: code,
        backup_type: "manual",
        scope: "full_platform",
        status: "completed",
        encrypted: true,
        sha256_checksum: checksum,
        record_counts: counts,
        notes:
          d.notes ||
          "Manual integrity snapshot manifest logged (PostgreSQL PITR managed by Supabase).",
        created_by: guard.auth.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "backup.manual_created",
      entityType: "backup_log",
      entityId: created.id,
      metadata: { backupCode: code, counts },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, backup: created }, { status: 201 });
  }

  if (d.action === "verify_backup") {
    const { error } = await admin
      .from("backup_logs")
      .update({
        status: "verified",
        verified_by: guard.auth.userId,
        verified_at: new Date().toISOString(),
      })
      .eq("id", d.backupId);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "update_retention") {
    const { error } = await admin
      .from("data_retention_policies")
      .update({
        retention_days: d.retentionDays,
        auto_archive: d.autoArchive,
        updated_by: guard.auth.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("policy_key", d.policyKey);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "create_deletion_request") {
    const { data, error } = await admin
      .from("data_deletion_requests")
      .insert({
        restaurant_id: d.restaurantId || null,
        request_type: d.requestType,
        requester_email: d.requesterEmail,
        reason: d.reason,
        status: "pending_review",
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: d.restaurantId || null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "compliance.deletion_request_logged",
      entityType: "data_deletion_request",
      entityId: data.id,
      metadata: { type: d.requestType, email: d.requesterEmail },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, request: data }, { status: 201 });
  }

  // update_deletion_status
  const { error } = await admin
    .from("data_deletion_requests")
    .update({
      status: d.status,
      resolution_notes: d.resolutionNotes || null,
      processed_by: guard.auth.userId,
      processed_at: new Date().toISOString(),
    })
    .eq("id", d.requestId);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
