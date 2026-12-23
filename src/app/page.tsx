import Link from "next/link";

export default function HomePage() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const modules = [
    { name: "Auth, Roles, Super Admin & Owner Settings", phase: "Phase 2", status: "Active" },
    { name: "Menu Management & Image Upload", phase: "Phase 3", status: "Next" },
    { name: "Tables, QR Codes & Printable PDF", phase: "Phase 4", status: "Upcoming" },
    { name: "Customer Menu, Security Modes & Dashboards", phase: "Phases 5-8", status: "Upcoming" },
  ];

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">
              Multi-Restaurant QR SaaS
            </p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
              Misti Orders
            </h1>
          </div>

          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              supabaseConfigured
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {supabaseConfigured
              ? "Supabase Env Ready"
              : "Pending .env.local Setup"}
          </span>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-600">
          Powerful technology. Simple experience. Zero unnecessary complexity.
          Customers scan the table QR to order with zero login; restaurant
          teams sign in below.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
          >
            Staff / Owner / Admin Login
          </Link>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {modules.map((mod) => (
            <div
              key={mod.name}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <p className="text-sm font-semibold text-slate-900">{mod.name}</p>
              <p className="mt-1 text-xs text-slate-500">
                {mod.phase} &bull; {mod.status}
              </p>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}