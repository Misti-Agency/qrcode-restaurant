import { NextResponse } from "next/server";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  generateRestaurantExport,
  type ExportFormat,
  type ExportReportType,
} from "@/lib/admin/exportEngine";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ jobId: string }> }
) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { jobId } = await context.params;
  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  // Strict Tenant Isolation: owner can ONLY download exports belonging to their own restaurant
  const { data: job } = await admin
    .from("data_export_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!job) {
    return NextResponse.json(
      { error: "Export not found for your restaurant." },
      { status: 404 }
    );
  }

  if (new Date(job.expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "Download link expired. Please generate a fresh report." },
      { status: 410 }
    );
  }

  const artifact = await generateRestaurantExport({
    restaurantId,
    reportType: job.report_type as ExportReportType,
    format: job.export_format as ExportFormat,
    reason: job.export_reason,
    filters: (job.filters || {}) as {
      dateFrom?: string | null;
      dateTo?: string | null;
    },
  });

  if (!artifact) {
    return NextResponse.json({ error: "Could not build file." }, { status: 404 });
  }

  await admin
    .from("data_export_jobs")
    .update({
      download_count: (Number(job.download_count) || 0) + 1,
      last_downloaded_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("restaurant_id", restaurantId);

  return new NextResponse(new Uint8Array(artifact.buffer), {
    status: 200,
    headers: {
      "Content-Type": artifact.contentType,
      "Content-Disposition": `attachment; filename="${artifact.fileName}"`,
      "Cache-Control": "no-store",
    },
  });
}
