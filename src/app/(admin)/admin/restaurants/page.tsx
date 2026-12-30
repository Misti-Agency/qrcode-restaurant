import Link from "next/link";
import { Building2, Globe2, PlusCircle, ShieldCheck } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function AdminRestaurantsDirectoryPage() {
  const admin = createAdminSupabaseClient();

  const [restRes, branchesRes, tablesRes, ordersRes] = await Promise.all([
    admin
      .from("restaurants")
      .select(
        `
        id,
        restaurant_code,
        name,
        legal_business_name,
        slug,
        business_type,
        status,
        country_code,
        city,
        created_at,
        restaurant_owners ( full_name, mobile_number, email ),
        restaurant_settings ( currency_code, currency_symbol, payment_gateway )
      `
      )
      .order("created_at", { ascending: false }),
    admin.from("restaurant_branches").select("restaurant_id"),
    admin.from("restaurant_tables").select("restaurant_id"),
    admin.from("orders").select("restaurant_id"),
  ]);

  const countBy = (rows: Array<{ restaurant_id: string }> | null) => {
    const m = new Map<string, number>();
    for (const r of rows || []) {
      m.set(r.restaurant_id, (m.get(r.restaurant_id) || 0) + 1);
    }
    return m;
  };

  const branchCount = countBy(branchesRes.data);
  const tableCount = countBy(tablesRes.data);
  const orderCount = countBy(ordersRes.data);

  const list = restRes.data || [];

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
            <Building2 className="h-6 w-6 text-blue-600" />
            Complete Restaurant Management ({list.length})
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Every restaurant has a permanent unique ID (MST-REST-XXXXXX), branches,
            owner account, documents, and currency isolation.
          </p>
        </div>

        <Link
          href="/admin/restaurants/new"
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700"
        >
          <PlusCircle className="h-4 w-4" />
          Add Restaurant (8-Step Wizard)
        </Link>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Restaurant ID &amp; Name</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Country / Currency</th>
                <th className="px-4 py-3">Gateway</th>
                <th className="px-4 py-3">Footprint</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.map((r) => {
                const owner = Array.isArray(r.restaurant_owners)
                  ? r.restaurant_owners[0]
                  : r.restaurant_owners;
                const settings = Array.isArray(r.restaurant_settings)
                  ? r.restaurant_settings[0]
                  : r.restaurant_settings;

                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded bg-slate-900 px-2 py-0.5 font-mono text-[10px] font-extrabold text-cyan-300">
                        {r.restaurant_code || "PENDING-ID"}
                      </span>
                      <p className="mt-1 text-sm font-extrabold text-slate-900">
                        {r.name}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        /r/{r.slug} &bull; {r.business_type || "restaurant"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-bold text-slate-800">
                        {owner?.full_name || "Owner"}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {owner?.mobile_number || owner?.email || "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                        <Globe2 className="h-3.5 w-3.5 text-blue-600" />
                        {r.country_code || "IN"} &bull;{" "}
                        {settings?.currency_code || "INR"} (
                        {settings?.currency_symbol || "₹"})
                      </span>
                      {r.city && (
                        <p className="text-[11px] text-slate-500">{r.city}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-slate-700">
                        <ShieldCheck className="h-3 w-3 text-emerald-600" />
                        {settings?.payment_gateway || "none"}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-600">
                      <p>
                        <strong>{branchCount.get(r.id) || 0}</strong> branches &bull;{" "}
                        <strong>{tableCount.get(r.id) || 0}</strong> tables
                      </p>
                      <p>
                        <strong>{orderCount.get(r.id) || 0}</strong> total orders
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          r.status === "active"
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "trial"
                              ? "bg-cyan-100 text-cyan-800"
                              : r.status === "pending_approval"
                                ? "bg-amber-100 text-amber-900"
                                : r.status === "suspended"
                                  ? "bg-red-100 text-red-700"
                                  : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/admin/restaurants/${r.id}`}
                        className="inline-flex items-center rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-slate-800"
                      >
                        Manage A–Z
                      </Link>
                      <Link
                        href={`/admin/vault?restaurantId=${r.id}`}
                        className="ml-1.5 inline-flex items-center rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-blue-700 hover:bg-blue-100"
                      >
                        Data Vault
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
