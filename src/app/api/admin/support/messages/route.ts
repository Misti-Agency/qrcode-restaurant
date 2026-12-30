import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

const msgSchema = z.object({
  ticketId: z.string().uuid(),
  message: z.string().trim().min(1).max(2000),
  isInternal: z.boolean().default(false),
});

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = msgSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Message text is required." }, { status: 400 });
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();

  const { data: ticket } = await admin
    .from("support_tickets")
    .select("id, restaurant_id, first_response_at, status")
    .eq("id", d.ticketId)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  const nowIso = new Date().toISOString();
  const { data: created, error } = await admin
    .from("support_messages")
    .insert({
      ticket_id: ticket.id,
      restaurant_id: ticket.restaurant_id,
      sender_id: guard.auth.userId,
      sender_name: guard.auth.fullName,
      sender_role: "super_admin",
      message: d.message,
      is_internal: d.isInternal,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (!d.isInternal && !ticket.first_response_at) {
    await admin
      .from("support_tickets")
      .update({
        first_response_at: nowIso,
        status: ticket.status === "open" ? "in_progress" : ticket.status,
        updated_at: nowIso,
      })
      .eq("id", ticket.id);
  }

  return NextResponse.json({ ok: true, message: created }, { status: 201 });
}
