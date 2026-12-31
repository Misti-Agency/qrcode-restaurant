import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { hasAdminPermission } from "@/lib/admin/rbac";
import {
  EXPORT_REPORT_TYPES,
  generateRestaurantExport,
  type ExportFormat,
  type ExportReportType,
} from "@/lib/admin/exportEngine";

export const dynamic = "force-dynamic";

const validReportIds = EXPORT_REPORT_TYPES.map((r) => r.id) as [
  ExportReportType,
  ...ExportReportType[],
];

const createExportJobSchema = z.object({
  restaurantId: z.string().uuid("Select a valid restaurant."),
  reportType: z.enum(validReportIds),
  format: z.enum(["pdf", "xlsx", "csv", "json"]),
  exportReason: z
    .string()
    .trim()
    .min(4, "Please provide an export reason (min 4 characters) for the audit log.")
    .max(240),
  dateFrom: z.string().trim().optional().nullable(),
  dateTo: z.string().trim().optional().nullable(),
  status: z.string().trim().optional().nullable(),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("data_export_jobs")
    .select(
      "id, restaurant_id, requester_name, requester_role, report_type, export_format, export_reason, filters, status, row_count, download_count, last_downloaded_at, expires_at, created_at, restaurants ( name, restaurant_code )"
    )
    .order("created_at", { ascending: false })
    .limit(60);

  return NextResponse.json({ ok: true, jobs: data || [] });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createExportJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid export request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const sensitiveTypes = new Set(["financial_report", "payment_history", "refund_history", "tax_invoice_records", "audit_logs", "complete_business_history"]);
    const reqFlag = sensitiveTypes.has(d.reportType) ? "can_export_sensitive" : "can_export";
    const allowedExport = await hasAdminPermission(guard.auth.userId, reqFlag);
    if (!allowedExport) {
      return NextResponse.json({ error: "Your admin role lacks authorization for this export type." }, { status: 403 });
    }
    const filters = {
      dateFrom: d.dateFrom || null,
      dateTo: d.dateTo || null,
      status: d.status || null,
    };

    // Dry-run validate & compute exact row count
    const artifact = await generateRestaurantExport({
      restaurantId: d.restaurantId,
      reportType: d.reportType,
      format: d.format as ExportFormat,
      reason: d.exportReason,
      filters,
    });

    if (!artifact) {
      return NextResponse.json(
        { error: "Restaurant not found." },
        { status: 404 }
      );
    }

    const admin = createAdminSupabaseClient();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    const { data: job, error } = await admin
      .from("data_export_jobs")
      .insert({
        restaurant_id: d.restaurantId,
        requested_by: guard.auth.userId,
        requester_name: guard.auth.fullName,
        requester_role: "super_admin",
        report_type: d.reportType,
        export_format: d.format,
        export_reason: d.exportReason,
        filters,
        status: "ready",
        row_count: artifact.rowCount,
        expires_at: expiresAt,
      })
      .select("*")
      .single();

    if (error || !job) {
      return NextResponse.json(
        { error: error?.message || "Could not create export job." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      restaurantId: d.restaurantId,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "export.created",
      entityType: "data_export_job",
      entityId: job.id,
      metadata: {
        reportType: d.reportType,
        format: d.format,
        rowCount: artifact.rowCount,
        reason: d.exportReason,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      {
        ok: true,
        job,
        downloadUrl: `/api/admin/exports/${job.id}/download`,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create admin export error:", err);
    return NextResponse.json(
      { error: "Failed to prepare export." },
      { status: 500 }
    );
  }
}
