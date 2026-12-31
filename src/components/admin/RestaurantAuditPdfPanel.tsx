"use client";

import { useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import {
  Building2,
  Calendar,
  Download,
  FileText,
  Loader2,
  Receipt,
  Search,
} from "lucide-react";

interface RestaurantOption {
  id: string;
  name: string;
  slug: string;
  status: string;
}

interface SaleItemSnapshot {
  name?: string;
  itemName?: string;
  item_name?: string;
  quantity?: number;
  qty?: number;
  unitPrice?: number;
  unit_price?: number;
  price?: number;
  lineTotal?: number;
  totalPrice?: number;
  total?: number;
}

interface AuditBill {
  id: string;
  billNumber: string;
  tableNumber: string;
  tableZone: string;
  subtotal: number;
  discountAmount: number;
  serviceChargeAmount: number;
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
  createdAt: string;
  items: SaleItemSnapshot[];
}

interface RestaurantAuditBundle {
  restaurant: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
    country_code: string | null;
    status: string;
    created_at: string;
  };
  settings: {
    currency_code: string;
    currency_symbol: string;
    gst_enabled: boolean;
    tax_percent: number;
    gstin: string | null;
    tax_label: string;
  };
  subscription: {
    plan_name: string | null;
    plan_code: string | null;
    status: string | null;
    billing_cycle: string | null;
    current_period_end: string | null;
  } | null;
  branches: Array<{
    branch_code: string | null;
    branch_name: string;
    city: string | null;
    manager_name: string | null;
    status: string;
    is_primary: boolean;
  }>;
  staff: Array<{
    fullName: string;
    email: string;
    roleCode: string;
    isActive: boolean;
  }>;
  bills: AuditBill[];
  auditLogs: Array<{
    id: string;
    actor_role: string | null;
    action: string;
    entity_type: string;
    ip_address: string | null;
    created_at: string;
  }>;
  summary: {
    totalBills: number;
    paidBills: number;
    totalRevenue: number;
    totalTax: number;
    cashTotal: number;
    onlineTotal: number;
  };
}

function pdfCurrency(code: string, amount: number): string {
  const c = (code || "INR").toUpperCase();
  const prefix =
    c === "INR" ? "Rs. " : c === "USD" ? "$ " : `${c} `;
  return `${prefix}${Number(amount || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function RestaurantAuditPdfPanel() {
  const [restaurants, setRestaurants] = useState<RestaurantOption[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [billSearch, setBillSearch] = useState("");
  const [bundle, setBundle] = useState<RestaurantAuditBundle | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingData, setLoadingData] = useState(false);

  useEffect(() => {
    fetch("/api/admin/audit-export", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.restaurants) {
          setRestaurants(d.restaurants);
          if (d.restaurants.length > 0) {
            setSelectedId(d.restaurants[0].id);
          }
        }
      })
      .finally(() => setLoadingList(false));
  }, []);

  async function loadRestaurantBundle(id: string, from = fromDate, to = toDate) {
    if (!id) return;
    setLoadingData(true);
    try {
      const params = new URLSearchParams({ restaurantId: id });
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const res = await fetch(`/api/admin/audit-export?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        setBundle(await res.json());
      }
    } finally {
      setLoadingData(false);
    }
  }

  useEffect(() => {
    if (selectedId) {
      void loadRestaurantBundle(selectedId);
    }
  }, [selectedId]);

  const filteredBills = useMemo(() => {
    if (!bundle) return [];
    const q = billSearch.trim().toLowerCase();
    if (!q) return bundle.bills;
    return bundle.bills.filter(
      (b) =>
        b.billNumber.toLowerCase().includes(q) ||
        (b.customerName || "").toLowerCase().includes(q) ||
        (b.customerPhone || "").toLowerCase().includes(q) ||
        b.tableNumber.toLowerCase().includes(q) ||
        b.paymentMethod.toLowerCase().includes(q)
    );
  }, [bundle, billSearch]);

  function downloadFullRestaurantPdf() {
    if (!bundle) return;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210;
    const margin = 14;
    const contentW = pageW - margin * 2;
    let y = 16;

    const ensureSpace = (needed: number) => {
      if (y + needed > 280) {
        doc.addPage();
        y = 18;
      }
    };

    const drawSectionHeader = (title: string) => {
      ensureSpace(14);
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentW, 8, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(title, margin + 3, y + 5.5);
      y += 12;
    };

    // Header Banner
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 34, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(255, 255, 255);
    doc.text("MISTI AGENCY • FULL RESTAURANT AUDIT REPORT", margin, 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Restaurant: ${bundle.restaurant.name} (${bundle.restaurant.slug})   |   Generated: ${new Date().toLocaleString()}`,
      margin,
      22
    );
    if (fromDate || toDate) {
      doc.text(
        `Date Filter: ${fromDate || "Start"} to ${toDate || "Today"}`,
        margin,
        28
      );
    }
    y = 42;

    // 1. Profile & Subscription
    drawSectionHeader("1. Restaurant Profile & Subscription");
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    const cur = bundle.settings.currency_code || "INR";
    const profileLines = [
      `Name: ${bundle.restaurant.name}   |   Status: ${String(bundle.restaurant.status).toUpperCase()}`,
      `Phone: ${bundle.restaurant.phone || "-"}   |   Tax ID (${bundle.settings.tax_label || "GST"}): ${bundle.settings.gstin || "-"}`,
      `Address: ${bundle.restaurant.address || "-"}`,
      `Active Plan: ${bundle.subscription?.plan_name || "Default / Trial"} (${bundle.subscription?.status || "-"})   |   Cycle: ${bundle.subscription?.billing_cycle || "-"}`,
    ];
    for (const line of profileLines) {
      const wrapped = doc.splitTextToSize(line, contentW);
      ensureSpace(wrapped.length * 5);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 5;
    }
    y += 4;

    // 2. Financial Summary
    drawSectionHeader("2. Sales & Financial Summary");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    const summaryRows = [
      `Total Bills: ${bundle.summary.totalBills} (Paid: ${bundle.summary.paidBills})`,
      `Total Paid Revenue: ${pdfCurrency(cur, bundle.summary.totalRevenue)}`,
      `Total Tax Collected: ${pdfCurrency(cur, bundle.summary.totalTax)}`,
      `Cash Sales: ${pdfCurrency(cur, bundle.summary.cashTotal)}   |   Online/UPI Sales: ${pdfCurrency(cur, bundle.summary.onlineTotal)}`,
    ];
    for (const row of summaryRows) {
      ensureSpace(6);
      doc.text(row, margin, y);
      y += 5.5;
    }
    y += 4;

    // 3. Branches
    drawSectionHeader(`3. Restaurant Branches (${bundle.branches.length})`);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    if (bundle.branches.length === 0) {
      doc.text("No branch records found.", margin, y);
      y += 6;
    } else {
      for (const br of bundle.branches) {
        ensureSpace(6);
        doc.text(
          `- ${br.branch_name}${br.is_primary ? " [MAIN]" : ""} | Code: ${br.branch_code || "-"} | City: ${br.city || "-"} | Manager: ${br.manager_name || "-"} | Status: ${br.status}`,
          margin,
          y,
          { maxWidth: contentW }
        );
        y += 5.5;
      }
    }
    y += 4;

    // 4. Staff
    drawSectionHeader(`4. Owner & Staff Accounts (${bundle.staff.length})`);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    for (const st of bundle.staff) {
      ensureSpace(6);
      doc.text(
        `- ${st.fullName} (${String(st.roleCode).toUpperCase()}) | ${st.email} | ${st.isActive ? "Active" : "Inactive"}`,
        margin,
        y,
        { maxWidth: contentW }
      );
      y += 5.5;
    }
    y += 4;

    // 5. Complete Sales Register
    drawSectionHeader(`5. Complete Sales / Bills Register (${bundle.bills.length})`);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text("Bill #", margin, y);
    doc.text("Date", margin + 32, y);
    doc.text("Table", margin + 68, y);
    doc.text("Method", margin + 86, y);
    doc.text("Status", margin + 112, y);
    doc.text("Tax", margin + 135, y);
    doc.text("Grand Total", pageW - margin, y, { align: "right" });
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageW - margin, y);
    y += 4.5;

    doc.setFont("helvetica", "normal");
    for (const b of bundle.bills) {
      ensureSpace(6.5);
      const dt = new Date(b.paidAt || b.createdAt).toLocaleDateString();
      doc.text(b.billNumber.slice(0, 16), margin, y);
      doc.text(dt, margin + 32, y);
      doc.text(String(b.tableNumber).slice(0, 8), margin + 68, y);
      doc.text(String(b.paymentMethod).toUpperCase().slice(0, 10), margin + 86, y);
      doc.text(String(b.paymentStatus).toUpperCase().slice(0, 10), margin + 112, y);
      doc.text(pdfCurrency(cur, b.taxAmount), margin + 135, y);
      doc.text(pdfCurrency(cur, b.grandTotal), pageW - margin, y, { align: "right" });
      y += 5.5;
    }
    y += 5;

    // 6. Audit Logs
    drawSectionHeader(`6. System Audit Trail (${bundle.auditLogs.length} latest)`);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    for (const log of bundle.auditLogs.slice(0, 80)) {
      ensureSpace(6);
      const line = `${new Date(log.created_at).toLocaleString()} | ${log.actor_role || "system"} | ${log.action} (${log.entity_type}) | IP: ${log.ip_address || "-"}`;
      const wrapped = doc.splitTextToSize(line, contentW);
      doc.text(wrapped, margin, y);
      y += wrapped.length * 4.5 + 1;
    }

    // Page Footer Numbers
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Misti Agency • Misti QR Cafe Official Audit Export — Page ${i} of ${totalPages}`,
        pageW / 2,
        291,
        { align: "center" }
      );
    }

    doc.save(`${bundle.restaurant.slug}-full-audit-data.pdf`);
  }

  function downloadSingleSalePdf(bill: AuditBill) {
    if (!bundle) return;
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageW = 210;
    const margin = 16;
    const cur = bundle.settings.currency_code || "INR";

    // Header
    doc.setFillColor(15, 23, 42);
    doc.rect(0, 0, pageW, 32, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    doc.setTextColor(255, 255, 255);
    doc.text("MISTI QR CAFE • SINGLE SALE AUDIT RECEIPT", margin, 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `${bundle.restaurant.name}   |   Bill #: ${bill.billNumber}`,
      margin,
      23
    );

    let y = 42;
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10.5);
    doc.text("Sale & Restaurant Details", margin, y);
    y += 6;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    const meta = [
      `Restaurant: ${bundle.restaurant.name} (${bundle.restaurant.phone || "-"})`,
      `Address: ${bundle.restaurant.address || "-"}`,
      `${bundle.settings.tax_label || "GST"} ID: ${bundle.settings.gstin || "-"}`,
      `Bill Number: ${bill.billNumber}   |   Date & Time: ${new Date(bill.paidAt || bill.createdAt).toLocaleString()}`,
      `Table: ${bill.tableNumber} (${bill.tableZone})   |   Status: ${bill.paymentStatus.toUpperCase()}`,
      `Payment Method: ${bill.paymentMethod.toUpperCase()}${bill.paymentReference ? `   |   Ref: ${bill.paymentReference}` : ""}`,
      `Customer: ${bill.customerName || "Walk-in Guest"}${bill.customerPhone ? ` (${bill.customerPhone})` : ""}`,
    ];
    for (const line of meta) {
      doc.text(line, margin, y, { maxWidth: pageW - margin * 2 });
      y += 5.5;
    }

    y += 6;
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y, pageW - margin * 2, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("Item Name", margin + 3, y + 5.5);
    doc.text("Qty", margin + 105, y + 5.5);
    doc.text("Unit Price", margin + 125, y + 5.5);
    doc.text("Amount", pageW - margin - 3, y + 5.5, { align: "right" });
    y += 12;

    doc.setFont("helvetica", "normal");
    if (bill.items.length === 0) {
      doc.text("Order items summary stored on bill total.", margin + 3, y);
      y += 7;
    } else {
      for (const item of bill.items) {
        if (y > 265) {
          doc.addPage();
          y = 20;
        }
        const name = item.name || item.itemName || item.item_name || "Menu Item";
        const qty = Number(item.quantity ?? item.qty ?? 1);
        const unit = Number(item.unitPrice ?? item.unit_price ?? item.price ?? 0);
        const total = Number(
          item.lineTotal ?? item.totalPrice ?? item.total ?? qty * unit
        );
        doc.text(String(name).slice(0, 48), margin + 3, y);
        doc.text(String(qty), margin + 105, y);
        doc.text(pdfCurrency(cur, unit), margin + 125, y);
        doc.text(pdfCurrency(cur, total), pageW - margin - 3, y, { align: "right" });
        y += 6;
      }
    }

    y += 4;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageW - margin, y);
    y += 7;

    const addTotalRow = (label: string, val: string, bold = false) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(bold ? 11.5 : 9.5);
      doc.text(label, margin + 95, y);
      doc.text(val, pageW - margin - 3, y, { align: "right" });
      y += bold ? 8 : 6;
    };

    addTotalRow("Subtotal:", pdfCurrency(cur, bill.subtotal));
    if (bill.discountAmount > 0) {
      addTotalRow("Discount:", `- ${pdfCurrency(cur, bill.discountAmount)}`);
    }
    if (bill.serviceChargeAmount > 0) {
      addTotalRow("Service Charge:", pdfCurrency(cur, bill.serviceChargeAmount));
    }
    if (bill.taxAmount > 0) {
      addTotalRow(
        `${bundle.settings.tax_label || "GST"} (${bill.taxPercent}%):`,
        pdfCurrency(cur, bill.taxAmount)
      );
    }
    addTotalRow("GRAND TOTAL:", pdfCurrency(cur, bill.grandTotal), true);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated via Misti Agency Audit Center • ${new Date().toLocaleString()}`,
      pageW / 2,
      286,
      { align: "center" }
    );

    doc.save(`${bundle.restaurant.slug}-${bill.billNumber}.pdf`);
  }

  return (
    <div className="mb-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <FileText className="h-5 w-5 text-blue-600" />
            Restaurant Audit PDF Export Center (Full Data + Single Sale)
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Download a restaurant&apos;s complete audit data in one PDF, or export any single sale/bill individually as a PDF receipt.
          </p>
        </div>

        <button
          type="button"
          onClick={downloadFullRestaurantPdf}
          disabled={!bundle || loadingData}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50 sm:text-sm"
        >
          <Download className="h-4 w-4" />
          Download Full Restaurant PDF
        </button>
      </div>

      {/* Filters */}
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
            <Building2 className="h-3.5 w-3.5" />
            Select Restaurant
          </label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            disabled={loadingList}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
          >
            {restaurants.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.slug})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
            <Calendar className="h-3.5 w-3.5" />
            From Date
          </label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              void loadRestaurantBundle(selectedId, e.target.value, toDate);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>

        <div>
          <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-600">
            <Calendar className="h-3.5 w-3.5" />
            To Date
          </label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              void loadRestaurantBundle(selectedId, fromDate, e.target.value);
            }}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
          />
        </div>
      </div>

      {/* Quick Summary Cards */}
      {loadingData ? (
        <div className="flex items-center justify-center py-8 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading restaurant audit data &amp; sales...
        </div>
      ) : bundle ? (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Total Bills
              </p>
              <p className="mt-1 text-xl font-black text-slate-900">
                {bundle.summary.totalBills}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Paid Revenue
              </p>
              <p className="mt-1 text-xl font-black text-emerald-700">
                {pdfCurrency(bundle.settings.currency_code, bundle.summary.totalRevenue)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Branches / Staff
              </p>
              <p className="mt-1 text-xl font-black text-slate-900">
                {bundle.branches.length} / {bundle.staff.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5">
              <p className="text-[11px] font-bold uppercase text-slate-500">
                Audit Logs
              </p>
              <p className="mt-1 text-xl font-black text-blue-700">
                {bundle.auditLogs.length}
              </p>
            </div>
          </div>

          {/* Single-Single Sale PDF Table */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-slate-900">
                <Receipt className="h-4 w-4 text-slate-600" />
                Single-Sale PDF Export ({filteredBills.length} sales)
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={billSearch}
                  onChange={(e) => setBillSearch(e.target.value)}
                  placeholder="Search bill #, table, customer..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {filteredBills.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500">
                No sales/bills recorded for this restaurant yet.
              </p>
            ) : (
              <div className="max-h-72 overflow-auto rounded-2xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                    <tr>
                      <th className="px-3.5 py-2.5">Bill #</th>
                      <th className="px-3.5 py-2.5">Date &amp; Time</th>
                      <th className="px-3.5 py-2.5">Table</th>
                      <th className="px-3.5 py-2.5">Customer</th>
                      <th className="px-3.5 py-2.5">Method</th>
                      <th className="px-3.5 py-2.5 text-right">Total</th>
                      <th className="px-3.5 py-2.5 text-right">PDF</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBills.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                          {b.billNumber}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">
                          {new Date(b.paidAt || b.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3.5 py-2.5 font-semibold text-slate-700">
                          {b.tableNumber}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">
                          {b.customerName || "Walk-in"}
                        </td>
                        <td className="px-3.5 py-2.5 uppercase font-bold text-slate-700">
                          {b.paymentMethod}
                        </td>
                        <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-900">
                          {pdfCurrency(bundle.settings.currency_code, b.grandTotal)}
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => downloadSingleSalePdf(b)}
                            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700 hover:bg-blue-100"
                          >
                            <Download className="h-3 w-3" />
                            Sale PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
