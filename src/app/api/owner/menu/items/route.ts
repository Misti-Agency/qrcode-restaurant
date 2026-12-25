import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

const variantInputSchema = z.object({
  id: z.string().uuid().optional(),
  nameEn: z.string().trim().min(1, "Variant name is required.").max(60),
  nameGu: z.string().trim().max(60).optional().nullable(),
  nameHi: z.string().trim().max(60).optional().nullable(),
  price: z.number().min(0, "Variant price cannot be negative.").max(100000),
  isDefault: z.boolean().optional().default(false),
  isAvailable: z.boolean().optional().default(true),
});

const createItemSchema = z.object({
  categoryId: z.string().uuid("Please select a category."),
  nameEn: z.string().trim().min(1, "Dish name (English) is required.").max(120),
  nameGu: z.string().trim().max(120).optional().nullable(),
  nameHi: z.string().trim().max(120).optional().nullable(),
  descriptionEn: z.string().trim().max(400).optional().nullable(),
  descriptionGu: z.string().trim().max(400).optional().nullable(),
  descriptionHi: z.string().trim().max(400).optional().nullable(),
  basePrice: z.number().min(0, "Base price cannot be negative.").max(100000),
  dietaryType: z.enum(["veg", "non_veg", "egg"]),
  imageUrl: z.string().url().optional().nullable().or(z.literal("")),
  isAvailable: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  variants: z.array(variantInputSchema).max(15).optional().default([]),
  addOnIds: z.array(z.string().uuid()).max(30).optional().default([]),
});

const quickToggleSchema = z.object({
  id: z.string().uuid("Invalid dish ID."),
  quickToggleAvailable: z.literal(true),
  isAvailable: z.boolean(),
});

const fullUpdateItemSchema = createItemSchema.extend({
  id: z.string().uuid("Invalid dish ID."),
});

const deleteItemSchema = z.object({
  id: z.string().uuid("Invalid dish ID."),
});

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid dish input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    // Verify category strictly belongs to this restaurant
    const { data: cat } = await supabase
      .from("menu_categories")
      .select("id")
      .eq("id", d.categoryId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!cat) {
      return NextResponse.json(
        { error: "Selected category was not found in your restaurant." },
        { status: 400 }
      );
    }

    // 1. Insert menu_item
    const { data: item, error: itemErr } = await supabase
      .from("menu_items")
      .insert({
        restaurant_id: restaurantId,
        category_id: d.categoryId,
        name_en: d.nameEn,
        name_gu: d.nameGu || null,
        name_hi: d.nameHi || null,
        description_en: d.descriptionEn || null,
        description_gu: d.descriptionGu || null,
        description_hi: d.descriptionHi || null,
        base_price: d.basePrice,
        dietary_type: d.dietaryType,
        image_url: d.imageUrl || null,
        is_available: d.isAvailable,
        is_active: true,
        sort_order: d.sortOrder,
      })
      .select("id")
      .single();

    if (itemErr || !item) {
      return NextResponse.json(
        { error: itemErr?.message || "Failed to create dish." },
        { status: 500 }
      );
    }

    // 2. Insert variants if provided
    if (d.variants.length > 0) {
      const hasDefault = d.variants.some((v) => v.isDefault);
      const variantRows = d.variants.map((v, idx) => ({
        restaurant_id: restaurantId,
        menu_item_id: item.id,
        name_en: v.nameEn,
        name_gu: v.nameGu || null,
        name_hi: v.nameHi || null,
        price: v.price,
        is_default: hasDefault ? v.isDefault : idx === 0,
        is_available: v.isAvailable,
        sort_order: idx,
      }));

      const { error: varErr } = await supabase
        .from("item_variants")
        .insert(variantRows);
      if (varErr) {
        return NextResponse.json({ error: varErr.message }, { status: 500 });
      }
    }

    // 3. Link add-ons (verify they belong to this restaurant)
    if (d.addOnIds.length > 0) {
      const { data: validAddons } = await supabase
        .from("add_ons")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .in("id", d.addOnIds);

      const linkRows = (validAddons || []).map((a) => ({
        restaurant_id: restaurantId,
        menu_item_id: item.id,
        add_on_id: a.id,
      }));

      if (linkRows.length > 0) {
        await supabase.from("menu_item_add_ons").insert(linkRows);
      }
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.item_created",
      entityType: "menu_item",
      entityId: item.id,
      metadata: {
        nameEn: d.nameEn,
        basePrice: d.basePrice,
        variantsCount: d.variants.length,
        addOnsCount: d.addOnIds.length,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, id: item.id }, { status: 201 });
  } catch (err) {
    console.error("Create menu item error:", err);
    return NextResponse.json(
      { error: "Unexpected error creating dish." },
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
    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    // Fast path: 1-tap Out-of-Stock / In-Stock toggle
    const quickParsed = quickToggleSchema.safeParse(body);
    if (quickParsed.success) {
      const { id, isAvailable } = quickParsed.data;
      const { error } = await supabase
        .from("menu_items")
        .update({ is_available: isAvailable })
        .eq("id", id)
        .eq("restaurant_id", restaurantId);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      await writeAuditLog({
        restaurantId,
        actorId: guard.auth.userId,
        actorRole: "owner",
        action: "menu.item_stock_toggled",
        entityType: "menu_item",
        entityId: id,
        metadata: { isAvailable },
        ipAddress: getClientIpFromHeaders(request.headers),
      });

      return NextResponse.json({ ok: true });
    }

    // Full edit path
    const parsed = fullUpdateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid dish update." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Verify dish & category belong to this restaurant
    const [itemCheck, catCheck] = await Promise.all([
      supabase
        .from("menu_items")
        .select("id")
        .eq("id", d.id)
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
      supabase
        .from("menu_categories")
        .select("id")
        .eq("id", d.categoryId)
        .eq("restaurant_id", restaurantId)
        .maybeSingle(),
    ]);

    if (!itemCheck.data || !catCheck.data) {
      return NextResponse.json(
        { error: "Dish or category not found in your restaurant." },
        { status: 404 }
      );
    }

    const { error: updErr } = await supabase
      .from("menu_items")
      .update({
        category_id: d.categoryId,
        name_en: d.nameEn,
        name_gu: d.nameGu || null,
        name_hi: d.nameHi || null,
        description_en: d.descriptionEn || null,
        description_gu: d.descriptionGu || null,
        description_hi: d.descriptionHi || null,
        base_price: d.basePrice,
        dietary_type: d.dietaryType,
        image_url: d.imageUrl || null,
        is_available: d.isAvailable,
        sort_order: d.sortOrder,
      })
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    // Sync variants cleanly (keep existing IDs, insert new, delete removed)
    const { data: existingVars } = await supabase
      .from("item_variants")
      .select("id")
      .eq("menu_item_id", d.id)
      .eq("restaurant_id", restaurantId);

    const existingIds = new Set((existingVars || []).map((v) => v.id));
    const keptIds = new Set<string>();
    const hasDefault = d.variants.some((v) => v.isDefault);

    for (let idx = 0; idx < d.variants.length; idx++) {
      const v = d.variants[idx];
      const row = {
        name_en: v.nameEn,
        name_gu: v.nameGu || null,
        name_hi: v.nameHi || null,
        price: v.price,
        is_default: hasDefault ? v.isDefault : idx === 0,
        is_available: v.isAvailable,
        sort_order: idx,
      };

      if (v.id && existingIds.has(v.id)) {
        keptIds.add(v.id);
        await supabase
          .from("item_variants")
          .update(row)
          .eq("id", v.id)
          .eq("restaurant_id", restaurantId);
      } else {
        await supabase.from("item_variants").insert({
          ...row,
          restaurant_id: restaurantId,
          menu_item_id: d.id,
        });
      }
    }

    const toDeleteIds = Array.from(existingIds).filter((id) => !keptIds.has(id));
    if (toDeleteIds.length > 0) {
      await supabase
        .from("item_variants")
        .delete()
        .in("id", toDeleteIds)
        .eq("restaurant_id", restaurantId);
    }

    // Sync add-on links
    await supabase
      .from("menu_item_add_ons")
      .delete()
      .eq("menu_item_id", d.id)
      .eq("restaurant_id", restaurantId);

    if (d.addOnIds.length > 0) {
      const { data: validAddons } = await supabase
        .from("add_ons")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .in("id", d.addOnIds);

      const linkRows = (validAddons || []).map((a) => ({
        restaurant_id: restaurantId,
        menu_item_id: d.id,
        add_on_id: a.id,
      }));

      if (linkRows.length > 0) {
        await supabase.from("menu_item_add_ons").insert(linkRows);
      }
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.item_updated",
      entityType: "menu_item",
      entityId: d.id,
      metadata: { nameEn: d.nameEn, basePrice: d.basePrice },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update menu item error:", err);
    return NextResponse.json(
      { error: "Failed to update dish." },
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
    const parsed = deleteItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid dish ID." }, { status: 400 });
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase
      .from("menu_items")
      .delete()
      .eq("id", parsed.data.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.item_deleted",
      entityType: "menu_item",
      entityId: parsed.data.id,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete menu item error:", err);
    return NextResponse.json(
      { error: "Failed to delete dish." },
      { status: 500 }
    );
  }
}
