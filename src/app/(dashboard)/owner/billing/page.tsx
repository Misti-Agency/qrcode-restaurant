import { Suspense } from "react";
import { requireRestaurantRolePage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { BillingSettingsWorkspace } from "@/components/owner/BillingSettingsWorkspace";
import { OWNER_NAV_ITEMS } from "@/lib/navigation/ownerNav";
import { PlanLockedView } from "@/components/owner/PlanLockedView";
import { getRestaurantPlanLimits } from "@/lib/billing/planLimits";
import {
  decryptGatewaySecret,
  maskSecretTail,
} from "@/lib/security/secretVault";
import type {
  BillSnapshotItem,
  RestaurantBillingProfile,
  SettledBillRecord,
} from "@/types/billing";

export const dynamic = "force-dynamic";

async function OwnerBillingContent() {
  const auth = await requireRestaurantRolePage(["owner"]);
  const restaurantId = auth.membership.restaurantId;
  const admin = createAdminSupabaseClient();
  const planLimits = await getRestaurantPlanLimits(restaurantId);
  if (planLimits.featureFlags.billing_invoices === false) {
    return (
      <div className="min-h-screen bg-slate-50">
        <DashboardHeader
          title={auth.membership.restaurant.name}
          subtitle="Direct Payment Gateway (BYOK), Billing & Tax Settings"
          userName={auth.fullName}
          roleBadge="OWNER"
          accentColor={auth.membership.restaurant.primaryColor}
          navItems={OWNER_NAV_ITEMS}
        />
        <PlanLockedView
          featureName="Billing, Tax Invoices & Payment Gateway"
          requiredPlan="Growth Plan"
          currentPlanName={planLimits.planName}
          description="Advanced Billing, GST/Tax Invoice Management, and Direct Online Payment Gateway setup are included in Growth, Pro & Enterprise Plans."
        />
      </div>
    );
  }

  const [restRes, settingsRes, billsRes] = await Promise.all([
    admin
      .from("restaurants")
      .select("name, phone, address")
      .eq("id", restaurantId)
      .single(),
    admin
      .from("restaurant_settings")
      .select(
        "country_code, currency_code, currency_symbol, timezone, tax_label, tax_id_label, gst_enabled, tax_percent, service_charge_percent, gstin, bill_footer_note, pay_first_enabled, upi_id, upi_payee_name, payment_gateway, gateway_mode, gateway_key_id, gateway_key_secret_enc, allow_table_online_pay, allow_table_cash_pay"
      )
      .eq("restaurant_id", restaurantId)
      .maybeSingle(),
    admin
      .from("bills")
      .select(
        `
        id,
        bill_number,
        table_id,
        subtotal,
        discount_amount,
        service_charge_percent,
        service_charge_amount,
        gst_enabled,
        tax_percent,
        tax_amount,
        grand_total,
        payment_status,
        payment_method,
        payment_reference,
        customer_name,
        customer_phone,
        notes,
        paid_at,
        created_at,
        items_snapshot,
        restaurant_tables ( table_number, zone )
      `
      )
      .eq("restaurant_id", restaurantId)
      .eq("payment_status", "paid")
      .order("paid_at", { ascending: false })
      .limit(50),
  ]);

  const settings = settingsRes.data;
  const profile: RestaurantBillingProfile = {
    name: restRes.data?.name || auth.membership.restaurant.name,
    phone: restRes.data?.phone ?? null,
    address: restRes.data?.address ?? null,
    countryCode: settings?.country_code || "IN",
    currencyCode: settings?.currency_code || "INR",
    currencySymbol: settings?.currency_symbol || "₹",
    timezone: settings?.timezone || "Asia/Kolkata",
    taxLabel: settings?.tax_label || "GST",
    taxIdLabel: settings?.tax_id_label || "GSTIN",
    gstEnabled: Boolean(settings?.gst_enabled),
    taxPercent: Number(settings?.tax_percent) || 0,
    serviceChargePercent: Number(settings?.service_charge_percent) || 0,
    gstin: settings?.gstin ?? null,
    billFooterNote:
      settings?.bill_footer_note || "Thank you for dining with us! Visit again.",
    payFirstEnabled: Boolean(settings?.pay_first_enabled),
    upiId: settings?.upi_id ?? null,
    upiPayeeName: settings?.upi_payee_name ?? null,
  };

  const plainSecret = decryptGatewaySecret(settings?.gateway_key_secret_enc);
  const gatewayConfig = {
    paymentGateway:
      (settings?.payment_gateway as "none" | "razorpay" | "stripe") || "none",
    gatewayMode: (settings?.gateway_mode as "test" | "live") || "test",
    gatewayKeyId: settings?.gateway_key_id || "",
    hasSecret: Boolean(settings?.gateway_key_secret_enc),
    maskedSecret: maskSecretTail(plainSecret),
    allowTableOnlinePay: settings?.allow_table_online_pay !== false,
    allowTableCashPay: settings?.allow_table_cash_pay !== false,
  };

  const recentBills: SettledBillRecord[] = (billsRes.data || []).map((b) => {
    const tbl = Array.isArray(b.restaurant_tables)
      ? b.restaurant_tables[0]
      : b.restaurant_tables;
    return {
      id: b.id,
      billNumber: b.bill_number || `BILL-${b.id.slice(0, 6).toUpperCase()}`,
      tableId: b.table_id ?? null,
      tableNumber: tbl?.table_number || "-",
      tableZone: tbl?.zone || "Main Hall",
      subtotal: Number(b.subtotal) || 0,
      discountAmount: Number(b.discount_amount) || 0,
      serviceChargePercent: Number(b.service_charge_percent) || 0,
      serviceChargeAmount: Number(b.service_charge_amount) || 0,
      gstEnabled: Boolean(b.gst_enabled),
      taxPercent: Number(b.tax_percent) || 0,
      taxAmount: Number(b.tax_amount) || 0,
      grandTotal: Number(b.grand_total) || 0,
      paymentStatus: b.payment_status,
      paymentMethod: b.payment_method,
      paymentReference: b.payment_reference ?? null,
      customerName: b.customer_name ?? null,
      customerPhone: b.customer_phone ?? null,
      notes: b.notes ?? null,
      paidAt: b.paid_at || b.created_at,
      items: Array.isArray(b.items_snapshot)
        ? (b.items_snapshot as BillSnapshotItem[])
        : [],
    };
  });

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={auth.membership.restaurant.name}
        subtitle="Direct Payment Gateway (BYOK), Billing & Tax Settings"
        userName={auth.fullName}
        roleBadge="OWNER"
        accentColor={auth.membership.restaurant.primaryColor}
        navItems={OWNER_NAV_ITEMS}
      />
      <BillingSettingsWorkspace
        profile={profile}
        recentBills={recentBills}
        gatewayConfig={gatewayConfig}
      />
    </div>
  );
}

export default function OwnerBillingPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading Billing &amp; Gateway Settings...
        </div>
      }
    >
      <OwnerBillingContent />
    </Suspense>
  );
}
