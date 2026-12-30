import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdminApi } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getClientIpFromHeaders, writeAuditLog } from "@/lib/audit";

export const dynamic = "force-dynamic";

const updateRestaurantTaxSchema = z.object({
  action: z.literal("update_restaurant_tax"),
  restaurantId: z.string().uuid(),
  gstEnabled: z.boolean(),
  taxLabel: z.string().trim().min(1).max(25),
  taxIdLabel: z.string().trim().min(1).max(25),
  taxPercent: z.number().min(0).max(40),
  stateTaxLabel: z.string().trim().max(25).optional().nullable(),
  stateTaxPercent: z.number().min(0).max(30).default(0),
  taxPricingMode: z.enum(["exclusive", "inclusive"]).default("exclusive"),
  gstin: z.string().trim().max(35).optional().nullable(),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{2,12}$/, "Invoice prefix must be 2-12 uppercase letters/numbers.")
    .default("INV"),
});

const createTaxRecordSchema = z.object({
  action: z.literal("create_tax_record"),
  taxDomain: z.enum(["restaurant_order_tax", "misti_subscription_tax"]),
  restaurantId: z.string().uuid().optional().nullable(),
  countryCode: z.string().trim().min(2).max(5).default("IN"),
  taxLabel: z.string().trim().min(1).max(25),
  taxRegistrationNumber: z.string().trim().max(40).optional().nullable(),
  currencyCode: z.string().trim().min(3).max(5).default("INR"),
  taxableAmount: z.number().min(0),
  taxAmount: z.number().min(0),
  periodStart: z.string().trim().min(8),
  periodEnd: z.string().trim().min(8),
  filingStatus: z.enum(["recorded", "filed", "verified", "amended"]).default("recorded"),
  notes: z.string().trim().max(240).optional().default(""),
});

const postSchema = z.discriminatedUnion("action", [
  updateRestaurantTaxSchema,
  createTaxRecordSchema,
]);

export async function GET() {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  const admin = createAdminSupabaseClient();
  const [restRes, billsRes, subPayRes, recordsRes] = await Promise.all([
    admin
      .from("restaurants")
      .select(
        `
        id, restaurant_code, name, country_code, status,
        restaurant_settings (
          currency_code, currency_symbol, gst_enabled, tax_label, tax_id_label,
          tax_percent, state_tax_label, state_tax_percent, tax_pricing_mode,
          gstin, invoice_prefix
        )
      `
      )
      .order("name", { ascending: true }),
    admin
      .from("bills")
      .select("restaurant_id, currency_code, subtotal, tax_amount, grand_total, payment_status")
      .eq("payment_status", "paid"),
    admin
      .from("subscription_payments")
      .select("restaurant_id, currency_code, subtotal_minor, tax_label, tax_minor, amount_minor, status, invoice_number, paid_at, created_at, restaurants ( name, restaurant_code )")
      .eq("status", "paid")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("tax_records")
      .select("*, restaurants ( name, restaurant_code )")
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  // Summarize Restaurant Food-Order Tax by Currency (STRICTLY SEPARATE FROM SUBSCRIPTION TAX)
  const restaurantTaxByCurrency: Record<
    string,
    { taxable: number; taxCollected: number; gross: number; invoices: number }
  > = {};
  for (const b of billsRes.data || []) {
    const curr = (b.currency_code || "INR").toUpperCase();
    if (!restaurantTaxByCurrency[curr]) {
      restaurantTaxByCurrency[curr] = {
        taxable: 0,
        taxCollected: 0,
        gross: 0,
        invoices: 0,
      };
    }
    restaurantTaxByCurrency[curr].taxable = Number(
      (restaurantTaxByCurrency[curr].taxable + (Number(b.subtotal) || 0)).toFixed(2)
    );
    restaurantTaxByCurrency[curr].taxCollected = Number(
      (restaurantTaxByCurrency[curr].taxCollected + (Number(b.tax_amount) || 0)).toFixed(2)
    );
    restaurantTaxByCurrency[curr].gross = Number(
      (restaurantTaxByCurrency[curr].gross + (Number(b.grand_total) || 0)).toFixed(2)
    );
    restaurantTaxByCurrency[curr].invoices += 1;
  }

  // Summarize Misti Agency Subscription Tax by Currency
  const mistiTaxByCurrency: Record<
    string,
    { taxable: number; taxCollected: number; gross: number; invoices: number }
  > = {};
  for (const sp of subPayRes.data || []) {
    const curr = (sp.currency_code || "INR").toUpperCase();
    if (!mistiTaxByCurrency[curr]) {
      mistiTaxByCurrency[curr] = {
        taxable: 0,
        taxCollected: 0,
        gross: 0,
        invoices: 0,
      };
    }
    const taxable = (Number(sp.subtotal_minor) || 0) / 100;
    const tax = (Number(sp.tax_minor) || 0) / 100;
    const gross = (Number(sp.amount_minor) || 0) / 100;
    mistiTaxByCurrency[curr].taxable = Number(
      (mistiTaxByCurrency[curr].taxable + taxable).toFixed(2)
    );
    mistiTaxByCurrency[curr].taxCollected = Number(
      (mistiTaxByCurrency[curr].taxCollected + tax).toFixed(2)
    );
    mistiTaxByCurrency[curr].gross = Number(
      (mistiTaxByCurrency[curr].gross + gross).toFixed(2)
    );
    mistiTaxByCurrency[curr].invoices += 1;
  }

  const restaurants = (restRes.data || []).map((r) => {
    const s = Array.isArray(r.restaurant_settings)
      ? r.restaurant_settings[0]
      : r.restaurant_settings;
    return {
      restaurantId: r.id,
      restaurantCode: r.restaurant_code || "REST",
      name: r.name,
      countryCode: r.country_code || "IN",
      currencyCode: s?.currency_code || "INR",
      gstEnabled: Boolean(s?.gst_enabled),
      taxLabel: s?.tax_label || "GST",
      taxIdLabel: s?.tax_id_label || "GSTIN",
      taxPercent: Number(s?.tax_percent) || 0,
      stateTaxLabel: s?.state_tax_label || "",
      stateTaxPercent: Number(s?.state_tax_percent) || 0,
      taxPricingMode: (s?.tax_pricing_mode as "exclusive" | "inclusive") || "exclusive",
      gstin: s?.gstin || "",
      invoicePrefix: s?.invoice_prefix || "INV",
    };
  });

  return NextResponse.json({
    ok: true,
    restaurants,
    restaurantTaxByCurrency,
    mistiTaxByCurrency,
    subscriptionInvoices: subPayRes.data || [],
    taxRecords: recordsRes.data || [],
  });
}

export async function POST(request: Request) {
  const guard = await requireSuperAdminApi();
  if (!guard.ok) {
    return NextResponse.json({ error: guard.error }, { status: guard.status });
  }

  try {
    const body = await request.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid tax payload." },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const admin = createAdminSupabaseClient();
    const ip = getClientIpFromHeaders(request.headers);

    if (d.action === "update_restaurant_tax") {
      const { error } = await admin
        .from("restaurant_settings")
        .update({
          gst_enabled: d.gstEnabled,
          tax_label: d.taxLabel,
          tax_id_label: d.taxIdLabel,
          tax_percent: d.taxPercent,
          state_tax_label: d.stateTaxLabel || null,
          state_tax_percent: d.stateTaxPercent,
          tax_pricing_mode: d.taxPricingMode,
          gstin: d.gstin ? d.gstin.toUpperCase() : null,
          invoice_prefix: d.invoicePrefix,
        })
        .eq("restaurant_id", d.restaurantId);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await writeAuditLog({
        restaurantId: d.restaurantId,
        actorId: guard.auth.userId,
        actorRole: "super_admin",
        action: "tax.settings_updated",
        entityType: "restaurant_settings",
        entityId: d.restaurantId,
        metadata: {
          taxLabel: d.taxLabel,
          taxPercent: d.taxPercent,
          taxPricingMode: d.taxPricingMode,
          invoicePrefix: d.invoicePrefix,
        },
        ipAddress: ip,
      });

      return NextResponse.json({ ok: true });
    }

    // create_tax_record
    const { data, error } = await admin
      .from("tax_records")
      .insert({
        tax_domain: d.taxDomain,
        restaurant_id: d.restaurantId || null,
        country_code: d.countryCode.toUpperCase(),
        tax_label: d.taxLabel,
        tax_registration_number: d.taxRegistrationNumber || null,
        currency_code: d.currencyCode.toUpperCase(),
        taxable_amount: d.taxableAmount,
        tax_amount: d.taxAmount,
        period_start: d.periodStart,
        period_end: d.periodEnd,
        filing_status: d.filingStatus,
        notes: d.notes || null,
        created_by: guard.auth.userId,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      restaurantId: d.restaurantId || null,
      actorId: guard.auth.userId,
      actorRole: "super_admin",
      action: "tax_record.created",
      entityType: "tax_record",
      entityId: data.id,
      metadata: {
        taxDomain: d.taxDomain,
        currency: d.currencyCode,
        taxAmount: d.taxAmount,
      },
      ipAddress: ip,
    });

    return NextResponse.json({ ok: true, record: data }, { status: 201 });
  } catch (err) {
    console.error("Tax API error:", err);
    return NextResponse.json({ error: "Failed to save tax update." }, { status: 500 });
  }
}
