import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { autoTranslateTriple } from "@/lib/i18n/autoTranslate";

const variantInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Portion/size name is required.").max(60),
  price: z.number().min(0, "Variant price cannot be negative.").max(100000),
  isDefault: z.boolean().optional().default(false),
  isAvailable: z.boolean().optional().default(true),
});

const baseDishSchema = z.object({
  categoryId: z.string().uuid().optional().nullable(),
  categoryName: z.string().trim().min(1, "Please select or type a category.").max(80),
  name: z.string().trim().min(1, "Dish name is required.").max(120),
  description: z.string().trim().max(400).optional().nullable(),
  portionLabel: z.string().trim().max(40).optional().nullable(),
  basePrice: z.number().min(0, "Price cannot be negative.").max(100000),
  dietaryType: z.enum(["veg", "non_veg", "egg"]),
  imageUrl: z.string().url().optional().nullable().or(z.literal("")),
  isAvailable: z.boolean().optional().default(true),
  allowAddons: z.boolean().optional().default(true),
  allowInstructions: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
  variants: z.array(variantInputSchema).max(15).optional().default([]),
  addOnIds: z.array(z.string().uuid()).max(50).optional().default([]),
});

const quickToggleSchema = z.object({
  id: z.string().uuid("Invalid dish ID."),
  quickToggleAvailable: z.literal(true),
  isAvailable: z.boolean(),
});

const fullUpdateItemSchema = baseDishSchema.extend({
  id: z.string().uuid("Invalid dish ID."),
  manualNameGu: z.string().trim().max(120).optional().nullable(),
  manualNameHi: z.string().trim().max(120).optional().nullable(),
  useManualTranslations: z.boolean().optional().default(false),
});

const deleteItemSchema = z.object({
  id: z.string().uuid("Invalid dish ID."),
});

// Finds existing category for this restaurant OR creates & auto-translates it on the fly
async function resolveOrCreateCategoryId(
  restaurantId: string,
  categoryName: string,
  preferredId?: string | null
): Promise<string> {
  const admin = createAdminSupabaseClient();
  const cleanName = categoryName.trim();

  if (preferredId) {
    const { data: byId } = await admin
      .from("menu_categories")
      .select("id, name_en")
      .eq("id", preferredId)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (byId && byId.name_en.trim().toLowerCase() === cleanName.toLowerCase()) {
      return byId.id;
    }
  }

  const { data: existingList } = await admin
    .from("menu_categories")
    .select("id, name_en, sort_order")
    .eq("restaurant_id", restaurantId);

  const match = (existingList || []).find(
    (c) => c.name_en.trim().toLowerCase() === cleanName.toLowerCase()
  );
  if (match) {
    return match.id;
  }

  const translated = (await autoTranslateTriple(cleanName)) || {
    en: cleanName,
    gu: cleanName,
    hi: cleanName,
  };

  // Re-check against translated English name to avoid duplicates
  const matchEn = (existingList || []).find(
    (c) => c.name_en.trim().toLowerCase() === translated.en.trim().toLowerCase()
  );
  if (matchEn) {
    return matchEn.id;
  }

  const nextSort = ((existingList || []).length + 1) * 10;
  const { data: created, error } = await admin
    .from("menu_categories")
    .insert({
      restaurant_id: restaurantId,
      name_en: translated.en,
      name_gu: translated.gu,
      name_hi: translated.hi,
      sort_order: nextSort,
      is_active: true,
    })
    .select("id")
    .single();

  if (error || !created) {
    throw new Error(error?.message || "Could not create category.");
  }
  return created.id;
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = baseDishSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid dish input." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const resolvedCategoryId = await resolveOrCreateCategoryId(
      restaurantId,
      d.categoryName,
      d.categoryId
    );

    const [nameTr, descTr, variantTrList] = await Promise.all([
      autoTranslateTriple(d.name),
      autoTranslateTriple(d.description),
      Promise.all(d.variants.map((v) => autoTranslateTriple(v.name))),
    ]);

    const finalName = nameTr || { en: d.name, gu: d.name, hi: d.name };
    const effectiveBasePrice =
      d.variants.length > 0
        ? Math.min(...d.variants.map((v) => v.price))
        : d.basePrice;

    const { data: item, error: itemErr } = await admin
      .from("menu_items")
      .insert({
        restaurant_id: restaurantId,
        category_id: resolvedCategoryId,
        name_en: finalName.en,
        name_gu: finalName.gu,
        name_hi: finalName.hi,
        description_en: descTr?.en || null,
        description_gu: descTr?.gu || null,
        description_hi: descTr?.hi || null,
        portion_label: d.portionLabel || null,
        base_price: effectiveBasePrice,
        dietary_type: d.dietaryType,
        image_url: d.imageUrl || null,
        is_available: d.isAvailable,
        allow_addons: d.allowAddons,
        allow_instructions: d.allowInstructions,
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

    if (d.variants.length > 0) {
      const hasDefault = d.variants.some((v) => v.isDefault);
      const variantRows = d.variants.map((v, idx) => {
        const vTr = variantTrList[idx] || { en: v.name, gu: v.name, hi: v.name };
        return {
          restaurant_id: restaurantId,
          menu_item_id: item.id,
          name_en: vTr.en,
          name_gu: vTr.gu,
          name_hi: vTr.hi,
          price: v.price,
          is_default: hasDefault ? v.isDefault : idx === 0,
          is_available: v.isAvailable,
          sort_order: idx,
        };
      });

      const { error: varErr } = await admin
        .from("item_variants")
        .insert(variantRows);
      if (varErr) {
        return NextResponse.json({ error: varErr.message }, { status: 500 });
      }
    }

    if (d.allowAddons && d.addOnIds.length > 0) {
      const { data: validAddons } = await admin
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
        await admin.from("menu_item_add_ons").insert(linkRows);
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
        inputName: d.name,
        categoryName: d.categoryName,
        basePrice: effectiveBasePrice,
        allowAddons: d.allowAddons,
        allowInstructions: d.allowInstructions,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, id: item.id }, { status: 201 });
  } catch (err) {
    console.error("Create menu item error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unexpected error creating dish." },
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
    const admin = createAdminSupabaseClient();

    // Fast path: 1-tap Out-of-Stock toggle
    const quickParsed = quickToggleSchema.safeParse(body);
    if (quickParsed.success) {
      const { id, isAvailable } = quickParsed.data;
      const { error } = await admin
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

    const parsed = fullUpdateItemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid dish update." },
        { status: 400 }
      );
    }

    const d = parsed.data;

    const { data: itemCheck } = await admin
      .from("menu_items")
      .select("id")
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId)
      .maybeSingle();

    if (!itemCheck) {
      return NextResponse.json(
        { error: "Dish not found in your restaurant." },
        { status: 404 }
      );
    }

    const resolvedCategoryId = await resolveOrCreateCategoryId(
      restaurantId,
      d.categoryName,
      d.categoryId
    );

    const [nameTr, descTr, variantTrList] = await Promise.all([
      autoTranslateTriple(d.name),
      autoTranslateTriple(d.description),
      Promise.all(d.variants.map((v) => autoTranslateTriple(v.name))),
    ]);

    const finalName = nameTr || { en: d.name, gu: d.name, hi: d.name };
    const effectiveBasePrice =
      d.variants.length > 0
        ? Math.min(...d.variants.map((v) => v.price))
        : d.basePrice;

    const { error: updErr } = await admin
      .from("menu_items")
      .update({
        category_id: resolvedCategoryId,
        name_en: finalName.en,
        name_gu:
          d.useManualTranslations && d.manualNameGu ? d.manualNameGu : finalName.gu,
        name_hi:
          d.useManualTranslations && d.manualNameHi ? d.manualNameHi : finalName.hi,
        description_en: descTr?.en || null,
        description_gu: descTr?.gu || null,
        description_hi: descTr?.hi || null,
        portion_label: d.portionLabel || null,
        base_price: effectiveBasePrice,
        dietary_type: d.dietaryType,
        image_url: d.imageUrl || null,
        is_available: d.isAvailable,
        allow_addons: d.allowAddons,
        allow_instructions: d.allowInstructions,
        sort_order: d.sortOrder,
      })
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 });
    }

    const { data: existingVars } = await admin
      .from("item_variants")
      .select("id")
      .eq("menu_item_id", d.id)
      .eq("restaurant_id", restaurantId);

    const existingIds = new Set((existingVars || []).map((v) => v.id));
    const keptIds = new Set<string>();
    const hasDefault = d.variants.some((v) => v.isDefault);

    for (let idx = 0; idx < d.variants.length; idx++) {
      const v = d.variants[idx];
      const vTr = variantTrList[idx] || { en: v.name, gu: v.name, hi: v.name };
      const row = {
        name_en: vTr.en,
        name_gu: vTr.gu,
        name_hi: vTr.hi,
        price: v.price,
        is_default: hasDefault ? v.isDefault : idx === 0,
        is_available: v.isAvailable,
        sort_order: idx,
      };

      if (v.id && existingIds.has(v.id)) {
        keptIds.add(v.id);
        await admin
          .from("item_variants")
          .update(row)
          .eq("id", v.id)
          .eq("restaurant_id", restaurantId);
      } else {
        await admin.from("item_variants").insert({
          ...row,
          restaurant_id: restaurantId,
          menu_item_id: d.id,
        });
      }
    }

    const toDeleteIds = Array.from(existingIds).filter((id) => !keptIds.has(id));
    if (toDeleteIds.length > 0) {
      await admin
        .from("item_variants")
        .delete()
        .in("id", toDeleteIds)
        .eq("restaurant_id", restaurantId);
    }

    await admin
      .from("menu_item_add_ons")
      .delete()
      .eq("menu_item_id", d.id)
      .eq("restaurant_id", restaurantId);

    if (d.allowAddons && d.addOnIds.length > 0) {
      const { data: validAddons } = await admin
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
        await admin.from("menu_item_add_ons").insert(linkRows);
      }
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.item_updated",
      entityType: "menu_item",
      entityId: d.id,
      metadata: {
        inputName: d.name,
        categoryName: d.categoryName,
        basePrice: effectiveBasePrice,
      },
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
    const admin = createAdminSupabaseClient();

    const { error } = await admin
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
