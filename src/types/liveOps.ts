export interface LiveOrderAddon {
  id?: string;
  name: string;
  portion?: string | null;
  price?: number;
}

export interface LiveOrderItemCard {
  id: string;
  itemName: string;
  variantName: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  addons: LiveOrderAddon[];
  itemNotes: string | null;
}

export interface LiveOrderCard {
  id: string;
  orderNumber: string | number;
  status: string;
  subtotal: number;
  customerNotes: string | null;
  rejectionReason: string | null;
  paymentReference?: string | null;
  isBilled?: boolean;
  securityModeUsed: string;
  riskScore: number;
  riskFlags: string[];
  customerLat: number | null;
  customerLng: number | null;
  distanceMeters: number | null;
  gpsRadiusMeters: number;
  tableId: string;
  tableNumber: string;
  tableZone: string;
  tableSessionId: string | null;
  createdAt: string;
  items: LiveOrderItemCard[];
}

export interface LiveOtpSessionCard {
  id: string;
  tableId: string;
  tableNumber: string;
  tableZone: string;
  otpCode: string;
  createdAt: string;
}

export interface LiveWaiterCallCard {
  id: string;
  tableId: string;
  tableNumber: string;
  tableZone: string;
  reason: string;
  status: "open" | "acknowledged" | "resolved";
  createdAt: string;
}

export interface CashierTodaySplitSummary {
  cash: number;
  counter_upi: number;
  counter_card: number;
  todayTotal: number;
  todayBillsCount: number;
}

export interface LiveOperationsPayload {
  restaurantId: string;
  currencySymbol: string;
  gpsRadiusMeters: number;
  fetchedAt: string;
  orders: LiveOrderCard[];
  pendingOtps: LiveOtpSessionCard[];
  waiterCalls: LiveWaiterCallCard[];
  todaySplit?: CashierTodaySplitSummary;
}
