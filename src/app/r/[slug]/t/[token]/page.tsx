import { Suspense } from "react";
import { AlertTriangle, CheckCircle2, Globe, ShieldAlert, UtensilsCrossed } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

interface TableQrLandingProps {
  params: Promise<{ slug: string; token: string }>;
}

async function TableQrLandingContent({ params }: TableQrLandingProps) {
  const { slug, token } = await params;
  const admin = createAdminSupabaseClient();

  const { data: restaurant } = await admin
    .from("restaurants")
    .select(
      "id, name, slug, status, primary_color, welcome_message_en, welcome_message_gu, welcome_message_hi"
    )
    .eq("slug", slug.toLowerCase())
    .maybeSingle();

  if (!restaurant) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Restaurant Not Found
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This QR link is invalid. Please scan the official QR code on your table.
          </p>
        </div>
      </main>
    );
  }

  if (restaurant.status !== "active") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            {restaurant.name}
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            QR ordering is temporarily paused for this restaurant. Please order with
            our staff directly.
          </p>
        </div>
      </main>
    );
  }

  const { data: table } = await admin
    .from("restaurant_tables")
    .select("id, table_number, display_name, zone, capacity, is_active, qr_version")
    .eq("restaurant_id", restaurant.id)
    .eq("qr_token", token)
    .maybeSingle();

  if (!table) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <ShieldAlert className="mx-auto h-12 w-12 text-red-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Invalid or Expired Table QR Code
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            This QR code has been revoked or replaced for security. Please ask your
            waiter for the updated table QR.
          </p>
        </div>
      </main>
    );
  }

  if (!table.is_active) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
          <h1 className="mt-3 text-lg font-bold text-slate-900">
            Table {table.table_number} Is Currently Closed
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Ordering for this table is temporarily turned off. Please check with
            restaurant staff.
          </p>
        </div>
      </main>
    );
  }

  const { count: liveDishesCount } = await admin
    .from("menu_items")
    .select("id", { count: "exact", head: true })
    .eq("restaurant_id", restaurant.id)
    .eq("is_available", true)
    .eq("is_active", true);

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div
          className="px-6 py-6 text-center text-white"
          style={{ backgroundColor: restaurant.primary_color || "#ea580c" }}
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
            <UtensilsCrossed className="h-6 w-6 text-white" />
          </div>
          <h1 className="mt-3 text-2xl font-extrabold">{restaurant.name}</h1>
          <p className="mt-1 text-xs font-medium text-white/90">
            Table {table.table_number}
            {table.display_name ? ` (${table.display_name})` : ""} &bull;{" "}
            {table.zone || "Main Hall"}
          </p>
        </div>

        <div className="space-y-4 p-6 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4" />
            Secure Table QR Verified (v{table.qr_version})
          </div>

          <p className="text-sm text-slate-600">
            {restaurant.welcome_message_en ||
              "Welcome! Browse our menu and order directly from your table."}
          </p>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-slate-500">
              <Globe className="h-4 w-4 text-orange-600" />
              Customer Multilingual Menu Ready
            </div>
            <p className="mt-1.5 text-base font-bold text-slate-900">
              {liveDishesCount || 0} Live Dishes Ready
            </p>
            <p className="mt-1 text-xs text-slate-500">
              English &bull; ગુજરાતી &bull; हिंदी auto-switching &amp; live cart
              ordering will activate right on this QR link in <strong>Phase 5</strong>!
            </p>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function TableQrLandingPage(props: TableQrLandingProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Verifying table QR...
        </div>
      }
    >
      <TableQrLandingContent params={props.params} />
    </Suspense>
  );
}
