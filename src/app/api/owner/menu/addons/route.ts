import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { autoTranslateTriple } from "@/lib/i18n/autoTranslate";

const createAddonSchema = z.object({
  name: z.string().trim().min(1, "Extra name is required.").max(80),
  portionLabel: z.string().trim().max(30).optional().nullable(),
  price: z.number().min(0, "Price cannot be negative.").max(100000),
  autoAttach: z.boolean().optional().default(true),
  applyToExistingDishes: z.boolean().optional().default(true),
});

const updateAddonSchema = z.object({
  id: z.string().uuid("Invalid add-on ID."),
  name: z.string().trim().min(1).max(80).optional(),
  portionLabel: z.string().trim().max(30).optional().nullable(),
  price: z.number().min(0).max(100000).optional(),
  isAvailable: z.boolean().optional(),
  autoAttach: z.boolean().optional(),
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
        { error: parsed.error.issues[0]?.message || "Invalid extra data." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const translated = (await autoTranslateTriple(d.name)) || {
      en: d.name,
      gu: d.name,
      hi: d.name,
    };

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const { data, error } = await admin
      .from("add_ons")
      .insert({
        restaurant_id: restaurantId,
        name_en: translated.en,
        name_gu: translated.gu,
        name_hi: translated.hi,
        portion_label: d.portionLabel || null,
        price: d.price,
        is_available: true,
        auto_attach: d.autoAttach,
      })
      .select("*")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: error?.message || "Failed to save extra." },
        { status: 500 }
      );
    }

    // Automatically attach this extra to existing dishes that have Extras enabled
    if (d.applyToExistingDishes) {
      const { data: eligibleDishes } = await admin
        .from("menu_items")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("allow_addons", true);

      if (eligibleDishes && eligibleDishes.length > 0) {
        const links = eligibleDishes.map((dish) => ({
          restaurant_id: restaurantId,
          menu_item_id: dish.id,
          add_on_id: data.id,
        }));
        await admin
          .from("menu_item_add_ons")
          .upsert(links, { onConflict: "menu_item_id,add_on_id" });
      }
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.addon_created",
      entityType: "add_on",
      entityId: data.id,
      metadata: {
        inputName: d.name,
        portionLabel: d.portionLabel || null,
        price: d.price,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, addOn: data }, { status: 201 });
  } catch (err) {
    console.error("Create add-on error:", err);
    return NextResponse.json(
      { error: "Failed to create extra." },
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
    const admin = createAdminSupabaseClient();

    const payload: Record<string, unknown> = {};
    if (d.name !== undefined) {
      const translated = (await autoTranslateTriple(d.name)) || {
        en: d.name,
        gu: d.name,
        hi: d.name,
      };
      payload.name_en = translated.en;
      payload.name_gu = translated.gu;
      payload.name_hi = translated.hi;
    }
    if (d.portionLabel !== undefined) payload.portion_label = d.portionLabel || null;
    if (d.price !== undefined) payload.price = d.price;
    if (d.isAvailable !== undefined) payload.is_available = d.isAvailable;
    if (d.autoAttach !== undefined) payload.auto_attach = d.autoAttach;

    const { error } = await admin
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
      { error: "Failed to update extra." },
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
    const admin = createAdminSupabaseClient();

    const { error } = await admin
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
      { error: "Failed to delete extra." },
      { status: 500 }
    );
  }
}
