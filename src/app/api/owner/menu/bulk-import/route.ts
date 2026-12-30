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
const MAX_ROWS_PER_UPLOAD = 250;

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
          error: `Maximum ${MAX_ROWS_PER_UPLOAD} dishes allowed per Excel upload. Please split into smaller files.`,
        },
        { status: 400 }
      );
    }

    // Optional row exclusion list (e.g. user removed sample rows in preview)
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

    const activeRows = parsedRows.filter((r) => !excludedSet.has(r.rowNumber));
    const validRows = activeRows.filter((r) => r.errors.length === 0);
    const errorRows = activeRows.filter((r) => r.errors.length > 0);

    // PREVIEW MODE: Return parsed rows & validation without saving to DB
    if (mode !== "commit") {
      return NextResponse.json({
        ok: true,
        sheetName: targetSheetName,
        totalRows: activeRows.length,
        validCount: validRows.length,
        errorCount: errorRows.length,
        rows: activeRows,
      });
    }

    if (validRows.length === 0) {
      return NextResponse.json(
        { error: "There are no valid rows to import. Please fix the highlighted errors." },
        { status: 400 }
      );
    }

    // COMMIT MODE: Save categories, dishes, variants & auto-attached extras
    const restaurantId = guard.auth.membership.restaurantId;
    const admin = createAdminSupabaseClient();

    const [existingCatsRes, autoAddonsRes] = await Promise.all([
      admin
        .from("menu_categories")
        .select("id, name_en, sort_order")
        .eq("restaurant_id", restaurantId),
      admin
        .from("add_ons")
        .select("id")
        .eq("restaurant_id", restaurantId)
        .eq("auto_attach", true),
    ]);

    const categoryMap = new Map<string, string>();
    let nextCatSort = ((existingCatsRes.data || []).length + 1) * 10;
    for (const c of existingCatsRes.data || []) {
      categoryMap.set(c.name_en.trim().toLowerCase(), c.id);
    }

    // 1. Create any missing categories first (translated once per unique category)
    const uniqueNewCategories: string[] = [];
    const seenNewCats = new Set<string>();
    for (const row of validRows) {
      const key = row.category.trim().toLowerCase();
      if (!categoryMap.has(key) && !seenNewCats.has(key)) {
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
      const existingEnId = categoryMap.get(tr.en.trim().toLowerCase());
      if (existingEnId) {
        categoryMap.set(catName.toLowerCase(), existingEnId);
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
      categoryMap.set(catName.toLowerCase(), createdCat.id);
      categoryMap.set(tr.en.trim().toLowerCase(), createdCat.id);
    }

    const autoAddonIds = (autoAddonsRes.data || []).map((a) => a.id);

    // 2. Insert dishes in clean small batches (keeps auto-translate reliable & fast)
    const createdDishes: Array<{
      id: string;
      nameEn: string;
      photoFileName: string | null;
    }> = [];
    const failedRows: Array<{ rowNumber: number; dishName: string; reason: string }> = [];

    await runInBatches(validRows, 5, async (row: ParsedExcelDishRow) => {
      try {
        const categoryId = categoryMap.get(row.category.trim().toLowerCase());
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

        createdDishes.push({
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
      action: "menu.bulk_imported",
      entityType: "menu_item",
      entityId: restaurantId,
      metadata: {
        importedCount: createdDishes.length,
        failedCount: failedRows.length,
        skippedInvalidCount: errorRows.length,
        newCategoriesCount: uniqueNewCategories.length,
      },
      ipAddress: getClientIpFromHeaders(request.headers),
    });

    return NextResponse.json(
      {
        ok: true,
        importedCount: createdDishes.length,
        failedCount: failedRows.length,
        skippedInvalidCount: errorRows.length,
        createdDishes,
        failedRows,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Bulk Excel import error:", err);
    return NextResponse.json(
      {
        error:
          "Could not read this Excel file. Please use the Misti Orders template (.xlsx).",
      },
      { status: 500 }
    );
  }
}
