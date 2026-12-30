import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireRestaurantRoleApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { WORLDWIDE_DISHES } from "@/lib/catalog/worldwideMenu";
import { TASTE_TAG_LABELS } from "@/types/menu";

function formatDietaryLabel(type: string): string {
  if (type === "non_veg") return "Non-Veg";
  if (type === "egg") return "Egg";
  return "Veg";
}

export async function GET(request: Request) {
  const guard = await requireRestaurantRoleApi(["owner"]);
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { searchParams } = new URL(request.url);
  const forceSample = searchParams.get("mode") === "sample";
  const restaurantId = guard.auth.membership.restaurantId;
  const restaurantSlug = guard.auth.membership.restaurant.slug || "misti-orders";

  const sampleRows = [
    {
      Category: "Punjabi",
      "Dish Name": "Paneer Tikka Masala",
      "Food Type": "Veg",
      "Quantity & Price": "Half:160 | Full:260",
      "Taste Tags": "Hot, Spicy, Bestseller",
      Description: "Char-grilled paneer cubes in rich spiced tomato gravy",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "paneer-tikka-masala.jpg",
      "Image URL": "",
    },
    {
      Category: "Soups",
      "Dish Name": "Manchow Soup",
      "Food Type": "Veg",
      "Quantity & Price": "200 ml:90 | 400 ml:160",
      "Taste Tags": "Hot, Spicy",
      Description: "Classic Indo-Chinese soup topped with crispy noodles",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "manchow-soup.jpg",
      "Image URL": "",
    },
    {
      Category: "Noodles & Fried Rice",
      "Dish Name": "Veg Hakka Noodles",
      "Food Type": "Veg",
      "Quantity & Price": "Half:120 | Full:200",
      "Taste Tags": "Hot, Medium Spicy",
      Description: "Wok-tossed noodles with crunchy fresh vegetables",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "veg-hakka-noodles.jpg",
      "Image URL": "",
    },
    {
      Category: "Coffee & Espresso",
      "Dish Name": "Classic Cold Coffee",
      "Food Type": "Veg",
      "Quantity & Price": "300 ml:130",
      "Taste Tags": "Cold, Sweet, Creamy",
      Description: "Chilled espresso blended with milk and ice cream",
      "Allow Extras": "No",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "classic-cold-coffee.jpg",
      "Image URL": "",
    },
  ];

  let menuSheetRows = sampleRows;
  let isExportedLiveMenu = false;

  if (!forceSample) {
    const admin = createAdminSupabaseClient();
    const [catsRes, itemsRes, varsRes] = await Promise.all([
      admin
        .from("menu_categories")
        .select("id, name_en")
        .eq("restaurant_id", restaurantId),
      admin
        .from("menu_items")
        .select(
          "id, category_id, name_en, description_en, taste_tags, base_price, dietary_type, image_url, is_available, allow_addons, allow_instructions"
        )
        .eq("restaurant_id", restaurantId)
        .order("created_at", { ascending: true }),
      admin
        .from("item_variants")
        .select("menu_item_id, name_en, price, sort_order")
        .eq("restaurant_id", restaurantId)
        .order("sort_order", { ascending: true }),
    ]);

    const existingItems = itemsRes.data || [];
    if (existingItems.length > 0) {
      isExportedLiveMenu = true;
      const catNameMap = new Map(
        (catsRes.data || []).map((c) => [c.id, c.name_en])
      );
      const varsByItem = new Map<string, Array<{ name_en: string; price: number }>>();
      for (const v of varsRes.data || []) {
        const list = varsByItem.get(v.menu_item_id) || [];
        list.push({ name_en: v.name_en, price: Number(v.price) || 0 });
        varsByItem.set(v.menu_item_id, list);
      }

      menuSheetRows = existingItems.map((item) => {
        const itemVars = varsByItem.get(item.id) || [];
        const qtyPriceStr =
          itemVars.length > 0
            ? itemVars.map((v) => `${v.name_en}:${v.price}`).join(" | ")
            : String(Number(item.base_price) || 0);

        const tagsArr = Array.isArray(item.taste_tags) ? item.taste_tags : [];
        const tagsStr = tagsArr
          .map((t: string) => TASTE_TAG_LABELS[t] || t)
          .join(", ");

        return {
          Category: catNameMap.get(item.category_id) || "Menu",
          "Dish Name": item.name_en,
          "Food Type": formatDietaryLabel(item.dietary_type),
          "Quantity & Price": qtyPriceStr,
          "Taste Tags": tagsStr,
          Description: item.description_en || "",
          "Allow Extras": item.allow_addons === false ? "No" : "Yes",
          "Customer Note": item.allow_instructions === false ? "No" : "Yes",
          "In Stock": item.is_available === false ? "No" : "Yes",
          "Photo File Name": "",
          "Image URL": item.image_url || "",
        };
      });
    }
  }

  // Sheet 2: Full Worldwide Dishes Catalog (exact same columns so owners can copy-paste rows directly!)
  const catalogRows = [...WORLDWIDE_DISHES]
    .sort((a, b) =>
      a.category === b.category
        ? a.name.localeCompare(b.name)
        : a.category.localeCompare(b.category)
    )
    .map((d) => ({
      Category: d.category,
      "Dish Name": d.name,
      "Food Type": formatDietaryLabel(d.dietary),
      "Quantity & Price": "",
      "Taste Tags": "",
      Description: "",
      "Allow Extras": "Yes",
      "Customer Note": "Yes",
      "In Stock": "Yes",
      "Photo File Name": "",
      "Image URL": "",
    }));

  // Sheet 3: Clear Instructions Guide
  const guideRows = [
    {
      Column: "FAST COPY-PASTE TIP",
      Rule: "Open the 'Worldwide_Dishes_Catalog' tab (160+ dishes sorted by Category). Select any rows you want, Copy (Ctrl+C), Paste (Ctrl+V) into 'Menu_Items', enter your 'Quantity & Price', and upload!",
      Example: "Copy Burgers / Pizza / Soups rows directly",
    },
    {
      Column: "SMART SYNC (NO DUPLICATES)",
      Rule: "Next time you want to add new dishes or change prices, just add new rows at the bottom of your saved Excel and re-upload! Existing dishes are NEVER duplicated — unchanged dishes stay untouched (photos stay safe), changed dishes update, and new rows get added.",
      Example: "Keep 1 master Excel file for your cafe",
    },
    {
      Column: "Category *",
      Rule: "Required. Write or copy any category like Punjabi, Soups, Pizza, Burgers, Coffee. Auto-created if new.",
      Example: "Burgers",
    },
    {
      Column: "Dish Name *",
      Rule: "Required. Dish name in English (auto-translates to Gujarati & Hindi for QR customers).",
      Example: "Paneer Makhani Burger",
    },
    {
      Column: "Food Type *",
      Rule: "Required. Use exactly: Veg, Non-Veg, or Egg.",
      Example: "Veg",
    },
    {
      Column: "Quantity & Price *",
      Rule: "Required. Single price: 150 | Half & Full: Half:140 | Full:240 | Volume/Weight: 200 ml:90 | 400 ml:160 or 250 g:120 | 500 g:220 or 6 pcs:110",
      Example: "Half:160 | Full:260",
    },
    {
      Column: "Taste Tags",
      Rule: "Optional (comma separated). Allowed: Hot, Cold, Spicy, Medium Spicy, Mild, Sweet, Tangy, Salty, Crispy, Cheesy, Creamy, Healthy, Jain, Bestseller",
      Example: "Hot, Spicy, Bestseller",
    },
    {
      Column: "Description",
      Rule: "Optional short description shown to customers on QR menu.",
      Example: "Freshly cooked with house spices",
    },
    {
      Column: "Allow Extras",
      Rule: "Optional (Yes or No, default Yes). If Yes, your restaurant's saved Extras auto-attach.",
      Example: "Yes",
    },
    {
      Column: "Customer Note",
      Rule: "Optional (Yes or No, default Yes). Lets customer type cooking instructions.",
      Example: "Yes",
    },
    {
      Column: "In Stock",
      Rule: "Optional (Yes or No, default Yes). Set No to keep dish hidden/out of stock initially.",
      Example: "Yes",
    },
    {
      Column: "Photo File Name",
      Rule: "Optional. File name (e.g. paneer-tikka.jpg) to auto-match when uploading multiple photos in Step 3.",
      Example: "paneer-tikka.jpg",
    },
    {
      Column: "Image URL",
      Rule: "Optional. Direct https:// link if photo is already online. Leave blank to keep existing uploaded photo or add later.",
      Example: "https://...",
    },
  ];

  const menuCols = [
    { wch: 24 }, // Category
    { wch: 28 }, // Dish Name
    { wch: 12 }, // Food Type
    { wch: 26 }, // Quantity & Price
    { wch: 26 }, // Taste Tags
    { wch: 42 }, // Description
    { wch: 13 }, // Allow Extras
    { wch: 14 }, // Customer Note
    { wch: 10 }, // In Stock
    { wch: 24 }, // Photo File Name
    { wch: 24 }, // Image URL
  ];

  const wb = XLSX.utils.book_new();

  const itemsSheet = XLSX.utils.json_to_sheet(menuSheetRows);
  itemsSheet["!cols"] = menuCols;
  XLSX.utils.book_append_sheet(wb, itemsSheet, "Menu_Items");

  const catalogSheet = XLSX.utils.json_to_sheet(catalogRows);
  catalogSheet["!cols"] = menuCols;
  XLSX.utils.book_append_sheet(wb, catalogSheet, "Worldwide_Dishes_Catalog");

  const guideSheet = XLSX.utils.json_to_sheet(guideRows);
  guideSheet["!cols"] = [{ wch: 24 }, { wch: 80 }, { wch: 28 }];
  XLSX.utils.book_append_sheet(wb, guideSheet, "How_To_Fill");

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  const filename = isExportedLiveMenu
    ? `${restaurantSlug}-menu.xlsx`
    : "Misti-Orders-Menu-Template.xlsx";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
