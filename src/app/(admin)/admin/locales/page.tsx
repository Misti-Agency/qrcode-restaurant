import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import {
  AdminLocalesWorkspace,
  type AdminRestaurantLocaleRow,
} from "@/components/admin/AdminLocalesWorkspace";
import { decryptGatewaySecret } from "@/lib/security/secretVault";

export const dynamic = "force-dynamic";

export default async function AdminLocalesPage() {
  const admin = createAdminSupabaseClient();

  const { data: restaurants } = await admin
    .from("restaurants")
    .select(
      `
      id,
      name,
      slug,
      status,
      restaurant_settings (
        country_code,
        currency_code,
        currency_symbol,
        timezone,
        tax_label,
        tax_id_label,
        tax_percent,
        payment_gateway,
        gateway_mode,
        gateway_key_id,
        gateway_key_secret_enc,
        pay_first_enabled,
        upi_id,
        upi_payee_name,
        allow_table_online_pay,
        allow_table_cash_pay
      )
    `
    )
    .order("created_at", { ascending: false });

  const rows: AdminRestaurantLocaleRow[] = (restaurants || []).map((r) => {
    const s = Array.isArray(r.restaurant_settings)
      ? r.restaurant_settings[0]
      : r.restaurant_settings;
    return {
      restaurantId: r.id,
      name: r.name,
      slug: r.slug,
      status: r.status,
      countryCode: s?.country_code || "IN",
      currencyCode: s?.currency_code || "INR",
      currencySymbol: s?.currency_symbol || "₹",
      timezone: s?.timezone || "Asia/Kolkata",
      taxLabel: s?.tax_label || "GST",
      taxIdLabel: s?.tax_id_label || "GSTIN",
      taxPercent: Number(s?.tax_percent) || 5,
      paymentGateway: s?.payment_gateway || "none",
      gatewayMode: s?.gateway_mode || "test",
      gatewayKeyId: s?.gateway_key_id ?? null,
      gatewayKeySecret: decryptGatewaySecret(s?.gateway_key_secret_enc),
      payFirstEnabled: Boolean(s?.pay_first_enabled),
      upiId: s?.upi_id ?? null,
      upiPayeeName: s?.upi_payee_name ?? null,
      allowTableOnlinePay: s?.allow_table_online_pay !== false,
      allowTableCashPay: s?.allow_table_cash_pay !== false,
    };
  });

  return <AdminLocalesWorkspace initialRows={rows} />;
}
