import "server-only";
import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import { fetchRestaurantDataVault } from "@/lib/admin/dataVaultService";

export const EXPORT_REPORT_TYPES = [
  { id: "complete_profile", label: "Complete Restaurant Profile" },
  { id: "complete_business_history", label: "Complete Business History (Timeline)" },
  { id: "orders_report", label: "Orders Report" },
  { id: "sales_report", label: "Sales Summary Report" },
  { id: "financial_report", label: "Financial & Reconciliation Report" },
  { id: "payment_history", label: "Payment History" },
  { id: "refund_history", label: "Refund History" },
  { id: "menu_history", label: "Menu & Price Change History" },
  { id: "branch_history", label: "Branch History" },
  { id: "staff_history", label: "Staff History" },
  { id: "subscription_history", label: "Subscription & Plan History" },
  { id: "support_history", label: "Support Ticket History" },
  { id: "audit_logs", label: "Audit & Security Logs" },
  { id: "tax_invoice_records", label: "Tax & Invoice Records" },
] as const;

export type ExportReportType = (typeof EXPORT_REPORT_TYPES)[number]["id"];
export type ExportFormat = "pdf" | "xlsx" | "csv" | "json";

export interface GeneratedExportArtifact {
  buffer: Buffer;
  contentType: string;
  fileName: string;
  rowCount: number;
}

function csvEscape(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function rowsToCsv(rows: Array<Record<string, unknown>>): string {
  if (rows.length === 0) return "message\nNo records matched the selected filter.\n";
  const headers = Array.from(
    rows.reduce((set, r) => {
      Object.keys(r).forEach((k) => set.add(k));
      return set;
    }, new Set<string>())
  );
  const lines = [headers.map(csvEscape).join(",")];
  for (const r of rows) {
    lines.push(headers.map((h) => csvEscape(r[h])).join(","));
  }
  return lines.join("\n");
}

function rowsToPdf(params: {
  title: string;
  restaurantName: string;
  restaurantCode: string;
  reason: string;
  rows: Array<Record<string, unknown>>;
}): Buffer {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageW = 297;
  const pageH = 210;
  const margin = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(11, 18, 32);
    doc.rect(0, 0, pageW, 22, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text(`MISTI AGENCY — ${params.title.toUpperCase()}`, margin, 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.text(
      `Restaurant: ${params.restaurantName} (${params.restaurantCode})  |  Exported: ${new Date().toISOString()}`,
      margin,
      16.5
    );
    doc.text(`Page ${pageNum}`, pageW - margin, 16.5, { align: "right" });

    doc.setTextColor(90, 100, 115);
    doc.setFontSize(7.5);
    doc.text(
      `Export Reason: ${params.reason.slice(0, 95)}  |  CONFIDENTIAL — Powered by Misti Agency`,
      margin,
      pageH - 7
    );
  };

  let pageNum = 1;
  drawHeader(pageNum);

  if (params.rows.length === 0) {
    doc.setTextColor(40, 40, 40);
    doc.setFontSize(11);
    doc.text("No records matched the selected filter criteria.", margin, 38);
    return Buffer.from(doc.output("arraybuffer"));
  }

  const allCols = Object.keys(params.rows[0]).slice(0, 8);
  const colW = (pageW - margin * 2) / allCols.length;
  let y = 30;

  const drawTableHeaders = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y - 5, pageW - margin * 2, 7, "F");
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    allCols.forEach((col, i) => {
      doc.text(col.replace(/_/g, " ").toUpperCase().slice(0, 20), margin + i * colW + 1.5, y);
    });
    y += 6;
  };

  drawTableHeaders();
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);

  for (const row of params.rows) {
    if (y > pageH - 16) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 30;
      drawTableHeaders();
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
    }

    doc.setTextColor(30, 41, 59);
    allCols.forEach((col, i) => {
      const val =
        row[col] === null || row[col] === undefined ? "-" : String(row[col]);
      doc.text(val.replace(/\s+/g, " ").slice(0, 28), margin + i * colW + 1.5, y);
    });
    doc.setDrawColor(232, 236, 241);
    doc.line(margin, y + 2, pageW - margin, y + 2);
    y += 6.2;
  }

  return Buffer.from(doc.output("arraybuffer"));
}

export async function generateRestaurantExport(params: {
  restaurantId: string;
  reportType: ExportReportType;
  format: ExportFormat;
  reason: string;
  filters?: { dateFrom?: string | null; dateTo?: string | null; status?: string | null };
}): Promise<GeneratedExportArtifact | null> {
  const vault = await fetchRestaurantDataVault(params.restaurantId, params.filters);
  if (!vault) return null;

  const restCode = vault.restaurant.restaurant_code || vault.restaurant.slug;
  const labelObj = EXPORT_REPORT_TYPES.find((r) => r.id === params.reportType);
  const title = labelObj?.label || params.reportType;

  let rows: Array<Record<string, unknown>> = [];

  switch (params.reportType) {
    case "complete_profile":
      rows = [
        {
          restaurant_code: restCode,
          name: vault.restaurant.name,
          legal_business_name: vault.restaurant.legal_business_name || vault.restaurant.name,
          status: vault.restaurant.status,
          country: vault.restaurant.country_code,
          currency: vault.settings?.currency_code || "INR",
          owner_name: vault.owner?.full_name || "-",
          owner_mobile: vault.owner?.mobile_number || "-",
          owner_email: vault.owner?.email || "-",
          branches: vault.branches.length,
          tables: vault.tables.length,
          gateway: vault.settings?.payment_gateway || "none",
          created_at: vault.restaurant.created_at,
        },
      ];
      break;

    case "complete_business_history":
      rows = vault.timeline.map((t) => ({
        timestamp: t.timestamp,
        category: t.category,
        title: t.title,
        detail: t.detail,
      }));
      break;

    case "orders_report":
      rows = vault.orders.map((o) => {
        const tbl = Array.isArray(o.restaurant_tables)
          ? o.restaurant_tables[0]
          : o.restaurant_tables;
        const items = Array.isArray(o.order_items) ? o.order_items : [];
        return {
          order_number: `#${o.order_number}`,
          date_utc: o.created_at,
          table: tbl?.table_number || "-",
          status: o.status,
          payment_status: o.payment_status,
          subtotal: Number(o.subtotal).toFixed(2),
          items_summary: items
            .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
            .join("; "),
          security_mode: o.security_mode_used,
        };
      });
      break;

    case "sales_report":
      rows = [
        { metric: "Currency", value: vault.financial.currencyCode },
        { metric: "Total Settled Food Sales", value: vault.financial.totalSales.toFixed(2) },
        { metric: "Daily Sales (UTC Today)", value: vault.financial.dailySales.toFixed(2) },
        { metric: "Weekly Sales (7d)", value: vault.financial.weeklySales.toFixed(2) },
        { metric: "Monthly Sales", value: vault.financial.monthlySales.toFixed(2) },
        { metric: "Annual Sales", value: vault.financial.annualSales.toFixed(2) },
        { metric: "Total Discounts", value: vault.financial.totalDiscounts.toFixed(2) },
        { metric: "Total Taxes Collected", value: vault.financial.totalTaxes.toFixed(2) },
        { metric: "Paid Bills Count", value: vault.financial.paidBillsCount },
        { metric: "Total Refunds Processed", value: vault.financial.totalRefunds.toFixed(2) },
      ];
      break;

    case "financial_report":
    case "payment_history":
    case "tax_invoice_records":
      rows = vault.bills.map((b) => {
        const tbl = Array.isArray(b.restaurant_tables)
          ? b.restaurant_tables[0]
          : b.restaurant_tables;
        return {
          bill_number: b.bill_number,
          paid_at: b.paid_at || b.created_at,
          table: tbl?.table_number || "-",
          currency: b.currency_code || vault.financial.currencyCode,
          subtotal: Number(b.subtotal).toFixed(2),
          discount: Number(b.discount_amount || 0).toFixed(2),
          tax_percent: Number(b.tax_percent || 0),
          tax_amount: Number(b.tax_amount || 0).toFixed(2),
          grand_total: Number(b.grand_total).toFixed(2),
          payment_status: b.payment_status,
          payment_method: b.payment_method,
          gateway_ref: b.payment_reference || "-",
        };
      });
      break;

    case "refund_history":
      rows = vault.refunds.map((r) => ({
        refund_id: r.id,
        created_at: r.created_at,
        currency: r.currency_code,
        amount: Number(r.amount).toFixed(2),
        status: r.status,
        reason: r.reason || "-",
        gateway_ref: r.gateway_reference || "-",
      }));
      break;

    case "menu_history":
      rows =
        vault.menuVersions.length > 0
          ? vault.menuVersions.map((v) => ({
              timestamp: v.created_at,
              change_type: v.change_type,
              item_name: v.item_name,
              previous_price: v.previous_price ?? "-",
              new_price: v.new_price ?? "-",
              available: v.is_available ? "Yes" : "No",
              active: v.is_active ? "Active" : "Archived",
            }))
          : vault.menuItems.map((m) => ({
              item_name: m.name_en,
              base_price: Number(m.base_price).toFixed(2),
              dietary_type: m.dietary_type,
              available: m.is_available ? "Yes" : "No",
              active: m.is_active ? "Active" : "Archived",
              created_at: m.created_at,
            }));
      break;

    case "branch_history":
      rows = vault.branches.map((b) => ({
        branch_code: b.branch_code,
        branch_name: b.branch_name,
        country: b.country_code,
        city: b.city || "-",
        manager: b.manager_name || "-",
        phone: b.contact_phone || "-",
        timezone: b.timezone,
        status: b.status,
        created_at: b.created_at,
      }));
      break;

    case "staff_history":
      rows = vault.staff.map((s) => ({
        full_name: s.fullName,
        username: s.username,
        role: s.roleCode,
        status: s.isActive ? "active" : "inactive",
        email: s.email || "-",
        created_at: s.createdAt,
      }));
      break;

    case "subscription_history":
      rows = vault.subscriptions.map((s) => ({
        plan_code: s.plan_code,
        plan_name: s.plan_name,
        billing_cycle: s.billing_cycle,
        currency: s.billing_currency,
        price: (Number(s.price_minor || 0) / 100).toFixed(2),
        status: s.status,
        starts_at: s.starts_at,
        period_end: s.current_period_end || "-",
      }));
      break;

    case "support_history":
      rows = vault.supportTickets.map((t) => ({
        ticket_code: t.ticket_code,
        subject: t.subject,
        category: t.category,
        priority: t.priority,
        status: t.status,
        resolution: t.resolution_notes || "-",
        created_at: t.created_at,
      }));
      break;

    case "audit_logs":
      rows = vault.auditLogs.map((a) => ({
        timestamp: a.created_at,
        actor_role: a.actor_role,
        action: a.action,
        entity_type: a.entity_type,
        entity_id: a.entity_id || "-",
        reason: a.reason || "-",
        ip_address: a.ip_address || "-",
      }));
      break;
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const safeBase = `${restCode}-${params.reportType}-${stamp}`;

  if (params.format === "json") {
    const jsonString = JSON.stringify(
      {
        platform: "MISTI AGENCY — Restaurant Data Vault Export",
        restaurantCode: restCode,
        restaurantName: vault.restaurant.name,
        reportType: params.reportType,
        exportReason: params.reason,
        exportedAt: new Date().toISOString(),
        rowCount: rows.length,
        data: rows,
      },
      null,
      2
    );
    return {
      buffer: Buffer.from(jsonString, "utf8"),
      contentType: "application/json; charset=utf-8",
      fileName: `${safeBase}.json`,
      rowCount: rows.length,
    };
  }

  if (params.format === "csv") {
    const csv = rowsToCsv(rows);
    return {
      buffer: Buffer.from(csv, "utf8"),
      contentType: "text/csv; charset=utf-8",
      fileName: `${safeBase}.csv`,
      rowCount: rows.length,
    };
  }

  if (params.format === "xlsx") {
    const wb = XLSX.utils.book_new();
    const sheetRows =
      rows.length > 0 ? rows : [{ info: "No records matched the selected filter." }];
    const ws = XLSX.utils.json_to_sheet(sheetRows);
    XLSX.utils.book_append_sheet(wb, ws, title.slice(0, 30));
    const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return {
      buffer: Buffer.from(buf),
      contentType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: `${safeBase}.xlsx`,
      rowCount: rows.length,
    };
  }

  // Default: PDF
  const pdfBuf = rowsToPdf({
    title,
    restaurantName: vault.restaurant.name,
    restaurantCode: restCode,
    reason: params.reason,
    rows,
  });

  return {
    buffer: pdfBuf,
    contentType: "application/pdf",
    fileName: `${safeBase}.pdf`,
    rowCount: rows.length,
  };
}
