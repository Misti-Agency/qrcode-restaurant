import { jsPDF } from "jspdf";
import type {
  RestaurantBillingProfile,
  SettledBillRecord,
} from "@/types/billing";

const FIXED_AGENCY_FOOTER = "Powered by Misti Agency";

function formatPaymentLabel(method: string): string {
  if (method === "cash") return "CASH";
  if (method === "counter_upi" || method === "online_upi") return "ONLINE / UPI";
  if (method === "razorpay") return "RAZORPAY ONLINE";
  if (method === "stripe") return "STRIPE ONLINE";
  if (method === "counter_card") return "CARD";
  return method.toUpperCase();
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Opens an 80mm thermal-printer-ready receipt window and triggers print.
 */
export function printThermalReceipt(
  bill: SettledBillRecord,
  profile: RestaurantBillingProfile
): void {
  if (typeof window === "undefined") return;
  const win = window.open("", "_blank", "width=400,height=680");
  if (!win) {
    window.alert("Please allow pop-ups in your browser to print thermal receipts.");
    return;
  }

  const sym = profile.currencySymbol || "₹";
  const dt = new Date(bill.paidAt).toLocaleString("en-IN", {
    timeZone: profile.timezone || "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const itemRowsHtml = bill.items
    .map(
      (it) => `
      <tr>
        <td style="padding:4px 0;vertical-align:top;">
          <strong>${escapeHtml(it.itemName)}</strong>${
            it.variantName ? ` (${escapeHtml(it.variantName)})` : ""
          }${
            it.addonsLabel
              ? `<div style="font-size:10px;color:#444;">+ ${escapeHtml(it.addonsLabel)}</div>`
              : ""
          }
        </td>
        <td style="padding:4px 4px;text-align:center;vertical-align:top;">${it.quantity}</td>
        <td style="padding:4px 0;text-align:right;vertical-align:top;">${sym}${it.lineTotal.toFixed(2)}</td>
      </tr>
    `
    )
    .join("");

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${escapeHtml(bill.billNumber)}</title>
  <style>
    @page { size: 80mm auto; margin: 4mm; }
    body {
      font-family: 'Courier New', Courier, monospace;
      width: 72mm;
      margin: 0 auto;
      padding: 8px 4px;
      color: #000;
      font-size: 12px;
      line-height: 1.35;
    }
    .center { text-align: center; }
    .line { border-top: 1px dashed #000; margin: 7px 0; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; }
    th { border-bottom: 1px dashed #000; padding-bottom: 4px; text-align: left; }
    .grand { font-size: 15px; font-weight: bold; }
  </style>
</head>
<body>
  <div class="center">
    <div style="font-size:16px;font-weight:bold;">${escapeHtml(profile.name.toUpperCase())}</div>
    ${profile.address ? `<div style="font-size:11px;">${escapeHtml(profile.address)}</div>` : ""}
    ${profile.phone ? `<div style="font-size:11px;">Ph: ${escapeHtml(profile.phone)}</div>` : ""}
    ${profile.gstin ? `<div style="font-size:11px;font-weight:bold;">${escapeHtml(profile.taxIdLabel || "GSTIN")}: ${escapeHtml(profile.gstin)}</div>` : ""}
  </div>
  <div class="line"></div>
  <div class="row"><span>Bill No:</span><strong>${escapeHtml(bill.billNumber)}</strong></div>
  <div class="row"><span>Date:</span><span>${escapeHtml(dt)}</span></div>
  <div class="row"><span>Table:</span><strong>Table ${escapeHtml(bill.tableNumber)} (${escapeHtml(bill.tableZone)})</strong></div>
  ${bill.customerName ? `<div class="row"><span>Guest:</span><span>${escapeHtml(bill.customerName)}</span></div>` : ""}
  <div class="line"></div>
  <table>
    <thead>
      <tr>
        <th>Item</th>
        <th style="text-align:center;">Qty</th>
        <th style="text-align:right;">Amt</th>
      </tr>
    </thead>
    <tbody>
      ${itemRowsHtml}
    </tbody>
  </table>
  <div class="line"></div>
  <div class="row"><span>Subtotal</span><span>${sym}${bill.subtotal.toFixed(2)}</span></div>
  ${bill.discountAmount > 0 ? `<div class="row"><span>Discount</span><span>-${sym}${bill.discountAmount.toFixed(2)}</span></div>` : ""}
  ${bill.serviceChargeAmount > 0 ? `<div class="row"><span>Service Chg (${bill.serviceChargePercent}%)</span><span>${sym}${bill.serviceChargeAmount.toFixed(2)}</span></div>` : ""}
  ${bill.taxAmount > 0 ? `<div class="row"><span>${profile.taxLabel || "GST"} (${bill.taxPercent}%)</span><span>${sym}${bill.taxAmount.toFixed(2)}</span></div>` : ""}
  <div class="line"></div>
  <div class="row grand"><span>GRAND TOTAL</span><span>${sym}${bill.grandTotal.toFixed(2)}</span></div>
  <div class="line"></div>
  <div class="row"><span>Paid Via:</span><strong>${escapeHtml(formatPaymentLabel(bill.paymentMethod))}</strong></div>
  ${bill.paymentReference ? `<div class="row"><span>Ref / UTR:</span><span>${escapeHtml(bill.paymentReference)}</span></div>` : ""}
  <div class="line"></div>
  <div class="center" style="font-size:11px;margin-top:6px;">
    <div>${escapeHtml(profile.billFooterNote || "Thank you for dining with us!")}</div>
    <div style="margin-top:6px;font-weight:bold;font-size:10px;">${FIXED_AGENCY_FOOTER}</div>
  </div>
  <script>
    window.onload = function() {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * Downloads a crisp 80mm-style thermal invoice PDF.
 */
export function downloadBillPdf(
  bill: SettledBillRecord,
  profile: RestaurantBillingProfile
): void {
  const estHeight = Math.max(145, 108 + bill.items.length * 9);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: [80, estHeight],
  });

  const sym = profile.currencySymbol === "₹" ? "Rs." : profile.currencySymbol || "Rs.";
  let y = 9;
  const cx = 40;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text(profile.name.slice(0, 28).toUpperCase(), cx, y, { align: "center" });
  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  if (profile.address) {
    doc.text(profile.address.slice(0, 44), cx, y, { align: "center" });
    y += 3.8;
  }
  if (profile.phone) {
    doc.text(`Ph: ${profile.phone}`, cx, y, { align: "center" });
    y += 3.8;
  }
  if (profile.gstin) {
    doc.setFont("helvetica", "bold");
    doc.text(`${profile.taxIdLabel || "GSTIN"}: ${profile.gstin}`, cx, y, { align: "center" });
    y += 4;
  }

  doc.setDrawColor(140);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(5, y, 75, y);
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text(`Bill: ${bill.billNumber}`, 5, y);
  doc.text(`Table ${bill.tableNumber}`, 75, y, { align: "right" });
  y += 4;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  const dt = new Date(bill.paidAt).toLocaleString("en-IN", {
    timeZone: profile.timezone || "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  doc.text(dt, 5, y);
  doc.text(formatPaymentLabel(bill.paymentMethod), 75, y, { align: "right" });
  y += 3.5;

  doc.line(5, y, 75, y);
  y += 4.5;

  doc.setFont("helvetica", "bold");
  doc.text("Item", 5, y);
  doc.text("Qty", 50, y, { align: "center" });
  doc.text("Amt", 75, y, { align: "right" });
  y += 3.5;
  doc.line(5, y, 75, y);
  y += 4.5;

  doc.setFont("helvetica", "normal");
  for (const it of bill.items) {
    const label = `${it.itemName}${it.variantName ? ` (${it.variantName})` : ""}`;
    doc.text(label.slice(0, 28), 5, y);
    doc.text(String(it.quantity), 50, y, { align: "center" });
    doc.text(`${sym}${it.lineTotal.toFixed(2)}`, 75, y, { align: "right" });
    y += 4.5;
    if (it.addonsLabel) {
      doc.setFontSize(6.5);
      doc.text(`+ ${it.addonsLabel.slice(0, 36)}`, 6, y);
      doc.setFontSize(7.5);
      y += 3.5;
    }
  }

  doc.line(5, y, 75, y);
  y += 4.5;

  const printRow = (k: string, v: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 9.5 : 8);
    doc.text(k, 5, y);
    doc.text(v, 75, y, { align: "right" });
    y += bold ? 5.2 : 4.2;
  };

  printRow("Subtotal", `${sym}${bill.subtotal.toFixed(2)}`);
  if (bill.discountAmount > 0) {
    printRow("Discount", `-${sym}${bill.discountAmount.toFixed(2)}`);
  }
  if (bill.serviceChargeAmount > 0) {
    printRow(
      `Service Charge (${bill.serviceChargePercent}%)`,
      `${sym}${bill.serviceChargeAmount.toFixed(2)}`
    );
  }
  if (bill.taxAmount > 0) {
    printRow(
      `${profile.taxLabel || "GST"} (${bill.taxPercent}%)`,
      `${sym}${bill.taxAmount.toFixed(2)}`
    );
  }

  doc.line(5, y - 1, 75, y - 1);
  y += 3.5;
  printRow("GRAND TOTAL", `${sym}${bill.grandTotal.toFixed(2)}`, true);

  if (bill.paymentReference) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.text(`Ref / UTR: ${bill.paymentReference}`, 5, y);
    y += 4;
  }

  doc.line(5, y, 75, y);
  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.text(
    (profile.billFooterNote || "Thank you for dining with us!").slice(0, 46),
    cx,
    y,
    { align: "center" }
  );
  y += 4.5;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.text(FIXED_AGENCY_FOOTER, cx, y, { align: "center" });

  doc.save(`${bill.billNumber}-table-${bill.tableNumber}.pdf`);
}
