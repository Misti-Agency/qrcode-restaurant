import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const saveDocSchema = z.object({
  slug: z.enum(["privacy", "terms", "refund-policy", "contact"]),
  title: z.string().trim().min(3).max(120),
  version: z.string().trim().min(1).max(20),
  contentMarkdown: z.string().trim().min(20).max(25000),
  isPublished: z.boolean(),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("legal_documents")
    .select("*")
    .order("slug", { ascending: true });

  return NextResponse.json({ ok: true, documents: data || [] });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = saveDocSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid legal document." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const { error } = await admin.from("legal_documents").upsert(
    {
      slug: d.slug,
      title: d.title,
      version: d.version,
      content_markdown: d.contentMarkdown,
      is_published: d.isPublished,
      updated_by: guard.auth.userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "slug" }
  );

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: null,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "legal_document.updated",
    entityType: "legal_document",
    entityId: d.slug,
    metadata: { version: d.version, isPublished: d.isPublished },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
