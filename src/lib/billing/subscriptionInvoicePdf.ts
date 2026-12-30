import { jsPDF } from "jspdf";

export interface SubscriptionInvoiceData {
  invoiceNumber: string;
  restaurantName: string;
  restaurantCode: string;
  currencyCode: string;
  subtotalMinor: number;
  discountMinor: number;
  taxLabel: string;
  taxPercent: number;
  taxMinor: number;
  amountMinor: number;
  status: string;
  gatewayProvider: string | null;
  gatewayReference: string | null;
  paidAt: string | null;
  createdAt: string;
  notes: string | null;
}

export function downloadMistiSubscriptionInvoicePdf(inv: SubscriptionInvoiceData) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fmt = (minor: number) => `${inv.currencyCode} ${(minor / 100).toFixed(2)}`;

  // Navy Enterprise Header
  doc.setFillColor(11, 18, 32);
  doc.rect(0, 0, 210, 34, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("MISTI AGENCY", 16, 16);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("SaaS Platform Subscription Tax Invoice", 16, 23);
  doc.text(`Invoice #: ${inv.invoiceNumber}`, 194, 16, { align: "right" });
  doc.text(`Status: ${inv.status.toUpperCase()}`, 194, 23, { align: "right" });

  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Billed To (Restaurant Client):", 16, 48);
  doc.setFont("helvetica", "normal");
  doc.text(`${inv.restaurantName} (${inv.restaurantCode})`, 16, 54);
  doc.text(
    `Date: ${new Date(inv.paidAt || inv.createdAt).toLocaleDateString()}`,
    194,
    48,
    { align: "right" }
  );
  doc.text(
    `Payment Method: ${(inv.gatewayProvider || "Manual").toUpperCase()}`,
    194,
    54,
    { align: "right" }
  );

  // Line Item Box
  doc.setFillColor(241, 245, 249);
  doc.rect(16, 66, 178, 10, "F");
  doc.setFont("helvetica", "bold");
  doc.text("Description", 20, 72.5);
  doc.text("Amount", 190, 72.5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.text(inv.notes || "Misti Orders SaaS Platform Subscription", 20, 84);
  doc.text(fmt(inv.subtotalMinor || inv.amountMinor), 190, 84, { align: "right" });

  doc.setDrawColor(220, 226, 234);
  doc.line(16, 92, 194, 92);

  let y = 102;
  const row = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 12 : 10);
    doc.text(label, 120, y);
    doc.text(value, 190, y, { align: "right" });
    y += bold ? 9 : 7;
  };

  row("Subtotal", fmt(inv.subtotalMinor || inv.amountMinor));
  if (inv.discountMinor > 0) row("Coupon Discount", `-${fmt(inv.discountMinor)}`);
  if (inv.taxMinor > 0) row(`${inv.taxLabel} (${inv.taxPercent}%)`, fmt(inv.taxMinor));
  doc.line(120, y - 3, 194, y - 3);
  y += 4;
  row("TOTAL PAID", fmt(inv.amountMinor), true);

  if (inv.gatewayReference) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Gateway Reference: ${inv.gatewayReference}`, 16, y + 8);
  }

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8);
  doc.text(
    "This invoice is strictly for Misti Agency SaaS platform subscription fees and is completely separate from restaurant customer food-order revenue.",
    16,
    275
  );
  doc.text("Powered by Misti Agency", 16, 282);

  doc.save(`${inv.invoiceNumber}.pdf`);
}
