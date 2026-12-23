export default function HomePage() {
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const modules = [
    { name: "Customer QR Menu", phase: "Phase 5", status: "Upcoming" },
    { name: "Security Modes (OTP & Smart GPS)", phase: "Phase 6", status: "Upcoming" },
    { name: "Cashier, Kitchen & Waiter Dashboards", phase: "Phase 7", status: "Upcoming" },
    { name: "Combined Billing & PDF Receipt", phase: "Phase 8", status: "Upcoming" },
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
          Phase 0 base setup is running successfully. Powerful technology,
          simple experience, zero unnecessary complexity.
        </p>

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

        <div className="mt-6 rounded-xl bg-slate-900 p-4 text-xs text-slate-200">
          Health check endpoint:{" "}
          <code className="font-mono text-orange-300">/api/health</code>
        </div>
      </div>
    </main>
  );
}