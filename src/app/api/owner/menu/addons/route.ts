import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const createAddonSchema = z.object({
  nameEn: z.string().trim().min(1, "Add-on name is required.").max(80),
  nameGu: z.string().trim().max(80).optional().nullable(),
  nameHi: z.string().trim().max(80).optional().nullable(),
  price: z.number().min(0, "Price cannot be negative.").max(100000),
});

const updateAddonSchema = z.object({
  id: z.string().uuid("Invalid add-on ID."),
  nameEn: z.string().trim().min(1).max(80).optional(),
  nameGu: z.string().trim().max(80).optional().nullable(),
  nameHi: z.string().trim().max(80).optional().nullable(),
  price: z.number().min(0).max(100000).optional(),
  isAvailable: z.boolean().optional(),
});

const deleteAddonSchema = z.object({
  id: z.string().uuid("Invalid add-on ID."),
});

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createAddonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid add-on data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("add_ons")
      .insert({
        restaurant_id: restaurantId,
        name_en: d.nameEn,
        name_gu: d.nameGu || null,
        name_hi: d.nameHi || null,
        price: d.price,
        is_available: true,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.addon_created",
      entityType: "add_on",
      entityId: data.id,
      metadata: { nameEn: d.nameEn, price: d.price },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, addOn: data }, { status: 201 });
  } catch (err) {
    console.error("Create add-on error:", err);
    return NextResponse.json(
      { error: "Failed to create add-on." },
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
    const parsed = updateAddonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid update data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const payload: Record<string, unknown> = {};
    if (d.nameEn !== undefined) payload.name_en = d.nameEn;
    if (d.nameGu !== undefined) payload.name_gu = d.nameGu || null;
    if (d.nameHi !== undefined) payload.name_hi = d.nameHi || null;
    if (d.price !== undefined) payload.price = d.price;
    if (d.isAvailable !== undefined) payload.is_available = d.isAvailable;

    const { error } = await supabase
      .from("add_ons")
      .update(payload)
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update add-on error:", err);
    return NextResponse.json(
      { error: "Failed to update add-on." },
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
    const parsed = deleteAddonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid add-on ID." }, { status: 400 });
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase
      .from("add_ons")
      .delete()
      .eq("id", parsed.data.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete add-on error:", err);
    return NextResponse.json(
      { error: "Failed to delete add-on." },
      { status: 500 }
    );
  }
}
