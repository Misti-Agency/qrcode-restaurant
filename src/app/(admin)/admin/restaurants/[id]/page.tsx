import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Lock,
  Receipt,
  ScrollText,
  ShoppingBag,
  Users,
} from "lucide-react";
import { requireSuperAdminPage } from "@/lib/auth/guards";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { SalesAnalyticsSection } from "@/components/charts/SalesAnalyticsSection";
import { AdminRestaurantEditForm } from "@/components/admin/AdminRestaurantEditForm";
import { computeSalesAnalytics } from "@/lib/analytics/sales";
import { isSyntheticAuthEmail } from "@/lib/auth/username";
import type { SecurityMode, SupportedLocale } from "@/types/database";

interface RestaurantDetailPageProps {
  params: Promise<{ id: string }>;
}

async function RestaurantDetailContent({ params }: RestaurantDetailPageProps) {
  const auth = await requireSuperAdminPage();
  const { id } = await params;
  const admin = createAdminSupabaseClient();

  const [restRes, settingsRes, staffRes, ordersRes, billsRes, reservedRes, auditsRes] =
    await Promise.all([
      admin.from("restaurants").select("*").eq("id", id).maybeSingle(),
      admin
        .from("restaurant_settings")
        .select("*")
        .eq("restaurant_id", id)
        .maybeSingle(),
      admin
        .from("restaurant_members")
        .select(
          "id, user_id, role_code, is_active, deleted_at, created_at, profiles(full_name, username, email)"
        )
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false }),
      admin
        .from("orders")
        .select(
          "id, order_number, status, subtotal, customer_notes, rejection_reason, created_at, restaurant_tables(table_number), order_items(item_name_snapshot, quantity, line_total)"
        )
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(100),
      admin
        .from("bills")
        .select("*")
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(500),
      admin
        .from("reserved_usernames")
        .select("username, status, reserved_at")
        .eq("restaurant_id", id)
        .order("reserved_at", { ascending: false }),
      admin
        .from("audit_logs")
        .select("id, action, actor_role, entity_type, metadata, created_at")
        .eq("restaurant_id", id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

  if (!restRes.data || !settingsRes.data) {
    notFound();
  }

  const rest = restRes.data;
  const settings = settingsRes.data;
  const staffRows = staffRes.data || [];
  const orders = ordersRes.data || [];
  const bills = billsRes.data || [];
  const reserved = reservedRes.data || [];
  const audits = auditsRes.data || [];
  const cafeAnalytics = computeSalesAnalytics(bills);

  return (
    <div className="min-h-screen bg-slate-50">
      <DashboardHeader
        title={`Control: ${rest.name}`}
        subtitle={`Super Admin Full Oversight • /r/${rest.slug}`}
        userName={auth.fullName}
        roleBadge="SUPER ADMIN"
        accentColor="#0f172a"
        navItems={[
          { label: "All Cafes", href: "/admin" },
          { label: "Live Sales Chart", href: `#cafe-charts` },
          { label: "Edit Cafe Settings", href: `#edit-controls` },
          { label: "Staff", href: `#staff-list`, badge: String(staffRows.length) },
          { label: "Orders", href: `#orders-list`, badge: String(orders.length) },
          { label: "Bills & GST", href: `#bills-list`, badge: String(bills.length) },
        ]}
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to All Cafes
          </Link>

          <div className="flex flex-wrap gap-2">
            <a
              href={`/api/admin/restaurants/${rest.id}/export?type=bills`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4" />
              Download Bills &amp; GST CSV
            </a>
            <a
              href={`/api/admin/restaurants/${rest.id}/export?type=orders`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Download className="h-4 w-4" />
              Download Orders CSV
            </a>
          </div>
        </div>

        {/* Per-Cafe Live Sales Charts */}
        <div id="cafe-charts">
          <SalesAnalyticsSection
            title={`${rest.name} — Live Sales & Revenue Chart`}
            subtitle={`GSTIN: ${settings.gstin || "Not set"} • Security: ${settings.security_mode}`}
            data={cafeAnalytics}
            currencySymbol={settings.currency_symbol || "₹"}
          />
        </div>

        {/* Super Admin Full Edit Control Form */}
        <AdminRestaurantEditForm
          restaurant={{
            id: rest.id,
            name: rest.name,
            slug: rest.slug,
            status: rest.status as "active" | "suspended",
            phone: rest.phone,
            address: rest.address,
            primary_color: rest.primary_color,
            secondary_color: rest.secondary_color,
            welcome_message_en: rest.welcome_message_en,
            welcome_message_gu: rest.welcome_message_gu,
            welcome_message_hi: rest.welcome_message_hi,
            latitude: rest.latitude,
            longitude: rest.longitude,
          }}
          settings={{
            security_mode: settings.security_mode as SecurityMode,
            auto_approve_after_verified: settings.auto_approve_after_verified,
            gps_radius_meters: settings.gps_radius_meters,
            allowed_wifi_ips: settings.allowed_wifi_ips || [],
            session_expiry_hours: settings.session_expiry_hours,
            gst_enabled: settings.gst_enabled,
            gstin: settings.gstin,
            tax_percent: Number(settings.tax_percent) || 0,
            split_cgst_sgst: settings.split_cgst_sgst,
            service_charge_percent: Number(settings.service_charge_percent) || 0,
            currency_code: settings.currency_code || "INR",
            currency_symbol: settings.currency_symbol || "₹",
            default_language: settings.default_language as SupportedLocale,
            opening_hours: (settings.opening_hours as Record<string, string>) || {},
            feature_flags: (settings.feature_flags as Record<string, boolean>) || {},
          }}
        />

        {/* All Staff (Including Active, Disabled & Deleted) */}
        <section
          id="staff-list"
          className="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              All Staff Accounts ({staffRows.length} total — includes deleted history)
            </h3>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Username / Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2">Added (IST)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staffRows.map((m) => {
                  const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
                  const cleanEmail = isSyntheticAuthEmail(p?.email) ? "" : p?.email || "";
                  return (
                    <tr key={m.id}>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">
                        {p?.full_name || "Staff"}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-slate-600">
                        {p?.username ? `@${p.username}` : ""}
                        {p?.username && cleanEmail ? " • " : ""}
                        {cleanEmail}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold uppercase text-slate-700">
                        {m.role_code}
                      </td>
                      <td className="py-2.5 pr-4">
                        {m.deleted_at ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-700">
                            Deleted
                          </span>
                        ) : m.is_active ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                            Active
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800">
                            Disabled
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-slate-500">
                        {new Date(m.created_at).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* Permanently Reserved Usernames History */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <Lock className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Permanently Locked Usernames ({reserved.length})
            </h3>
          </div>
          {reserved.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No usernames recorded yet.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {reserved.map((u) => (
                <span
                  key={u.username}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-800"
                >
                  @{u.username}
                  <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] uppercase">
                    {u.status}
                  </span>
                </span>
              ))}
            </div>
          )}
        </section>

        {/* All Orders A-to-Z */}
        <section
          id="orders-list"
          className="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Order History (Latest 100)
            </h3>
          </div>
          {orders.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No orders placed at this cafe yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Order #</th>
                    <th className="py-2 pr-3">Table</th>
                    <th className="py-2 pr-3">Items</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Subtotal</th>
                    <th className="py-2">Time (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orders.map((o) => {
                    const tbl = Array.isArray(o.restaurant_tables)
                      ? o.restaurant_tables[0]
                      : o.restaurant_tables;
                    const items = Array.isArray(o.order_items) ? o.order_items : [];
                    return (
                      <tr key={o.id}>
                        <td className="py-2.5 pr-3 font-mono font-bold">#{o.order_number}</td>
                        <td className="py-2.5 pr-3">{tbl?.table_number || "-"}</td>
                        <td className="py-2.5 pr-3 text-slate-700">
                          {items
                            .map((i) => `${i.quantity}x ${i.item_name_snapshot}`)
                            .join(", ") || "-"}
                        </td>
                        <td className="py-2.5 pr-3 font-mono uppercase">{o.status}</td>
                        <td className="py-2.5 pr-3 font-semibold">
                          ₹{Number(o.subtotal).toFixed(2)}
                        </td>
                        <td className="whitespace-nowrap py-2.5 text-slate-500">
                          {new Date(o.created_at).toLocaleString("en-IN", {
                            timeZone: "Asia/Kolkata",
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* All Bills & GST Records */}
        <section
          id="bills-list"
          className="rounded-2xl border border-slate-200 bg-white p-5"
        >
          <div className="flex items-center gap-2">
            <Receipt className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Bills &amp; GST Ledger (Latest 100)
            </h3>
          </div>
          {bills.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No bills generated at this cafe yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Bill #</th>
                    <th className="py-2 pr-3">Subtotal</th>
                    <th className="py-2 pr-3">Tax / GST</th>
                    <th className="py-2 pr-3">Grand Total</th>
                    <th className="py-2 pr-3">Payment</th>
                    <th className="py-2">Date (IST)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.slice(0, 100).map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3 font-mono font-bold">{b.bill_number}</td>
                      <td className="py-2.5 pr-3">₹{Number(b.subtotal).toFixed(2)}</td>
                      <td className="py-2.5 pr-3">₹{Number(b.tax_amount).toFixed(2)}</td>
                      <td className="py-2.5 pr-3 font-bold text-emerald-700">
                        ₹{Number(b.grand_total).toFixed(2)}
                      </td>
                      <td className="py-2.5 pr-3 uppercase">
                        {b.payment_status} {b.payment_method ? `(${b.payment_method})` : ""}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-slate-500">
                        {new Date(b.created_at).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Cafe Audit Trail */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2">
            <ScrollText className="h-5 w-5 text-slate-700" />
            <h3 className="text-base font-bold text-slate-900">
              Cafe Audit Trail (Latest 50 Events)
            </h3>
          </div>
          {audits.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">No audit logs yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-4">Time (IST)</th>
                    <th className="py-2 pr-4">Action</th>
                    <th className="py-2 pr-4">Role</th>
                    <th className="py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {audits.map((a) => (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap py-2.5 pr-4 text-slate-500">
                        {new Date(a.created_at).toLocaleString("en-IN", {
                          timeZone: "Asia/Kolkata",
                        })}
                      </td>
                      <td className="py-2.5 pr-4 font-mono font-semibold text-slate-800">
                        {a.action}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{a.actor_role || "-"}</td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-500">
                        {JSON.stringify(a.metadata)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default function RestaurantDetailPage(props: RestaurantDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-sm text-slate-500">
          Loading restaurant records...
        </div>
      }
    >
      <RestaurantDetailContent params={props.params} />
    </Suspense>
  );
}
