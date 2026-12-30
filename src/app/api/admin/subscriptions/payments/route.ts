import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const updatePaymentSchema = z.object({
  paymentId: z.string().uuid(),
  status: z.enum(["pending", "paid", "failed", "refunded"]),
  failureReason: z.string().trim().max(180).optional().nullable(),
  refundedMajor: z.number().min(0).optional(),
});

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = updatePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payment update." }, { status: 400 });
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  const patch: Record<string, unknown> = {
    status: d.status,
    failure_reason: d.status === "failed" ? d.failureReason || "Gateway declined" : null,
  };
  if (d.status === "paid") patch.paid_at = new Date().toISOString();
  if (d.status === "refunded" && d.refundedMajor !== undefined) {
    patch.refunded_minor = Math.round(d.refundedMajor * 100);
  }

  const { data, error } = await admin
    .from("subscription_payments")
    .update(patch)
    .eq("id", d.paymentId)
    .select("id, restaurant_id, invoice_number, status")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: data.restaurant_id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: `subscription_payment.${d.status}`,
    entityType: "subscription_payment",
    entityId: data.id,
    metadata: { invoiceNumber: data.invoice_number, status: d.status },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
