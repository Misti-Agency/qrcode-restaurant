import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { checkFeatureAccess } from "@/lib/billing/planLimits";
import {
  generateRestaurantExport,
  type ExportFormat,
  type ExportReportType,
} from "@/lib/admin/exportEngine";

export const dynamic = "force-dynamic";

const OWNER_ALLOWED_REPORTS = [
  "orders_report",
  "sales_report",
  "financial_report",
  "payment_history",
  "tax_invoice_records",
  "menu_history",
  "staff_history",
] as const;

const ownerExportSchema = z.object({
  reportType: z.enum(OWNER_ALLOWED_REPORTS),
  format: z.enum(["pdf", "xlsx", "csv", "json"]),
  dateFrom: z.string().trim().optional().nullable(),
  dateTo: z.string().trim().optional().nullable(),
});

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("data_export_jobs")
    .select(
      "id, report_type, export_format, row_count, download_count, expires_at, created_at"
    )
    .eq("restaurant_id", guard.auth.membership.restaurantId)
    .eq("requester_role", "owner")
    .order("created_at", { ascending: false })
    .limit(30);

  return NextResponse.json({ ok: true, jobs: data || [] });
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = ownerExportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid export request." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const exportGate = await checkFeatureAccess(restaurantId, "data_export", "Data Export");
    if (!exportGate.allowed) {
      return NextResponse.json({ error: exportGate.error }, { status: 403 });
    }
    const filters = {
      dateFrom: d.dateFrom || null,
      dateTo: d.dateTo || null,
      status: null,
    };

    const artifact = await generateRestaurantExport({
      restaurantId,
      reportType: d.reportType as ExportReportType,
      format: d.format as ExportFormat,
      reason: "Owner self-service business records export",
      filters,
    });

    if (!artifact) {
      return NextResponse.json(
        { error: "Could not generate export." },
        { status: 404 }
      );
    }

    const admin = createAdminSupabaseClient();
    const { data: job, error } = await admin
      .from("data_export_jobs")
      .insert({
        restaurant_id: restaurantId,
        requested_by: guard.auth.userId,
        requester_name: guard.auth.fullName,
        requester_role: "owner",
        report_type: d.reportType,
        export_format: d.format,
        export_reason: "Owner self-service business records export",
        filters,
        status: "ready",
        row_count: artifact.rowCount,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      })
      .select("*")
      .single();

    if (error || !job) {
      return NextResponse.json(
        { error: error?.message || "Failed to log export job." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "owner.export_created",
      entityType: "data_export_job",
      entityId: job.id,
      metadata: { reportType: d.reportType, format: d.format },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      { ok: true, job, downloadUrl: `/api/owner/exports/${job.id}/download` },
      { status: 201 }
    );
  } catch (err) {
    console.error("Owner export error:", err);
    return NextResponse.json(
      { error: "Failed to create export." },
      { status: 500 }
    );
  }
}
