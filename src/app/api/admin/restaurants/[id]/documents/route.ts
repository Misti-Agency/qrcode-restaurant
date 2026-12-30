import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const docSchema = z.object({
  documentType: z.enum([
    "business_registration",
    "tax_registration",
    "gst_certificate",
    "vat_certificate",
    "business_license",
    "owner_verification",
    "other",
  ]),
  documentLabel: z.string().trim().max(120).optional().default(""),
  documentNumber: z.string().trim().max(80).optional().default(""),
  expiryDate: z.string().trim().optional().nullable(),
  notes: z.string().trim().max(240).optional().default(""),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = await request.json();
  const parsed = docSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid document metadata." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const { data: doc, error } = await admin
    .from("restaurant_documents")
    .insert({
      restaurant_id: id,
      document_type: d.documentType,
      document_label: d.documentLabel || d.documentType.replace(/_/g, " "),
      document_number: d.documentNumber || null,
      expiry_date: d.expiryDate || null,
      verification_status: "pending",
      notes: d.notes || null,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "document.added",
    entityType: "restaurant_document",
    entityId: doc.id,
    metadata: { documentType: d.documentType, documentNumber: d.documentNumber },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true, document: doc }, { status: 201 });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const body = await request.json();
  const docId = String(body.documentId || "");
  const verificationStatus = String(body.verificationStatus || "");
  if (!docId || !["pending", "verified", "rejected"].includes(verificationStatus)) {
    return NextResponse.json({ error: "Invalid verification update." }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { error } = await admin
    .from("restaurant_documents")
    .update({
      verification_status: verificationStatus,
      verified_by: guard.auth.userId,
      verified_at: new Date().toISOString(),
    })
    .eq("id", docId)
    .eq("restaurant_id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: `document.${verificationStatus}`,
    entityType: "restaurant_document",
    entityId: docId,
    metadata: { verificationStatus },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
