import { DISH_TASTE_TAGS, type DietaryType } from "@/types/menu";

export interface ParsedVariantSpec {
  name: string;
  price: number;
  isDefault: boolean;
}

export interface ParsedExcelDishRow {
  rowNumber: number;
  category: string;
  dishName: string;
  dietaryType: DietaryType;
  variants: ParsedVariantSpec[];
  basePrice: number;
  tasteTags: string[];
  description: string | null;
  allowAddons: boolean;
  allowInstructions: boolean;
  isAvailable: boolean;
  photoFileName: string | null;
  imageUrl: string | null;
  errors: string[];
}

const TASTE_TAG_LOOKUP = new Map<string, string>();
for (const tag of DISH_TASTE_TAGS) {
  TASTE_TAG_LOOKUP.set(tag.value.toLowerCase(), tag.value);
  TASTE_TAG_LOOKUP.set(tag.label.toLowerCase(), tag.value);
}
TASTE_TAG_LOOKUP.set("jain", "jain");
TASTE_TAG_LOOKUP.set("sour", "tangy");
TASTE_TAG_LOOKUP.set("tangy", "tangy");
TASTE_TAG_LOOKUP.set("savory", "salty");
TASTE_TAG_LOOKUP.set("salty", "salty");
TASTE_TAG_LOOKUP.set("medium", "medium_spicy");

export function normalizeHeaderKey(raw: string): string {
  return raw.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function parseDietary(raw: string): DietaryType | null {
  const s = raw.trim().toLowerCase().replace(/[\s_-]+/g, "");
  if (!s || s === "veg" || s === "v" || s === "vegetarian") return "veg";
  if (s === "nonveg" || s === "nv" || s === "nonvegetarian") return "non_veg";
  if (s === "egg" || s === "eggetarian") return "egg";
  return null;
}

function parseYesNo(raw: string, fallback: boolean): boolean {
  const s = raw.trim().toLowerCase();
  if (!s) return fallback;
  if (["yes", "y", "true", "1", "on"].includes(s)) return true;
  if (["no", "n", "false", "0", "off"].includes(s)) return false;
  return fallback;
}

function parseTasteTags(raw: string): string[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[,|/;]+/)
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean);

  const matched = new Set<string>();
  for (const part of parts) {
    const exact = TASTE_TAG_LOOKUP.get(part);
    if (exact) {
      matched.add(exact);
      continue;
    }
    for (const tag of DISH_TASTE_TAGS) {
      if (tag.label.toLowerCase().includes(part) || tag.value.includes(part)) {
        matched.add(tag.value);
        break;
      }
    }
  }
  return Array.from(matched);
}

/**
 * Supports:
 * - Single price: "180" or "₹180"
 * - Multiple sizes/units: "Half:160 | Full:260", "200 ml:90 | 400 ml:160", "250 g - 120, 500 g - 220"
 */
export function parseQuantityAndPrices(raw: string): {
  variants: ParsedVariantSpec[];
  error?: string;
} {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { variants: [], error: "Quantity & Price is required." };
  }

  // Pure single number like "180" or "₹ 180.50"
  const singleNumMatch = cleaned.match(/^[₹$€£]?\s*(\d+(?:\.\d+)?)$/);
  if (singleNumMatch) {
    const price = Number(singleNumMatch[1]);
    if (!Number.isFinite(price) || price < 0) {
      return { variants: [], error: `Invalid price "${cleaned}".` };
    }
    return {
      variants: [{ name: "Regular", price, isDefault: true }],
    };
  }

  const segments = cleaned
    .split(/[|,\n;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const variants: ParsedVariantSpec[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    // Match "Label : 160", "Label = 160", "Label - ₹160"
    const m = seg.match(/^(.+?)\s*[:=-]\s*[₹$€£]?\s*(\d+(?:\.\d+)?)$/);
    if (!m) {
      return {
        variants: [],
        error: `Invalid format "${seg}". Use e.g. "Half:160 | Full:260" or "200 ml:90" or "180".`,
      };
    }
    const label = m[1].trim();
    const price = Number(m[2]);
    if (!label || !Number.isFinite(price) || price < 0) {
      return {
        variants: [],
        error: `Invalid quantity/price in "${seg}".`,
      };
    }
    variants.push({
      name: label,
      price,
      isDefault: i === 0,
    });
  }

  if (variants.length === 0) {
    return { variants: [], error: "At least one Quantity & Price is required." };
  }

  return { variants };
}

function getField(
  normalizedRow: Record<string, string>,
  aliases: string[]
): string {
  for (const alias of aliases) {
    if (normalizedRow[alias] !== undefined && normalizedRow[alias] !== "") {
      return normalizedRow[alias];
    }
  }
  return "";
}

export function parseRawSheetRows(
  rawRows: Array<Record<string, unknown>>
): ParsedExcelDishRow[] {
  const results: ParsedExcelDishRow[] = [];

  for (let idx = 0; idx < rawRows.length; idx++) {
    const rawObj = rawRows[idx];
    const normalizedRow: Record<string, string> = {};

    for (const [k, v] of Object.entries(rawObj)) {
      const key = normalizeHeaderKey(k);
      if (!key) continue;
      normalizedRow[key] = v === null || v === undefined ? "" : String(v).trim();
    }

    // Skip completely empty rows
    const hasAnyValue = Object.values(normalizedRow).some((v) => v !== "");
    if (!hasAnyValue) continue;

    const rowNumber = idx + 2; // Excel row 1 is header
    const errors: string[] = [];

    const category = getField(normalizedRow, [
      "category",
      "menucategory",
      "cat",
    ]);
    const dishName = getField(normalizedRow, [
      "dishname",
      "itemname",
      "dish",
      "name",
      "item",
    ]);
    const foodTypeRaw = getField(normalizedRow, [
      "foodtype",
      "dietary",
      "dietarytype",
      "type",
      "vegnonveg",
    ]);
    const qtyPriceRaw = getField(normalizedRow, [
      "quantityprice",
      "quantityandprice",
      "price",
      "rate",
      "variants",
      "sizeprice",
    ]);
    const tasteTagsRaw = getField(normalizedRow, [
      "tastetags",
      "tags",
      "taste",
      "style",
    ]);
    const description = getField(normalizedRow, [
      "description",
      "desc",
      "shortdescription",
    ]);
    const allowAddonsRaw = getField(normalizedRow, [
      "allowextras",
      "extras",
      "addons",
      "allowaddons",
    ]);
    const allowNoteRaw = getField(normalizedRow, [
      "customernote",
      "cookingnote",
      "instructions",
      "allowinstructions",
    ]);
    const inStockRaw = getField(normalizedRow, [
      "instock",
      "available",
      "status",
    ]);
    const photoFileName = getField(normalizedRow, [
      "photofilename",
      "imagename",
      "photofile",
      "filename",
    ]);
    const imageUrlRaw = getField(normalizedRow, [
      "imageurl",
      "photourl",
      "image",
    ]);

    if (!category) errors.push("Missing Category.");
    if (!dishName) errors.push("Missing Dish Name.");

    const dietary = parseDietary(foodTypeRaw);
    if (!dietary) {
      errors.push(`Invalid Food Type "${foodTypeRaw}" (use Veg, Non-Veg, or Egg).`);
    }

    const parsedPrices = parseQuantityAndPrices(qtyPriceRaw);
    if (parsedPrices.error) {
      errors.push(parsedPrices.error);
    }

    let safeImageUrl: string | null = null;
    if (imageUrlRaw) {
      if (/^https?:\/\/.+/i.test(imageUrlRaw)) {
        safeImageUrl = imageUrlRaw;
      } else {
        errors.push("Image URL must start with http:// or https://");
      }
    }

    const basePrice =
      parsedPrices.variants.length > 0
        ? Math.min(...parsedPrices.variants.map((v) => v.price))
        : 0;

    results.push({
      rowNumber,
      category,
      dishName,
      dietaryType: dietary || "veg",
      variants: parsedPrices.variants,
      basePrice,
      tasteTags: parseTasteTags(tasteTagsRaw),
      description: description || null,
      allowAddons: parseYesNo(allowAddonsRaw, true),
      allowInstructions: parseYesNo(allowNoteRaw, true),
      isAvailable: parseYesNo(inStockRaw, true),
      photoFileName: photoFileName || null,
      imageUrl: safeImageUrl,
      errors,
    });
  }

  return results;
}

export function normalizeMatchKey(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]/g, "");
}
