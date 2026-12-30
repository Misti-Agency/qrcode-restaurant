export type SettlementMethod = "cash" | "counter_upi" | "counter_card";

export interface BillSnapshotItem {
  itemName: string;
  variantName: string | null;
  quantity: number;
  unitPrice: number;
  addonsTotal: number;
  addonsLabel: string | null;
  lineTotal: number;
}

export interface OpenTableBillGroup {
  tableId: string;
  tableNumber: string;
  tableZone: string;
  activeSessionIds: string[];
  orderIds: string[];
  orderNumbers: Array<string | number>;
  oldestOrderAt: string;
  latestOrderAt: string;
  hasInProgressKitchen: boolean;
  items: BillSnapshotItem[];
  subtotal: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  gstEnabled: boolean;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
}

export interface SettledBillRecord {
  id: string;
  billNumber: string;
  tableId: string | null;
  tableNumber: string;
  tableZone: string;
  subtotal: number;
  discountAmount: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  gstEnabled: boolean;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
  paymentStatus: string;
  paymentMethod: string;
  paymentReference: string | null;
  customerName: string | null;
  customerPhone: string | null;
  notes: string | null;
  paidAt: string;
  items: BillSnapshotItem[];
}

export interface RestaurantBillingProfile {
  name: string;
  phone: string | null;
  address: string | null;
  countryCode?: string;
  currencyCode?: string;
  currencySymbol: string;
  timezone?: string;
  taxLabel?: string;
  taxIdLabel?: string;
  gstEnabled: boolean;
  taxPercent: number;
  serviceChargePercent: number;
  gstin: string | null;
  billFooterNote: string;
  payFirstEnabled: boolean;
  upiId: string | null;
  upiPayeeName: string | null;
}
