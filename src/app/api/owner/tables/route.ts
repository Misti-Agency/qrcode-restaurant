import { checkTableLimit } from "@/lib/billing/planLimits";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

function generateSecureQrToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

const createSingleTableSchema = z.object({
  mode: z.literal("single").optional().default("single"),
  tableNumber: z
    .string()
    .trim()
    .min(1, "Table number or name is required.")
    .max(30, "Table number is too long."),
  displayName: z.string().trim().max(60).optional().nullable(),
  zone: z.string().trim().min(1).max(40).optional().default("Main Hall"),
  capacity: z.number().int().min(1).max(50).optional().default(4),
});

const createBulkTablesSchema = z.object({
  mode: z.literal("bulk"),
  prefix: z.string().trim().max(15).optional().default(""),
  fromNumber: z.number().int().min(1).max(500),
  toNumber: z.number().int().min(1).max(500),
  zone: z.string().trim().min(1).max(40).optional().default("Main Hall"),
  capacity: z.number().int().min(1).max(50).optional().default(4),
});

const updateTableSchema = z.object({
  id: z.string().uuid("Invalid table ID."),
  action: z.enum(["update", "toggle_active", "regenerate_qr"]).optional().default("update"),
  tableNumber: z.string().trim().min(1).max(30).optional(),
  displayName: z.string().trim().max(60).optional().nullable(),
  zone: z.string().trim().min(1).max(40).optional(),
  capacity: z.number().int().min(1).max(50).optional(),
  isActive: z.boolean().optional(),
});

const deleteTableSchema = z.object({
  id: z.string().uuid("Invalid table ID."),
});

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const restaurantId = guard.auth.membership.restaurantId;
    const tableGate = await checkTableLimit(restaurantId, 1);
    if (!tableGate.allowed) {
      return NextResponse.json({ error: tableGate.error }, { status: 403 });
    }
    const admin = createAdminSupabaseClient();

    // Load existing table numbers & max sort order
    const { data: existingTables } = await admin
      .from("restaurant_tables")
      .select("id, table_number, sort_order")
      .eq("restaurant_id", restaurantId);

    const existingSet = new Set(
      (existingTables || []).map((t) => t.table_number.trim().toLowerCase())
    );
    let nextSort =
      (existingTables || []).reduce(
        (max, t) => Math.max(max, Number(t.sort_order) || 0),
        0
      ) + 10;

    // BULK CREATE (e.g., Tables 1 to 10)
    if (body?.mode === "bulk") {
      const parsed = createBulkTablesSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid bulk table range." },
          { status: 400 }
        );
      }

      const d = parsed.data;
      if (d.toNumber < d.fromNumber) {
        return NextResponse.json(
          { error: "End number must be greater than or equal to start number." },
          { status: 400 }
        );
      }

      const count = d.toNumber - d.fromNumber + 1;
      if (count > 50) {
        return NextResponse.json(
          { error: "You can create up to 50 tables at once." },
          { status: 400 }
        );
      }

      const rowsToInsert: Array<Record<string, unknown>> = [];
      let skippedCount = 0;

      for (let num = d.fromNumber; num <= d.toNumber; num++) {
        const label = d.prefix ? `${d.prefix}${num}` : String(num);
        if (existingSet.has(label.toLowerCase())) {
          skippedCount += 1;
          continue;
        }
        existingSet.add(label.toLowerCase());
        rowsToInsert.push({
          restaurant_id: restaurantId,
          table_number: label,
          display_name: null,
          zone: d.zone,
          capacity: d.capacity,
          qr_token: generateSecureQrToken(),
          qr_version: 1,
          qr_rotated_at: new Date().toISOString(),
          is_active: true,
          sort_order: nextSort,
        });
        nextSort += 10;
      }

      if (rowsToInsert.length === 0) {
        return NextResponse.json(
          { error: "All table numbers in this range already exist." },
          { status: 409 }
        );
      }

      const { error: insErr } = await admin
        .from("restaurant_tables")
        .insert(rowsToInsert);

      if (insErr) {
        return NextResponse.json({ error: insErr.message }, { status: 500 });
      }

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: "owner",
        action: "table.bulk_created",
        entityType: "restaurant_table",
        entityId: restaurantId,
        metadata: {
          createdCount: rowsToInsert.length,
          skippedCount,
          zone: d.zone,
          range: `${d.fromNumber}-${d.toNumber}`,
        },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json(
        {
          ok: true,
          createdCount: rowsToInsert.length,
          skippedCount,
        },
        { status: 201 }
      );
    }

    // SINGLE CREATE
    const parsed = createSingleTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid table input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (existingSet.has(d.tableNumber.toLowerCase())) {
      return NextResponse.json(
        { error: `Table "${d.tableNumber}" already exists in your restaurant.` },
        { status: 409 }
      );
    }

    const { data: created, error } = await admin
      .from("restaurant_tables")
      .insert({
        restaurant_id: restaurantId,
        table_number: d.tableNumber,
        display_name: d.displayName || null,
        zone: d.zone,
        capacity: d.capacity,
        qr_token: generateSecureQrToken(),
        qr_version: 1,
        qr_rotated_at: new Date().toISOString(),
        is_active: true,
        sort_order: nextSort,
      })
      .select("id, table_number")
      .single();

    if (error || !created) {
      return NextResponse.json(
        { error: error?.message || "Failed to create table." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "table.created",
      entityType: "restaurant_table",
      entityId: created.id,
      metadata: { tableNumber: d.tableNumber, zone: d.zone, capacity: d.capacity },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, table: created }, { status: 201 });
  } catch (err) {
    console.error("Create table error:", err);
    return NextResponse.json(
      { error: "Unexpected error while creating table." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = updateTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("restaurant_tables")
      .select("id, table_number, qr_version, is_active")
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { error: "Table not found in your restaurant." },
        { status: 404 }
      );
    }

    // ACTION 1: REGENERATE / REVOKE QR TOKEN
    if (d.action === "regenerate_qr") {
      const nextToken = generateSecureQrToken();
      const nextVersion = (Number(existing.qr_version) || 1) + 1;

      const { error } = await admin
        .from("restaurant_tables")
        .update({
          qr_token: nextToken,
          qr_version: nextVersion,
          qr_rotated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .eq("restaurant_id", restaurantId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: "owner",
        action: "table.qr_regenerated",
        entityType: "restaurant_table",
        entityId: existing.id,
        metadata: { tableNumber: existing.table_number, newVersion: nextVersion },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json({ ok: true, qrVersion: nextVersion });
    }

    // ACTION 2: TOGGLE ACTIVE / DISABLED
    if (d.action === "toggle_active" && typeof d.isActive === "boolean") {
      const { error } = await admin
        .from("restaurant_tables")
        .update({ is_active: d.isActive })
        .eq("id", existing.id)
        .eq("restaurant_id", restaurantId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: "owner",
        action: "table.status_toggled",
        entityType: "restaurant_table",
        entityId: existing.id,
        metadata: { tableNumber: existing.table_number, isActive: d.isActive },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json({ ok: true });
    }

    // ACTION 3: EDIT TABLE DETAILS
    const payload: Record<string, unknown> = {};

    if (d.tableNumber && d.tableNumber.toLowerCase() !== existing.table_number.toLowerCase()) {
      const { data: conflict } = await admin
        .from("restaurant_tables")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .ilike("table_number", d.tableNumber)
        .neq("id", existing.id)
        .maybeSingle();

      if (conflict) {
        return NextResponse.json(
          { error: `Table "${d.tableNumber}" already exists.` },
          { status: 409 }
        );
      }
      payload.table_number = d.tableNumber;
    }

    if (d.displayName !== undefined) payload.display_name = d.displayName || null;
    if (d.zone !== undefined) payload.zone = d.zone;
    if (d.capacity !== undefined) payload.capacity = d.capacity;
    if (typeof d.isActive === "boolean") payload.is_active = d.isActive;

    const { error } = await admin
      .from("restaurant_tables")
      .update(payload)
      .eq("id", existing.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "table.updated",
      entityType: "restaurant_table",
      entityId: existing.id,
      metadata: payload,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update table error:", err);
    return NextResponse.json(
      { error: "Failed to update table." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = deleteTableSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid table ID." }, { status: 400 });
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data: existing } = await admin
      .from("restaurant_tables")
      .select("id, table_number")
      .eq("id", parsed.data.id)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json({ error: "Table not found." }, { status: 404 });
    }

    const { error } = await admin
      .from("restaurant_tables")
      .delete()
      .eq("id", existing.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "table.deleted",
      entityType: "restaurant_table",
      entityId: existing.id,
      metadata: { tableNumber: existing.table_number },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete table error:", err);
    return NextResponse.json(
      { error: "Failed to delete table." },
      { status: 500 }
    );
  }
}
