import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const createTicketSchema = z.object({
  restaurantId: z.string().uuid("Select a restaurant."),
  subject: z.string().trim().min(4, "Subject must be at least 4 characters.").max(160),
  category: z.enum([
    "general",
    "billing",
    "gateway",
    "technical",
    "qr_menu",
    "account",
    "compliance",
  ]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  description: z.string().trim().min(5).max(2000),
});

const updateTicketSchema = z.object({
  ticketId: z.string().uuid(),
  status: z.enum(["open", "in_progress", "waiting_customer", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
  isEscalated: z.boolean().optional(),
  resolutionNotes: z.string().trim().max(500).optional().nullable(),
});

function computeSlaHours(priority: string): number {
  if (priority === "urgent") return 2;
  if (priority === "high") return 6;
  if (priority === "medium") return 24;
  return 48;
}

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [ticketsRes, restRes, accessLogsRes] = await Promise.all([
    admin
      .from("support_tickets")
      .select(
        `
        *,
        restaurants ( id, name, restaurant_code, slug ),
        support_messages ( id, sender_name, sender_role, message, is_internal, attachment_name, attachment_url, created_at )
      `
      )
      .order("is_escalated", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(80),
    admin
      .from("restaurants")
      .select("id, name, restaurant_code")
      .order("name", { ascending: true }),
    admin
      .from("support_access_logs")
      .select("*, restaurants ( name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  return NextResponse.json({
    ok: true,
    tickets: ticketsRes.data || [],
    restaurants: restRes.data || [],
    accessLogs: accessLogsRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = createTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid ticket fields." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const slaDue = new Date(
    Date.now() + computeSlaHours(d.priority) * 3600000
  ).toISOString();

  const { data: ticket, error } = await admin
    .from("support_tickets")
    .insert({
      restaurant_id: d.restaurantId,
      subject: d.subject,
      category: d.category,
      priority: d.priority,
      status: "open",
      description: d.description,
      assigned_to: guard.auth.userId,
      sla_due_at: slaDue,
      created_by: guard.auth.userId,
      created_by_role: "super_admin",
    })
    .select("*")
    .single();

  if (error || !ticket) {
    return NextResponse.json(
      { error: error?.message || "Failed to create support ticket." },
      { status: 500 }
    );
  }

  await admin.from("support_messages").insert({
    ticket_id: ticket.id,
    restaurant_id: d.restaurantId,
    sender_id: guard.auth.userId,
    sender_name: guard.auth.fullName,
    sender_role: "super_admin",
    message: d.description,
    is_internal: false,
  });

  await writeAuditLog({
    restaurantId: d.restaurantId,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "support_ticket.created",
    entityType: "support_ticket",
    entityId: ticket.id,
    metadata: { ticketCode: ticket.ticket_code, priority: d.priority, category: d.category },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true, ticket }, { status: 201 });
}

export async function PATCH(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const body = await request.json();
  const parsed = updateTicketSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid ticket update." }, { status: 400 });
  }

  const d = parsed.data;
  const admin = createAdminSupabaseClient();
  const nowIso = new Date().toISOString();

  const patch: Record<string, unknown> = { updated_at: nowIso };
  if (d.status) {
    patch.status = d.status;
    if (d.status === "resolved") patch.resolved_at = nowIso;
    if (d.status === "closed") patch.closed_at = nowIso;
  }
  if (d.priority) patch.priority = d.priority;
  if (d.isEscalated !== undefined) {
    patch.is_escalated = d.isEscalated;
    patch.escalated_at = d.isEscalated ? nowIso : null;
  }
  if (d.resolutionNotes !== undefined) {
    patch.resolution_notes = d.resolutionNotes || null;
  }

  const { data: updated, error } = await admin
    .from("support_tickets")
    .update(patch)
    .eq("id", d.ticketId)
    .select("id, restaurant_id, ticket_code, status, is_escalated")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    restaurantId: updated.restaurant_id,
    actorId: guard.auth.userId,
    actorRole: "super_admin",
    action: "support_ticket.updated",
    entityType: "support_ticket",
    entityId: updated.id,
    metadata: {
      ticketCode: updated.ticket_code,
      status: updated.status,
      isEscalated: updated.is_escalated,
    },
    ipAddress: getClientIpFromHeaders(request.headers),
  });

  return NextResponse.json({ ok: true });
}
