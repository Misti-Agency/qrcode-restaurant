import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Eye, ShieldCheck } from "lucide-react";
import { fetchRestaurantDataVault } from "@/lib/admin/dataVaultService";

export const dynamic = "force-dynamic";

export default async function SupportReadOnlyInspectPage(props: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await props.params;
  const vault = await fetchRestaurantDataVault(id);
  if (!vault) notFound();

  const sym = vault.financial.currencySymbol || "₹";

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
        <div className="flex items-center gap-2 font-extrabold">
          <Eye className="h-5 w-5 text-amber-700" />
          CONTROLLED READ-ONLY SUPPORT MODE — Viewing {vault.restaurant.name} (
          {vault.restaurant.restaurant_code}). Zero write actions permitted;
          session audited.
        </div>
        <Link
          href="/admin/support"
          className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 font-extrabold text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Exit Support View
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Status</p>
          <p className="mt-1 text-lg font-black uppercase text-slate-900">
            {vault.restaurant.status}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Menu Items</p>
          <p className="mt-1 text-lg font-black text-slate-900">
            {vault.menuItems.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Tables / Active Staff</p>
          <p className="mt-1 text-lg font-black text-slate-900">
            {vault.tables.length} / {vault.staff.length}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-bold text-slate-500">Gateway Config</p>
          <p className="mt-1 text-lg font-black uppercase text-emerald-700">
            {vault.settings?.payment_gateway || "none"}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
            <ShieldCheck className="h-4 w-4 text-blue-600" />
            Recent Orders Snapshot (Read-Only)
          </h2>
          <div className="mt-3 divide-y divide-slate-100">
            {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
            {vault.orders.slice(0, 10).map((o: any) => (
              <div key={o.id} className="flex justify-between py-2">
                <span className="font-mono font-bold">
                  #{o.order_number} ({o.status})
                </span>
                <span className="font-bold">
                  {sym}
                  {Number(o.subtotal).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="text-sm font-extrabold text-slate-900">
            Restaurant Settings Snapshot (Read-Only)
          </h2>
          <div className="mt-3 space-y-1.5 text-slate-700">
            <p><strong>Security Mode:</strong> {vault.settings?.security_mode || "-"}</p>
            <p><strong>Currency:</strong> {vault.settings?.currency_code} ({sym})</p>
            <p><strong>Timezone:</strong> {vault.settings?.timezone}</p>
            <p><strong>Tax:</strong> {vault.settings?.tax_label} {vault.settings?.tax_percent}%</p>
            <p><strong>Pay-First UPI:</strong> {vault.settings?.pay_first_enabled ? "ON" : "OFF"}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
