export type DietaryType = "veg" | "non_veg" | "egg";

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
