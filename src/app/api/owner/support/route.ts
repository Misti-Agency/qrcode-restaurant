import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const ownerCreateTicketSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  category: z.enum(["general", "billing", "gateway", "technical", "qr_menu", "account"]),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  description: z.string().trim().min(5).max(2000),
});

const ownerReplySchema = z.object({
  ticketId: z.string().uuid(),
  message: z.string().trim().min(1).max(2000),
});

export async function GET() {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const { data } = await admin
    .from("support_tickets")
    .select(
      `
      id, ticket_code, subject, category, priority, status, resolution_notes, created_at, updated_at,
      support_messages ( id, sender_name, sender_role, message, is_internal, created_at )
    `
    )
    .eq("restaurant_id", guard.auth.membership.restaurantId)
    .order("created_at", { ascending: false })
    .limit(40);

  // NEVER expose internal support agent notes to restaurant owners!
  const sanitized = (data || []).map((t) => ({
    ...t,
    support_messages: (t.support_messages || []).filter(
      (m: { is_internal?: boolean }) => !m.is_internal
    ),
  }));

  return NextResponse.json({ ok: true, tickets: sanitized });
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = ownerCreateTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid support ticket." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();
  const slaHours =
    d.priority === "urgent" ? 2 : d.priority === "high" ? 6 : 24;

  const { data: ticket, error } = await admin
    .from("support_tickets")
    .insert({
      restaurant_id: restaurantId,
      subject: d.subject,
      category: d.category,
      priority: d.priority,
      status: "open",
      description: d.description,
      sla_due_at: new Date(Date.now() + slaHours * 3600000).toISOString(),
      created_by: guard.auth.userId,
      created_by_role: "owner",
    })
    .select("*")
    .single();

  if (error || !ticket) {
    return NextResponse.json(
      { error: error?.message || "Could not create ticket." },
      { status: 500 }
    );
  }

  await admin.from("support_messages").insert({
    ticket_id: ticket.id,
    restaurant_id: restaurantId,
    sender_id: guard.auth.userId,
    sender_name: guard.auth.fullName,
    sender_role: "owner",
    message: d.description,
    is_internal: false,
  });

  await writeAuditLog({
    restaurantId,
    actorId: guard.auth.userId,
    actorRole: "owner",
    action: "owner.support_ticket_created",
    entityType: "support_ticket",
    entityId: ticket.id,
    metadata: { ticketCode: ticket.ticket_code, category: d.category },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true, ticket }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = ownerReplySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Reply message required." }, { status: 400 });
  }

  const restaurantId = guard.auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();

  const { data: ticket } = await admin
    .from("support_tickets")
    .select("id")
    .eq("id", parsed.data.ticketId)
    .eq("restaurant_id", restaurantId)
    .maybeSingle();

  if (!ticket) {
    return NextResponse.json({ error: "Ticket not found." }, { status: 404 });
  }

  await admin.from("support_messages").insert({
    ticket_id: ticket.id,
    restaurant_id: restaurantId,
    sender_id: guard.auth.userId,
    sender_name: guard.auth.fullName,
    sender_role: "owner",
    message: parsed.data.message,
    is_internal: false,
  });

  return NextResponse.json({ ok: true });
}
