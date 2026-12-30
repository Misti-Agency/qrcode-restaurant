import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import type { RestaurantTableItem } from "@/types/tables";
import type { QrDesignConfig, QrTemplateId } from "@/types/qrDesign";

const FIXED_AGENCY_FOOTER = "Powered by Misti Agency";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [234, 88, 12];
  }
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImage(src: string, useCors = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (useCors) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

export function buildTableQrUrl(
  baseUrl: string,
  restaurantSlug: string,
  qrToken: string
): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return `${cleanBase}/r/${encodeURIComponent(restaurantSlug)}/t/${encodeURIComponent(qrToken)}`;
}

interface TemplatePalette {
  cardBg: string;
  cardBgRgb: [number, number, number];
  headerBg: string;
  headerBgRgb: [number, number, number];
  headerText: string;
  headerTextRgb: [number, number, number];
  titleColor: string;
  titleRgb: [number, number, number];
  subColor: string;
  subRgb: [number, number, number];
  borderColor: string;
  borderRgb: [number, number, number];
  qrDark: string;
  footerBandBg: string;
  footerBandRgb: [number, number, number];
  footerText: string;
  footerTextRgb: [number, number, number];
}

function getTemplatePalette(
  template: QrTemplateId,
  primaryColor: string
): TemplatePalette {
  const brandHex = /^#[0-9a-fA-F]{6}$/.test(primaryColor)
    ? primaryColor
    : "#ea580c";
  const brandRgb = hexToRgb(brandHex);

  switch (template) {
    case "dark_gold":
      return {
        cardBg: "#0f172a",
        cardBgRgb: [15, 23, 42],
        headerBg: "#1e293b",
        headerBgRgb: [30, 41, 59],
        headerText: "#fbbf24",
        headerTextRgb: [251, 191, 36],
        titleColor: "#ffffff",
        titleRgb: [255, 255, 255],
        subColor: "#cbd5e1",
        subRgb: [203, 213, 225],
        borderColor: "#d97706",
        borderRgb: [217, 119, 6],
        qrDark: "#0f172a",
        footerBandBg: "#1e293b",
        footerBandRgb: [30, 41, 59],
        footerText: "#fbbf24",
        footerTextRgb: [251, 191, 36],
      };
    case "minimal":
      return {
        cardBg: "#ffffff",
        cardBgRgb: [255, 255, 255],
        headerBg: "#f8fafc",
        headerBgRgb: [248, 250, 252],
        headerText: "#0f172a",
        headerTextRgb: [15, 23, 42],
        titleColor: "#0f172a",
        titleRgb: [15, 23, 42],
        subColor: "#64748b",
        subRgb: [100, 116, 139],
        borderColor: "#0f172a",
        borderRgb: [15, 23, 42],
        qrDark: "#0f172a",
        footerBandBg: "#0f172a",
        footerBandRgb: [15, 23, 42],
        footerText: "#ffffff",
        footerTextRgb: [255, 255, 255],
      };
    case "warm_cafe":
      return {
        cardBg: "#fffbeb",
        cardBgRgb: [255, 251, 235],
        headerBg: "#78350f",
        headerBgRgb: [120, 53, 15],
        headerText: "#fef3c7",
        headerTextRgb: [254, 243, 199],
        titleColor: "#451a03",
        titleRgb: [69, 26, 3],
        subColor: "#92400e",
        subRgb: [146, 64, 14],
        borderColor: "#b45309",
        borderRgb: [180, 83, 9],
        qrDark: "#451a03",
        footerBandBg: "#78350f",
        footerBandRgb: [120, 53, 15],
        footerText: "#fef3c7",
        footerTextRgb: [254, 243, 199],
      };
    case "classic":
    default:
      return {
        cardBg: "#ffffff",
        cardBgRgb: [255, 255, 255],
        headerBg: brandHex,
        headerBgRgb: brandRgb,
        headerText: "#ffffff",
        headerTextRgb: [255, 255, 255],
        titleColor: "#0f172a",
        titleRgb: [15, 23, 42],
        subColor: "#64748b",
        subRgb: [100, 116, 139],
        borderColor: "#cbd5e1",
        borderRgb: [203, 213, 225],
        qrDark: "#0f172a",
        footerBandBg: "#0f172a",
        footerBandRgb: [15, 23, 42],
        footerText: "#ffffff",
        footerTextRgb: [255, 255, 255],
      };
  }
}

/**
 * Renders a crisp high-error-correction QR code with optional Cafe Name or Cafe Logo
 * safely centered (<= 22% area so every phone camera scans reliably).
 */
export async function generateBrandedQrDataUrl(params: {
  url: string;
  design: QrDesignConfig;
  restaurantName: string;
  primaryColor: string;
  width?: number;
}): Promise<string> {
  const { url, design, restaurantName, primaryColor, width = 520 } = params;
  const palette = getTemplatePalette(design.template, primaryColor);

  const rawQrUrl = await QRCode.toDataURL(url, {
    width,
    margin: 2,
    errorCorrectionLevel: "H",
    color: {
      dark: palette.qrDark,
      light: "#ffffff",
    },
  });

  if (design.centerMode === "none") {
    return rawQrUrl;
  }

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = width;
  const ctx = canvas.getContext("2d");
  if (!ctx) return rawQrUrl;

  const qrImg = await loadImage(rawQrUrl);
  ctx.drawImage(qrImg, 0, 0, width, width);

  const centerText = (design.centerText.trim() || restaurantName.trim()).slice(0, 22);

  // Center Logo Image
  if (design.centerMode === "logo" && design.logoUrl) {
    try {
      const logoImg = await loadImage(design.logoUrl, true);
      const boxSize = Math.round(width * 0.22);
      const pad = Math.round(width * 0.018);
      const boxX = (width - boxSize) / 2;
      const boxY = (width - boxSize) / 2;

      ctx.fillStyle = "#ffffff";
      drawRoundedRect(ctx, boxX - pad, boxY - pad, boxSize + pad * 2, boxSize + pad * 2, Math.round(width * 0.035));
      ctx.fill();

      ctx.strokeStyle = palette.borderColor;
      ctx.lineWidth = Math.max(2, Math.round(width * 0.005));
      ctx.stroke();

      ctx.save();
      drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, Math.round(width * 0.025));
      ctx.clip();
      ctx.drawImage(logoImg, boxX, boxY, boxSize, boxSize);
      ctx.restore();

      return canvas.toDataURL("image/png");
    } catch {
      // Fall back cleanly to Cafe Name pill if logo fails CORS/load
    }
  }

  // Center Cafe Name Badge Pill (keeps height compact so QR scans instantaneously)
  if (centerText) {
    const fontSize = Math.max(
      14,
      Math.min(
        Math.round(width * 0.052),
        Math.round((width * 0.42) / Math.max(centerText.length * 0.56, 4))
      )
    );
    ctx.font = `800 ${fontSize}px sans-serif`;
    const measuredW = ctx.measureText(centerText).width;
    const pillW = Math.min(Math.round(width * 0.48), Math.max(Math.round(width * 0.24), measuredW + fontSize * 1.1));
    const pillH = Math.round(fontSize * 1.85);
    const pillX = (width - pillW) / 2;
    const pillY = (width - pillH) / 2;
    const outerPad = Math.round(width * 0.014);

    // Outer crisp white halo
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(
      ctx,
      pillX - outerPad,
      pillY - outerPad,
      pillW + outerPad * 2,
      pillH + outerPad * 2,
      Math.round(pillH / 2 + outerPad)
    );
    ctx.fill();

    // Inner branded badge
    ctx.fillStyle = palette.headerBg === "#f8fafc" ? "#0f172a" : palette.headerBg;
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, Math.round(pillH / 2));
    ctx.fill();

    ctx.fillStyle = palette.headerBg === "#f8fafc" ? "#ffffff" : palette.headerText;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(centerText, width / 2, width / 2 + 1, pillW - 14);
  }

  return canvas.toDataURL("image/png");
}

export async function downloadSingleTableQrPng(params: {
  restaurantName: string;
  restaurantSlug: string;
  primaryColor: string;
  design: QrDesignConfig;
  table: RestaurantTableItem;
  baseUrl: string;
}): Promise<void> {
  const { restaurantName, restaurantSlug, primaryColor, design, table, baseUrl } =
    params;
  const palette = getTemplatePalette(design.template, primaryColor);
  const qrUrl = buildTableQrUrl(baseUrl, restaurantSlug, table.qr_token);
  const qrDataUrl = await generateBrandedQrDataUrl({
    url: qrUrl,
    design,
    restaurantName,
    primaryColor,
    width: 680,
  });
  const qrImg = await loadImage(qrDataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = 900;
  canvas.height = 1220;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Card background
  ctx.fillStyle = palette.cardBg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer border
  ctx.strokeStyle = palette.borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);

  // Top Header Band
  ctx.fillStyle = palette.headerBg;
  ctx.fillRect(24, 24, canvas.width - 48, 178);

  ctx.fillStyle = palette.headerText;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = "bold 46px sans-serif";
  ctx.fillText(restaurantName.slice(0, 26), canvas.width / 2, 108);

  ctx.font = "600 24px sans-serif";
  ctx.fillText("SCAN TO VIEW MENU & ORDER", canvas.width / 2, 158);

  // Table Number
  ctx.fillStyle = palette.titleColor;
  ctx.font = "bold 62px sans-serif";
  ctx.fillText(`TABLE ${table.table_number}`, canvas.width / 2, 286);

  if (table.zone || table.display_name) {
    ctx.fillStyle = palette.subColor;
    ctx.font = "600 26px sans-serif";
    const sub = [table.display_name, table.zone].filter(Boolean).join(" • ");
    ctx.fillText(sub.slice(0, 40), canvas.width / 2, 334);
  }

  // White QR container box
  const qrSize = 590;
  const qrX = (canvas.width - qrSize) / 2;
  const qrY = 376;
  ctx.fillStyle = "#ffffff";
  drawRoundedRect(ctx, qrX - 22, qrY - 22, qrSize + 44, qrSize + 44, 28);
  ctx.fill();
  ctx.strokeStyle = palette.borderColor;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Scan hint
  ctx.fillStyle = palette.titleColor;
  ctx.font = "bold 28px sans-serif";
  ctx.fillText("Open Camera & Scan • Worldwide Languages", canvas.width / 2, 1054);

  // FIXED BOTTOM AGENCY BRANDING BAND (Always "Powered by Misti Agency")
  ctx.fillStyle = palette.footerBandBg;
  ctx.fillRect(24, canvas.height - 114, canvas.width - 48, 90);

  ctx.fillStyle = palette.footerText;
  ctx.font = "bold 28px sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText(FIXED_AGENCY_FOOTER, canvas.width / 2, canvas.height - 69);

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
  design: QrDesignConfig;
  tables: RestaurantTableItem[];
  baseUrl: string;
  layout: "4_per_page" | "6_per_page";
}): Promise<void> {
  const {
    restaurantName,
    restaurantSlug,
    primaryColor,
    design,
    tables,
    baseUrl,
    layout,
  } = params;

  if (tables.length === 0) return;

  const palette = getTemplatePalette(design.template, primaryColor);
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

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
    const qrDataUrl = await generateBrandedQrDataUrl({
      url: qrUrl,
      design,
      restaurantName,
      primaryColor,
      width: 520,
    });

    // Card Background Fill
    doc.setFillColor(...palette.cardBgRgb);
    doc.rect(x, y, cardW, cardH, "F");

    // Dashed Cut Line Border
    doc.setDrawColor(...palette.borderRgb);
    doc.setLineWidth(0.4);
    doc.setLineDashPattern([2, 2], 0);
    doc.rect(x, y, cardW, cardH);
    doc.setLineDashPattern([], 0);

    // Header Band
    const headerH = layout === "4_per_page" ? 20 : 14.5;
    doc.setFillColor(...palette.headerBgRgb);
    doc.rect(x, y, cardW, headerH, "F");

    doc.setTextColor(...palette.headerTextRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 13 : 10);
    doc.text(
      restaurantName.slice(0, 26),
      x + cardW / 2,
      y + (layout === "4_per_page" ? 9 : 6.5),
      { align: "center" }
    );

    doc.setFont("helvetica", "normal");
    doc.setFontSize(layout === "4_per_page" ? 7.5 : 6.2);
    doc.text(
      "SCAN TO VIEW MENU & ORDER",
      x + cardW / 2,
      y + (layout === "4_per_page" ? 15 : 11.2),
      { align: "center" }
    );

    // Table Number
    doc.setTextColor(...palette.titleRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 19 : 13.5);
    const tableTitleY = y + headerH + (layout === "4_per_page" ? 10 : 7);
    doc.text(`TABLE ${table.table_number}`, x + cardW / 2, tableTitleY, {
      align: "center",
    });

    const subText = [table.display_name, table.zone].filter(Boolean).join(" • ");
    if (subText) {
      doc.setTextColor(...palette.subRgb);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(layout === "4_per_page" ? 8 : 6.5);
      doc.text(
        subText.slice(0, 34),
        x + cardW / 2,
        tableTitleY + (layout === "4_per_page" ? 5 : 3.8),
        { align: "center" }
      );
    }

    // White QR Backing + Embedded Branded QR
    const qrSize = layout === "4_per_page" ? 64 : 43;
    const qrX = x + (cardW - qrSize) / 2;
    const qrY = tableTitleY + (layout === "4_per_page" ? 9 : 6);

    doc.setFillColor(255, 255, 255);
    doc.rect(qrX - 2, qrY - 2, qrSize + 4, qrSize + 4, "F");
    doc.setDrawColor(...palette.borderRgb);
    doc.setLineWidth(0.35);
    doc.rect(qrX - 2, qrY - 2, qrSize + 4, qrSize + 4);
    doc.addImage(qrDataUrl, "PNG", qrX, qrY, qrSize, qrSize);

    // Scan Instruction
    const footerBandH = layout === "4_per_page" ? 10.5 : 8;
    doc.setTextColor(...palette.subRgb);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(layout === "4_per_page" ? 7.5 : 6);
    doc.text(
      "Point Phone Camera at QR • Worldwide Languages",
      x + cardW / 2,
      y + cardH - footerBandH - (layout === "4_per_page" ? 3.5 : 2),
      { align: "center" }
    );

    // FIXED AGENCY FOOTER BAND (Always "Powered by Misti Agency")
    doc.setFillColor(...palette.footerBandRgb);
    doc.rect(x, y + cardH - footerBandH, cardW, footerBandH, "F");

    doc.setTextColor(...palette.footerTextRgb);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(layout === "4_per_page" ? 8.5 : 7);
    doc.text(
      FIXED_AGENCY_FOOTER,
      x + cardW / 2,
      y + cardH - footerBandH / 2 + 1.2,
      { align: "center" }
    );
  }

  doc.save(`${restaurantSlug}-table-qrs-${layout}.pdf`);
}
