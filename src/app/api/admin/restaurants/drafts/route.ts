import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const saveDraftSchema = z.object({
  draftId: z.string().uuid().optional().nullable(),
  draftName: z.string().trim().max(120).optional(),
  currentStep: z.number().int().min(1).max(8).default(1),
  payload: z.record(z.string(), z.unknown()),
});

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("restaurant_registration_drafts")
    .select("id, draft_name, current_step, payload, updated_at")
    .eq("status", "draft")
    .order("updated_at", { ascending: false })
    .limit(20);

  return NextResponse.json({ ok: true, drafts: data || [] });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = saveDraftSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid draft payload." }, { status: 400 });
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const nowIso = new Date().toISOString();

  if (d.draftId) {
    const { data, error } = await admin
      .from("restaurant_registration_drafts")
      .update({
        draft_name: d.draftName || "Untitled Restaurant Draft",
        current_step: d.currentStep,
        payload: d.payload,
        updated_at: nowIso,
      })
      .eq("id", d.draftId)
      .select("id, draft_name, current_step, updated_at")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true, draft: data });
  }

  const { data, error } = await admin
    .from("restaurant_registration_drafts")
    .insert({
      created_by: guard.auth.userId,
      source: "super_admin",
      draft_name: d.draftName || "Untitled Restaurant Draft",
      current_step: d.currentStep,
      payload: d.payload,
      status: "draft",
    })
    .select("id, draft_name, current_step, updated_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true, draft: data }, { status: 201 });
}

export async function DELETE(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Draft ID required." }, { status: 400 });

  const admin = createAdminSupabaseClient();
  await admin
    .from("restaurant_registration_drafts")
    .update({ status: "discarded" })
    .eq("id", id);

  return NextResponse.json({ ok: true });
}
