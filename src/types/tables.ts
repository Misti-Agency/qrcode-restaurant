export interface RestaurantTableItem {
  id: string;
  table_number: string;
  display_name: string | null;
  zone: string;
  capacity: number;
  qr_token: string;
  qr_version: number;
  qr_rotated_at: string;
  is_active: boolean;
  sort_order: number;
}

export const COMMON_TABLE_ZONES: string[] = [
  "Main Hall",
  "AC Section",
  "Outdoor / Garden",
  "Rooftop",
  "Family Lounge",
  "VIP Cabin",
  "Counter / Takeaway",
];
