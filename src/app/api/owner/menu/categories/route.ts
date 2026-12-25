import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { autoTranslateTriple } from "@/lib/i18n/autoTranslate";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required.").max(80),
  sortOrder: z.number().int().min(0).max(9999).optional().default(0),
});

const updateCategorySchema = z.object({
  id: z.string().uuid("Invalid category ID."),
  name: z.string().trim().min(1).max(80).optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
  isActive: z.boolean().optional(),
});

const deleteCategorySchema = z.object({
  id: z.string().uuid("Invalid category ID."),
});

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid category data." },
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
    const supabase = await createServerSupabaseClient();

    const { data, error } = await supabase
      .from("menu_categories")
      .insert({
        restaurant_id: restaurantId,
        name_en: translated.en,
        name_gu: translated.gu,
        name_hi: translated.hi,
        sort_order: d.sortOrder,
        is_active: true,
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
      action: "menu.category_created",
      entityType: "menu_category",
      entityId: data.id,
      metadata: { inputName: d.name, translated },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true, category: data }, { status: 201 });
  } catch (err) {
    console.error("Create category error:", err);
    return NextResponse.json(
      { error: "Failed to create category." },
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
    const parsed = updateCategorySchema.safeParse(body);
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
    if (d.sortOrder !== undefined) payload.sort_order = d.sortOrder;
    if (d.isActive !== undefined) payload.is_active = d.isActive;

    const { error } = await supabase
      .from("menu_categories")
      .update(payload)
      .eq("id", d.id)
      .eq("restaurant_id", restaurantId);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.category_updated",
      entityType: "menu_category",
      entityId: d.id,
      metadata: payload,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update category error:", err);
    return NextResponse.json(
      { error: "Failed to update category." },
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
    const parsed = deleteCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid category ID." }, { status: 400 });
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const supabase = await createServerSupabaseClient();

    const { error } = await supabase
      .from("menu_categories")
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
      action: "menu.category_deleted",
      entityType: "menu_category",
      entityId: parsed.data.id,
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete category error:", err);
    return NextResponse.json(
      { error: "Failed to delete category." },
      { status: 500 }
    );
  }
}
