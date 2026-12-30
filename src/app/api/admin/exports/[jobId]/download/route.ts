import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import {
  generateRestaurantExport,
  type ExportFormat,
  type ExportReportType,
} from "@/lib/admin/exportEngine";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { jobId } = await context.params;
  const admin = createAdminSupabaseClient();

  const { data: job } = await admin
    .from("data_export_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();

  if (!job) {
    return NextResponse.json({ error: "Export job not found." }, { status: 404 });
  }

  if (new Date(job.expires_at).getTime() < Date.now()) {
    await admin
      .from("data_export_jobs")
      .update({ status: "expired" })
      .eq("id", jobId);
    return NextResponse.json(
      { error: "This secure download link has expired. Generate a fresh export." },
      { status: 410 }
    );
  }

  const artifact = await generateRestaurantExport({
    restaurantId: job.restaurant_id,
    reportType: job.report_type as ExportReportType,
    format: job.export_format as ExportFormat,
    reason: job.export_reason,
    filters: (job.filters || {}) as {
      dateFrom?: string | null;
      dateTo?: string | null;
      status?: string | null;
    },
  });

  if (!artifact) {
    return NextResponse.json(
      { error: "Could not build export file." },
      { status: 404 }
    );
  }

  await Promise.all([
    admin
      .from("data_export_jobs")
      .update({
        download_count: (Number(job.download_count) || 0) + 1,
        last_downloaded_at: new Date().toISOString(),
      })
      .eq("id", jobId),
    writeAuditLog({
      restaurantId: job.restaurant_id,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "export.downloaded",
      entityType: "data_export_job",
      entityId: job.id,
      metadata: {
        reportType: job.report_type,
        format: job.export_format,
        fileName: artifact.fileName,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    }),
  ]);

  return new NextResponse(new Uint8Array(artifact.buffer), {
    status: 200,
    headers: {
      "Content-Type": artifact.contentType,
      "Content-Disposition": `attachment; filename="${artifact.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
