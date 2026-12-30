import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import type { RestaurantTableItem } from "@/types/tables";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [234, 88, 12]; // fallback orange-600
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function buildTableQrUrl(
  baseUrl: string,
  restaurantSlug: string,
  qrToken: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(qrToken)}`;
}

export async function generateQrDataUrl(url: string, width = 512): Promise<string> {
  return QRCode.toDataURL(url, {
    width,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export async function downloadSingleTableQrPng(params: {
  restaurantName: string;
  restaurantSlug: string;
  primaryColor: string;
  table: RestaurantTableItem;
  baseUrl: string;
}): Promise<void> {
  const { restaurantName, restaurantSlug, primaryColor, table, baseUrl } = params;
  const qrUrl = buildTableQrUrl(baseUrl, restaurantSlug, table.qr_token);
  const qrDataUrl = await generateQrDataUrl(qrUrl, 680);
  const qrImg = await loadImage(qrDataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1180;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // White card background
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer frame
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Brand top banner
  ctx.fillStyle = primaryColor || "#ea580c";
  ctx.fillRect(20, 20, canvas.width - 40, 175);

  // Restaurant Name
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.font = "bold 44px sans-serif";
  ctx.fillText(restaurantName.slice(0, 28), canvas.width / 2, 102);

  ctx.font = "600 24px sans-serif";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.fillText("SCAN TO VIEW MENU & ORDER", canvas.width / 2, 152);

  // Table Number Badge
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 62px sans-serif";
  ctx.fillText(`TABLE ${table.table_number}`, canvas.width / 2, 290);

  if (table.zone || table.display_name) {
    ctx.fillStyle = "#64748b";
    ctx.font = "600 26px sans-serif";
    const sub = [table.display_name, table.zone].filter(Boolean).join(" • ");
    ctx.fillText(sub.slice(0, 40), canvas.width / 2, 338);
  }

  // Crisp QR Image centered
  const qrSize = 600;
  const qrX = (canvas.width - qrSize) / 2;
  const qrY = 380;
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 4;
  ctx.strokeRect(qrX - 16, qrY - 16, qrSize + 32, qrSize + 32);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Footer instructions
  ctx.fillStyle = "#0f172a";
  ctx.font = "bold 28px sans-serif";
  ctx.fillText("Open Phone Camera & Scan QR", canvas.width / 2, 1055);

  ctx.fillStyle = "#64748b";
  ctx.font = "500 22px sans-serif";
  ctx.fillText("No App Download • Instant Ordering • Misti Orders", canvas.width / 2, 1102);

  const link = document.createElement("a");
  const safeNum = table.table_number.replace(/[^a-zA-Z0-9_-]/g, "_");
  link.download = `${restaurantSlug}-table-${safeNum}-qr.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export async function downloadAllTablesQrPdf(params: {
  restaurantName: string;
  restaurantSlug: string;
  primaryColor: string;
  tables: RestaurantTableItem[];
  baseUrl: string;
  layout: "4_per_page" | "6_per_page";
}): Promise<void> {
  const { restaurantName, restaurantSlug, primaryColor, tables, baseUrl, layout } =
    params;

  if (tables.length === 0) return;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const [r, g, b] = hexToRgb(primaryColor);
  const pageW = 210;
  const pageH = 297;
  const marginX = 10;
  const marginY = 10;
  const gapX = 6;
  const gapY = 6;

  const cols = 2;
  const rows = layout === "4_per_page" ? 2 : 3;
  const perPage = cols * rows;

  const cardW = (pageW - marginX * 2 - gapX * (cols - 1)) / cols;
  const cardH = (pageH - marginY * 2 - gapY * (rows - 1)) / rows;

  for (let i = 0; i < tables.length; i++) {
    const pageSlot = i % perPage;
    if (i > 0 && pageSlot === 0) {
      doc.addPage();
    }

    const table = tables[i];
    const colIdx = pageSlot % cols;
    const rowIdx = Math.floor(pageSlot / cols);
    const x = marginX + colIdx * (cardW + gapX);
    const y = marginY + rowIdx * (cardH + gapY);

    const qrUrl = buildTableQrUrl(baseUrl, restaurantSlug, table.qr_token);
    const qrDataUrl = await generateQrDataUrl(qrUrl, 520);

    // Dashed outer cut guide
    doc.setDrawColor(180, 190, 204);
    doc.setLineWidth(0.35);
    doc.setLineDashPattern([2, 2], 0);
    doc.rect(x, y, cardW, cardH);
    doc.setLineDashPattern([], 0);

    // Brand color header band
    const headerH = layout === "4_per_page" ? 21 : 15;
    doc.setFillColor(r, g, b);
    doc.rect(x, y, cardW, headerH, "F");

    // Restaurant name
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 13 : 10.5);
    doc.text(
      restaurantName.slice(0, 26),
      x + cardW / 2,
      y + (layout === "4_per_page" ? 9.5 : 6.8),
      { align: "center" }
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(layout === "4_per_page" ? 7.5 : 6.5);
    doc.text(
      "SCAN TO VIEW MENU & ORDER",
      x + cardW / 2,
      y + (layout === "4_per_page" ? 15.5 : 11.8),
      { align: "center" }
    );

    // Table number heading
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 20 : 14);
    const tableTitleY = y + headerH + (layout === "4_per_page" ? 11 : 7.5);
    doc.text(`TABLE ${table.table_number}`, x + cardW / 2, tableTitleY, {
      align: "center",
    });

    // Optional Zone / Display name
    const subText = [table.display_name, table.zone].filter(Boolean).join(" • ");
    if (subText) {
      doc.setTextColor(100, 116, 139);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(layout === "4_per_page" ? 8.5 : 7);
      doc.text(
        subText.slice(0, 34),
        x + cardW / 2,
        tableTitleY + (layout === "4_per_page" ? 5.5 : 4),
        { align: "center" }
      );
    }

    // QR Code image
    const qrSize = layout === "4_per_page" ? 66 : 45;
    const qrX = x + (cardW - qrSize) / 2;
    const qrY =
      tableTitleY + (layout === "4_per_page" ? 10 : 6.5);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.rect(qrX - 1.5, qrY - 1.5, qrSize + 3, qrSize + 3);
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);

    // Footer text
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 9 : 7.5);
    doc.text(
      "Point Phone Camera at QR Code",
      x + cardW / 2,
      y + cardH - (layout === "4_per_page" ? 10 : 6.5),
      { align: "center" }
    );

    doc.setTextColor(100, 116, 139);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(layout === "4_per_page" ? 7 : 6);
    doc.text(
      `No App Needed • English / Gujarati / Hindi • v${table.qr_version}`,
      x + cardW / 2,
      y + cardH - (layout === "4_per_page" ? 5 : 3),
      { align: "center" }
    );
  }

  doc.save(`${restaurantSlug}-table-qrs-${layout}.pdf`);
}
