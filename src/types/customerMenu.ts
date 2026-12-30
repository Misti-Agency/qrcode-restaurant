import type { DietaryType } from "@/types/menu";
import type { SecurityMode } from "@/types/database";

export interface CustomerRestaurantInfo {
  id: string;
  name: string;
  slug: string;
  phone: string | null;
  address: string | null;
  primaryColor: string;
  secondaryColor: string;
  logoUrl: string | null;
  welcomeEn: string;
  welcomeGu: string | null;
  welcomeHi: string | null;
  currencySymbol: string;
  gstEnabled: boolean;
  taxPercent: number;
  serviceChargePercent: number;
  defaultLanguage: string;
  securityMode: SecurityMode;
  waiterCallEnabled: boolean;
  orderNotesEnabled: boolean;
  payFirstEnabled: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
}

export interface CustomerTableInfo {
  id: string;
  tableNumber: string;
  displayName: string | null;
  zone: string;
  qrToken: string;
}

export interface CustomerCategory {
  id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
}

export interface CustomerVariant {
  id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  price: number;
  is_default: boolean;
}

export interface CustomerAddOn {
  id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  portion_label: string | null;
  price: number;
}

export interface CustomerDish {
  id: string;
  category_id: string;
  name_en: string;
  name_gu: string | null;
  name_hi: string | null;
  description_en: string | null;
  description_gu: string | null;
  description_hi: string | null;
  taste_tags: string[];
  base_price: number;
  dietary_type: DietaryType;
  image_url: string | null;
  is_available: boolean;
  allow_addons: boolean;
  allow_instructions: boolean;
  variants: CustomerVariant[];
  addOnIds: string[];
}
