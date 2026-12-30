import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";
import { autoTranslateTriple } from "@/lib/i18n/autoTranslate";
import {
  parseRawSheetRows,
  type ParsedExcelDishRow,
} from "@/lib/menu/excelParser";

const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ROWS_PER_UPLOAD = 300;

type SyncAction = "new" | "update" | "unchanged" | "error";

interface ExistingDishRecord {
  id: string;
  category_id: string;
  category_name: string;
  name_en: string;
  description_en: string | null;
  taste_tags: string[];
  base_price: number;
  dietary_type: string;
  image_url: string | null;
  is_available: boolean;
  allow_addons: boolean;
  allow_instructions: boolean;
  variants: Array<{ id: string; name_en: string; price: number }>;
}

interface PreviewRowWithSync extends ParsedExcelDishRow {
  syncAction: SyncAction;
  existingDishId: string | null;
}

function dishLookupKey(categoryName: string, dishName: string): string {
  return `${categoryName.trim().toLowerCase()}::${dishName.trim().toLowerCase()}`;
}

function variantSignature(
  variants: Array<{ name: string; price: number }>
): string {
  return variants
    .map((v) => `${v.name.trim().toLowerCase()}:${Number(v.price).toFixed(2)}`)
    .join("|");
}

function tagsSignature(tags: string[]): string {
  return [...new Set(tags.map((t) => t.trim().toLowerCase()))]
    .sort()
    .join(",");
}

function isRowUnchanged(
  row: ParsedExcelDishRow,
  existing: ExistingDishRecord
): boolean {
  if (row.dietaryType !== existing.dietary_type) return false;
  if ((row.description || "").trim() !== (existing.description_en || "").trim()) {
    return false;
  }
  if (row.allowAddons !== existing.allow_addons) return false;
  if (row.allowInstructions !== existing.allow_instructions) return false;
  if (row.isAvailable !== existing.is_available) return false;
  if (tagsSignature(row.tasteTags) !== tagsSignature(existing.taste_tags)) {
    return false;
  }
  // Only count Image URL as a change if user supplied a new URL different from current
  if (row.imageUrl && row.imageUrl !== (existing.image_url || "")) {
    return false;
  }

  const existingVars =
    existing.variants.length > 0
      ? existing.variants.map((v) => ({ name: v.name_en, price: v.price }))
      : [{ name: "Regular", price: existing.base_price }];

  if (variantSignature(row.variants) !== variantSignature(existingVars)) {
    return false;
  }

  return true;
}

async function runInBatches<T, R>(
  items: T[],
  batchSize: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map(fn));
    results.push(...chunkResults);
  }
  return results;
}

export async function POST(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const formData = await request.formData();
    const mode = String(formData.get("mode") || "preview");
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please select an Excel (.xlsx) or CSV file." },
        { status: 400 }
      );
    }

    if (file.size <= 0 || file.size > MAX_EXCEL_BYTES) {
      return NextResponse.json(
        { error: "Excel file must be smaller than 5 MB." },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const targetSheetName =
      workbook.SheetNames.find((s) => s.toLowerCase() === "menu_items") ||
      workbook.SheetNames.find((s) => s.toLowerCase().includes("menu")) ||
      workbook.SheetNames[0];

    if (!targetSheetName) {
      return NextResponse.json(
        { error: "No sheet found inside this Excel file." },
        { status: 400 }
      );
    }

    const sheet = workbook.Sheets[targetSheetName];
    const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });

    const parsedRows = parseRawSheetRows(rawRows);
    if (parsedRows.length === 0) {
      return NextResponse.json(
        {
          error:
            "No dish rows found. Please fill dishes in the Menu_Items sheet and try again.",
        },
        { status: 400 }
      );
    }

    if (parsedRows.length > MAX_ROWS_PER_UPLOAD) {
      return NextResponse.json(
        {
          error: `Maximum ${MAX_ROWS_PER_UPLOAD} dishes allowed per Excel upload.`,
        },
        { status: 400 }
      );
    }

    const excludedRaw = formData.get("excludedRowNumbers");
    const excludedSet = new Set<number>();
    if (typeof excludedRaw === "string" && excludedRaw.trim()) {
      try {
        const arr = JSON.parse(excludedRaw);
        if (Array.isArray(arr)) {
          for (const n of arr) {
            if (typeof n === "number") excludedSet.add(n);
          }
        }
      } catch {
        // ignore invalid JSON
      }
    }

    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    // Load existing categories, dishes & variants so we NEVER create duplicates
    const [existingCatsRes, existingItemsRes, existingVarsRes, autoAddonsRes] =
      await Promise.all([
        admin
          .from("menu_categories")
          .select("id, name_en, sort_order")
          .eq("restaurant_id", restaurantId),
        admin
          .from("menu_items")
          .select(
            "id, category_id, name_en, description_en, taste_tags, base_price, dietary_type, image_url, is_available, allow_addons, allow_instructions"
          )
          .eq("restaurant_id", restaurantId),
        admin
          .from("item_variants")
          .select("id, menu_item_id, name_en, price, sort_order")
          .eq("restaurant_id", restaurantId)
          .order("sort_order", { ascending: true }),
        admin
          .from("add_ons")
          .select("id")
          .eq("restaurant_id", restaurantId)
          .eq("auto_attach", true),
      ]);

    const catNameById = new Map<string, string>();
    const categoryIdByName = new Map<string, string>();
    let nextCatSort = ((existingCatsRes.data || []).length + 1) * 10;
    for (const c of existingCatsRes.data || []) {
      catNameById.set(c.id, c.name_en);
      categoryIdByName.set(c.name_en.trim().toLowerCase(), c.id);
    }

    const varsByItemId = new Map<
      string,
      Array<{ id: string; name_en: string; price: number }>
    >();
    for (const v of existingVarsRes.data || []) {
      const list = varsByItemId.get(v.menu_item_id) || [];
      list.push({
        id: v.id,
        name_en: v.name_en,
        price: Number(v.price) || 0,
      });
      varsByItemId.set(v.menu_item_id, list);
    }

    const existingDishByKey = new Map<string, ExistingDishRecord>();
    for (const item of existingItemsRes.data || []) {
      const catName = catNameById.get(item.category_id) || "";
      const record: ExistingDishRecord = {
        id: item.id,
        category_id: item.category_id,
        category_name: catName,
        name_en: item.name_en,
        description_en: item.description_en,
        taste_tags: Array.isArray(item.taste_tags) ? item.taste_tags : [],
        base_price: Number(item.base_price) || 0,
        dietary_type: item.dietary_type,
        image_url: item.image_url,
        is_available: item.is_available,
        allow_addons: item.allow_addons ?? true,
        allow_instructions: item.allow_instructions ?? true,
        variants: varsByItemId.get(item.id) || [],
      };
      existingDishByKey.set(dishLookupKey(catName, item.name_en), record);
    }

    // Classify every row (New vs Update vs Already Saved vs Error / In-file Duplicate)
    const activeRows = parsedRows.filter((r) => !excludedSet.has(r.rowNumber));
    const seenInFile = new Set<string>();
    const classifiedRows: PreviewRowWithSync[] = activeRows.map((row) => {
      const errors = [...row.errors];
      const key =
        row.category && row.dishName
          ? dishLookupKey(row.category, row.dishName)
          : "";

      if (key) {
        if (seenInFile.has(key)) {
          errors.push("Duplicate dish in this Excel file (same Category & Dish Name).");
        } else {
          seenInFile.add(key);
        }
      }

      if (errors.length > 0) {
        return {
          ...row,
          errors,
          syncAction: "error" as const,
          existingDishId: null,
        };
      }

      const existing = existingDishByKey.get(key);
      if (!existing) {
        return {
          ...row,
          errors,
          syncAction: "new" as const,
          existingDishId: null,
        };
      }

      if (isRowUnchanged(row, existing)) {
        return {
          ...row,
          errors,
          syncAction: "unchanged" as const,
          existingDishId: existing.id,
        };
      }

      return {
        ...row,
        errors,
        syncAction: "update" as const,
        existingDishId: existing.id,
      };
    });

    const newRows = classifiedRows.filter((r) => r.syncAction === "new");
    const updateRows = classifiedRows.filter((r) => r.syncAction === "update");
    const unchangedRows = classifiedRows.filter((r) => r.syncAction === "unchanged");
    const errorRows = classifiedRows.filter((r) => r.syncAction === "error");

    // PREVIEW MODE
    if (mode !== "commit") {
      return NextResponse.json({
        ok: true,
        sheetName: targetSheetName,
        totalRows: classifiedRows.length,
        newCount: newRows.length,
        updateCount: updateRows.length,
        unchangedCount: unchangedRows.length,
        errorCount: errorRows.length,
        rows: classifiedRows,
      });
    }

    const rowsToSync = [...newRows, ...updateRows];
    if (rowsToSync.length === 0) {
      return NextResponse.json(
        {
          ok: true,
          insertedCount: 0,
          updatedCount: 0,
          unchangedCount: unchangedRows.length,
          failedCount: 0,
          createdDishes: unchangedRows
            .filter((r) => r.existingDishId && r.photoFileName)
            .map((r) => ({
              id: r.existingDishId as string,
              nameEn: r.dishName,
              photoFileName: r.photoFileName,
            })),
          failedRows: [],
        },
        { status: 200 }
      );
    }

    // 1. Create any missing categories needed for new rows
    const uniqueNewCategories: string[] = [];
    const seenNewCats = new Set<string>();
    for (const row of rowsToSync) {
      const key = row.category.trim().toLowerCase();
      if (!categoryIdByName.has(key) && !seenNewCats.has(key)) {
        seenNewCats.add(key);
        uniqueNewCategories.push(row.category.trim());
      }
    }

    for (const catName of uniqueNewCategories) {
      const tr = (await autoTranslateTriple(catName)) || {
        en: catName,
        gu: catName,
        hi: catName,
      };
      const existingEnId = categoryIdByName.get(tr.en.trim().toLowerCase());
      if (existingEnId) {
        categoryIdByName.set(catName.toLowerCase(), existingEnId);
        continue;
      }

      const { data: createdCat, error: catErr } = await admin
        .from("menu_categories")
        .insert({
          restaurant_id: restaurantId,
          name_en: tr.en,
          name_gu: tr.gu,
          name_hi: tr.hi,
          sort_order: nextCatSort,
          is_active: true,
        })
        .select("id")
        .single();

      if (catErr || !createdCat) {
        return NextResponse.json(
          { error: `Could not create category "${catName}": ${catErr?.message}` },
          { status: 500 }
        );
      }

      nextCatSort += 10;
      categoryIdByName.set(catName.toLowerCase(), createdCat.id);
      categoryIdByName.set(tr.en.trim().toLowerCase(), createdCat.id);
    }

    const autoAddonIds = (autoAddonsRes.data || []).map((a) => a.id);

    let insertedCount = 0;
    let updatedCount = 0;
    const syncedDishes: Array<{
      id: string;
      nameEn: string;
      photoFileName: string | null;
    }> = [];
    const failedRows: Array<{ rowNumber: number; dishName: string; reason: string }> =
      [];

    // Keep photo hints for unchanged dishes too so Step 3 bulk photo upload works for all
    for (const u of unchangedRows) {
      if (u.existingDishId && u.photoFileName) {
        syncedDishes.push({
          id: u.existingDishId,
          nameEn: u.dishName,
          photoFileName: u.photoFileName,
        });
      }
    }

    // 2. Insert NEW dishes & Update CHANGED dishes in small safe batches
    await runInBatches(rowsToSync, 5, async (row: PreviewRowWithSync) => {
      try {
        const categoryId = categoryIdByName.get(row.category.trim().toLowerCase());
        if (!categoryId) {
          failedRows.push({
            rowNumber: row.rowNumber,
            dishName: row.dishName,
            reason: "Category lookup failed.",
          });
          return;
        }

        const [nameTr, descTr, variantTrList] = await Promise.all([
          autoTranslateTriple(row.dishName),
          autoTranslateTriple(row.description),
          Promise.all(row.variants.map((v) => autoTranslateTriple(v.name))),
        ]);

        const finalName = nameTr || {
          en: row.dishName,
          gu: row.dishName,
          hi: row.dishName,
        };

        if (row.syncAction === "update" && row.existingDishId) {
          const existing = existingDishByKey.get(
            dishLookupKey(row.category, row.dishName)
          );

          // Keep previously uploaded photo safe if Excel Image URL cell is blank
          const nextImageUrl = row.imageUrl || existing?.image_url || null;

          const { error: updErr } = await admin
            .from("menu_items")
            .update({
              description_en: descTr?.en || null,
              description_gu: descTr?.gu || null,
              description_hi: descTr?.hi || null,
              taste_tags: row.tasteTags,
              base_price: row.basePrice,
              dietary_type: row.dietaryType,
              image_url: nextImageUrl,
              is_available: row.isAvailable,
              allow_addons: row.allowAddons,
              allow_instructions: row.allowInstructions,
            })
            .eq("id", row.existingDishId)
            .eq("restaurant_id", restaurantId);

          if (updErr) {
            failedRows.push({
              rowNumber: row.rowNumber,
              dishName: row.dishName,
              reason: updErr.message,
            });
            return;
          }

          // Sync variants in-place by matching name to preserve variant IDs
          const existingVars = existing?.variants || [];
          const keptIds = new Set<string>();

          for (let idx = 0; idx < row.variants.length; idx++) {
            const v = row.variants[idx];
            const vTr = variantTrList[idx] || {
              en: v.name,
              gu: v.name,
              hi: v.name,
            };
            const matchedVar = existingVars.find(
              (ev) =>
                !keptIds.has(ev.id) &&
                ev.name_en.trim().toLowerCase() === v.name.trim().toLowerCase()
            );

            if (matchedVar) {
              keptIds.add(matchedVar.id);
              await admin
                .from("item_variants")
                .update({
                  name_en: vTr.en,
                  name_gu: vTr.gu,
                  name_hi: vTr.hi,
                  price: v.price,
                  is_default: idx === 0,
                  sort_order: idx,
                })
                .eq("id", matchedVar.id)
                .eq("restaurant_id", restaurantId);
            } else {
              await admin.from("item_variants").insert({
                restaurant_id: restaurantId,
                menu_item_id: row.existingDishId,
                name_en: vTr.en,
                name_gu: vTr.gu,
                name_hi: vTr.hi,
                price: v.price,
                is_default: idx === 0,
                is_available: true,
                sort_order: idx,
              });
            }
          }

          const toDeleteIds = existingVars
            .filter((ev) => !keptIds.has(ev.id))
            .map((ev) => ev.id);
          if (toDeleteIds.length > 0) {
            await admin
              .from("item_variants")
              .delete()
              .in("id", toDeleteIds)
              .eq("restaurant_id", restaurantId);
          }

          // Sync extras only if allowAddons flipped
          if (existing && existing.allow_addons !== row.allowAddons) {
            if (!row.allowAddons) {
              await admin
                .from("menu_item_add_ons")
                .delete()
                .eq("menu_item_id", row.existingDishId)
                .eq("restaurant_id", restaurantId);
            } else if (autoAddonIds.length > 0) {
              const links = autoAddonIds.map((addOnId) => ({
                restaurant_id: restaurantId,
                menu_item_id: row.existingDishId as string,
                add_on_id: addOnId,
              }));
              await admin
                .from("menu_item_add_ons")
                .upsert(links, { onConflict: "menu_item_id,add_on_id" });
            }
          }

          updatedCount += 1;
          syncedDishes.push({
            id: row.existingDishId,
            nameEn: existing?.name_en || finalName.en,
            photoFileName: row.photoFileName,
          });
          return;
        }

        // INSERT NEW DISH
        const { data: item, error: itemErr } = await admin
          .from("menu_items")
          .insert({
            restaurant_id: restaurantId,
            category_id: categoryId,
            name_en: finalName.en,
            name_gu: finalName.gu,
            name_hi: finalName.hi,
            description_en: descTr?.en || null,
            description_gu: descTr?.gu || null,
            description_hi: descTr?.hi || null,
            portion_label: null,
            taste_tags: row.tasteTags,
            base_price: row.basePrice,
            dietary_type: row.dietaryType,
            image_url: row.imageUrl,
            is_available: row.isAvailable,
            allow_addons: row.allowAddons,
            allow_instructions: row.allowInstructions,
            is_active: true,
            sort_order: 0,
          })
          .select("id, name_en")
          .single();

        if (itemErr || !item) {
          failedRows.push({
            rowNumber: row.rowNumber,
            dishName: row.dishName,
            reason: itemErr?.message || "Insert failed.",
          });
          return;
        }

        if (row.variants.length > 0) {
          const variantRows = row.variants.map((v, idx) => {
            const vTr = variantTrList[idx] || {
              en: v.name,
              gu: v.name,
              hi: v.name,
            };
            return {
              restaurant_id: restaurantId,
              menu_item_id: item.id,
              name_en: vTr.en,
              name_gu: vTr.gu,
              name_hi: vTr.hi,
              price: v.price,
              is_default: idx === 0,
              is_available: true,
              sort_order: idx,
            };
          });
          await admin.from("item_variants").insert(variantRows);
        }

        if (row.allowAddons && autoAddonIds.length > 0) {
          const links = autoAddonIds.map((addOnId) => ({
            restaurant_id: restaurantId,
            menu_item_id: item.id,
            add_on_id: addOnId,
          }));
          await admin.from("menu_item_add_ons").insert(links);
        }

        insertedCount += 1;
        syncedDishes.push({
          id: item.id,
          nameEn: item.name_en,
          photoFileName: row.photoFileName,
        });
      } catch (e) {
        failedRows.push({
          rowNumber: row.rowNumber,
          dishName: row.dishName,
          reason: e instanceof Error ? e.message : "Unexpected row error.",
        });
      }
    });

    await writeAuditLog({
      restaurantId,
      actorId: guard.auth.userId,
      actorRole: "owner",
      action: "menu.bulk_synced",
      entityType: "menu_item",
      entityId: restaurantId,
      metadata: {
        insertedCount,
        updatedCount,
        unchangedCount: unchangedRows.length,
        failedCount: failedRows.length,
        skippedErrorCount: errorRows.length,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      {
        ok: true,
        insertedCount,
        updatedCount,
        unchangedCount: unchangedRows.length,
        failedCount: failedRows.length,
        createdDishes: syncedDishes,
        failedRows,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Bulk Excel sync error:", err);
    return NextResponse.json(
      {
        error:
          "Could not read this Excel file. Please use the Misti Orders Excel (.xlsx).",
      },
      { status: 500 }
    );
  }
}
