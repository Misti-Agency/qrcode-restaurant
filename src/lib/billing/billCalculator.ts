export interface BillCalculationInput {
  subtotal: number;
  discountAmount?: number;
  serviceChargePercent: number;
  gstEnabled: boolean;
  taxPercent: number;
}

export interface BillCalculationOutput {
  subtotal: number;
  discountAmount: number;
  taxableSubtotal: number;
  serviceChargePercent: number;
  serviceChargeAmount: number;
  gstEnabled: boolean;
  taxPercent: number;
  taxAmount: number;
  grandTotal: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateBillTotals(
  input: BillCalculationInput
): BillCalculationOutput {
  const subtotal = round2(Math.max(0, Number(input.subtotal) || 0));
  const rawDiscount = round2(Math.max(0, Number(input.discountAmount) || 0));
  const discountAmount = Math.min(subtotal, rawDiscount);
  const taxableSubtotal = round2(Math.max(0, subtotal - discountAmount));

  const serviceChargePercent = Math.max(
    0,
    Number(input.serviceChargePercent) || 0
  );
  const serviceChargeAmount =
    serviceChargePercent > 0
      ? round2((taxableSubtotal * serviceChargePercent) / 100)
      : 0;

  const gstEnabled = Boolean(input.gstEnabled);
  const taxPercent = gstEnabled ? Math.max(0, Number(input.taxPercent) || 0) : 0;
  const taxAmount =
    gstEnabled && taxPercent > 0
      ? round2(((taxableSubtotal + serviceChargeAmount) * taxPercent) / 100)
      : 0;

  const grandTotal = round2(taxableSubtotal + serviceChargeAmount + taxAmount);

  return {
    subtotal,
    discountAmount,
    taxableSubtotal,
    serviceChargePercent,
    serviceChargeAmount,
    gstEnabled,
    taxPercent,
    taxAmount,
    grandTotal,
  };
}

export function buildNextBillNumber(todayBillCount: number): string {
  const now = new Date();
  const ist = new Date(
    now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
  );
  const yyyy = ist.getFullYear();
  const mm = String(ist.getMonth() + 1).padStart(2, "0");
  const dd = String(ist.getDate()).padStart(2, "0");
  const seq = String(todayBillCount + 1).padStart(3, "0");
  return `INV-${yyyy}${mm}${dd}-${seq}`;
}
