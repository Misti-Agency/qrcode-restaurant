import { NextResponse } from "next/server";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const { id } = await context.params;
  const { searchParams } = new URL(request.url);
  const exportType = searchParams.get("type") === "orders" ? "orders" : "bills";
  const admin = createAdminSupabaseClient();

  const { data: restaurant } = await admin
    .from("restaurants")
    .select("slug, name")
    .eq("id", id)
    .maybeSingle();

  if (!restaurant) {
    return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
  }

  if (exportType === "orders") {
    const { data: orders } = await admin
      .from("orders")
      .select(
        "order_number, status, subtotal, customer_notes, rejection_reason, created_at, restaurant_tables(table_number)"
      )
      .eq("restaurant_id", id)
      .order("created_at", { ascending: false })
      .limit(5000);

    const header = [
      "Order Number",
      "Table",
      "Status",
      "Subtotal",
      "Customer Notes",
      "Rejection Reason",
      "Created At (UTC)",
    ];

    const rows = (orders || []).map((o) => {
      const tbl = Array.isArray(o.restaurant_tables)
        ? o.restaurant_tables[0]
        : o.restaurant_tables;
      return [
        o.order_number,
        tbl?.table_number || "",
        o.status,
        o.subtotal,
        o.customer_notes || "",
        o.rejection_reason || "",
        o.created_at,
      ]
        .map(csvCell)
        .join(",");
    });

    const csv = [header.join(","), ...rows].join("\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${restaurant.slug}-orders.csv"`,
      },
    });
  }

  const { data: bills } = await admin
    .from("bills")
    .select(
      "bill_number, gstin_snapshot, subtotal, discount_amount, service_charge_amount, tax_percent, tax_amount, cgst_amount, sgst_amount, grand_total, payment_status, payment_method, paid_at, created_at"
    )
    .eq("restaurant_id", id)
    .order("created_at", { ascending: false })
    .limit(5000);

  const header = [
    "Bill Number",
    "GSTIN",
    "Subtotal",
    "Discount",
    "Service Charge",
    "Tax %",
    "Tax Total",
    "CGST",
    "SGST",
    "Grand Total",
    "Payment Status",
    "Payment Method",
    "Paid At (UTC)",
    "Created At (UTC)",
  ];

  const rows = (bills || []).map((b) =>
    [
      b.bill_number,
      b.gstin_snapshot || "",
      b.subtotal,
      b.discount_amount,
      b.service_charge_amount,
      b.tax_percent,
      b.tax_amount,
      b.cgst_amount,
      b.sgst_amount,
      b.grand_total,
      b.payment_status,
      b.payment_method || "",
      b.paid_at || "",
      b.created_at,
    ]
      .map(csvCell)
      .join(",")
  );

  const csv = [header.join(","), ...rows].join("\n");
  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${restaurant.slug}-bills-gst.csv"`,
    },
  });
}
