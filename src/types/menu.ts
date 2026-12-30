export type DietaryType = "veg" | "non_veg" | "egg";

export interface TasteTagOption {
  value: string;
  label: string;
  group: "temp" | "taste" | "style";
}

export const DISH_TASTE_TAGS: TasteTagOption[] = [
  { value: "hot", label: "Hot", group: "temp" },
  { value: "cold", label: "Cold", group: "temp" },
  { value: "spicy", label: "Spicy", group: "taste" },
  { value: "medium_spicy", label: "Medium Spicy", group: "taste" },
  { value: "mild", label: "Mild", group: "taste" },
  { value: "sweet", label: "Sweet", group: "taste" },
  { value: "tangy", label: "Tangy / Sour", group: "taste" },
  { value: "salty", label: "Savory / Salty", group: "taste" },
  { value: "crispy", label: "Crispy", group: "style" },
  { value: "cheesy", label: "Cheesy", group: "style" },
  { value: "creamy", label: "Creamy", group: "style" },
  { value: "healthy", label: "Healthy", group: "style" },
  { value: "jain", label: "Jain Friendly", group: "style" },
  { value: "bestseller", label: "Bestseller", group: "style" },
];

export const TASTE_TAG_LABELS: Record<string, string> = Object.fromEntries(
  DISH_TASTE_TAGS.map((t) => [t.value, t.label])
);

export interface MenuCategoryItem {
  id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  sort_order: number;
  is_active: boolean;
}

export interface MenuVariantItem {
  id: string;
  menu_item_id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  price: number;
  is_default: boolean;
  is_available: boolean;
  sort_order: number;
}

export interface MenuAddOnItem {
  id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  portion_label: string | null;
  price: number;
  is_available: boolean;
  auto_attach: boolean;
}

export interface MenuDishItem {
  id: string;
  category_id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  description_en: string | null;
  description_gu: string | null;
  description_hi: string | null;
  portion_label: string | null;
  taste_tags: string[];
  base_price: number;
  dietary_type: DietaryType;
  image_url: string | null;
  is_available: boolean;
  is_active: boolean;
  allow_addons: boolean;
  allow_instructions: boolean;
  sort_order: number;
  variants: MenuVariantItem[];
  addOnIds: string[];
}
