import Link from "next/link";
import { notFound } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const ALLOWED_SLUGS = ["privacy", "terms", "refund-policy", "contact"] as const;

export default async function PublicLegalDocumentPage(props: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await props.params;
  if (!ALLOWED_SLUGS.includes(slug as (typeof ALLOWED_SLUGS)[number])) {
    notFound();
  }

  const admin = createAdminSupabaseClient();
  const [docRes, profileRes] = await Promise.all([
    admin
      .from("legal_documents")
      .select("*")
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle(),
    admin
      .from("system_settings")
      .select("setting_value")
      .eq("setting_key", "platform_profile")
      .maybeSingle(),
  ]);

  if (!docRes.data) notFound();

  const doc = docRes.data;
  const profile = (profileRes.data?.setting_value || {}) as {
    companyName?: string;
    productName?: string;
    supportEmail?: string;
    supportPhone?: string;
    supportWhatsapp?: string;
    registeredAddress?: string;
  };

  const lines = String(doc.content_markdown || "").split("\n");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-[#0b1220] text-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-black tracking-wide">
                {profile.companyName || "Misti Agency"}
              </p>
              <p className="text-[11px] text-cyan-300">
                {profile.productName || "Misti QR Cafe"} &bull; Legal &amp; Compliance
              </p>
            </div>
          </div>

          <nav className="flex flex-wrap gap-3 text-xs font-bold text-slate-300">
            <Link href="/legal/privacy" className="hover:text-white">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-white">
              Terms
            </Link>
            <Link href="/legal/refund-policy" className="hover:text-white">
              Refunds
            </Link>
            <Link href="/legal/contact" className="hover:text-white">
              Contact
            </Link>
            <Link
              href="/login"
              className="rounded-lg bg-blue-600 px-3 py-1 text-white hover:bg-blue-500"
            >
              Portal Login
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs sm:p-10">
          <div className="border-b border-slate-100 pb-4">
            <span className="rounded-full bg-blue-50 px-3 py-0.5 text-[11px] font-extrabold text-blue-800">
              Version {doc.version} &bull; Updated{" "}
              {new Date(doc.updated_at).toLocaleDateString()}
            </span>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-slate-900">
              {doc.title}
            </h1>
          </div>

          <div className="mt-6 space-y-3 text-sm leading-relaxed text-slate-700">
            {lines.map((line, i) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={i} className="h-1" />;
              if (trimmed.startsWith("## ")) {
                return (
                  <h2
                    key={i}
                    className="pt-4 text-base font-extrabold text-slate-900"
                  >
                    {trimmed.slice(3)}
                  </h2>
                );
              }
              if (trimmed.startsWith("- ")) {
                return (
                  <p key={i} className="pl-4">
                    &bull; {trimmed.slice(2).replace(/\*\*/g, "")}
                  </p>
                );
              }
              return <p key={i}>{trimmed.replace(/\*\*/g, "")}</p>;
            })}
          </div>

          {(profile.supportEmail ||
            profile.supportPhone ||
            profile.registeredAddress) && (
            <div className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
              <p className="font-extrabold text-slate-900">
                Official Merchant &amp; Support Contact ({profile.companyName || "Misti Agency"})
              </p>
              <div className="mt-1.5 space-y-1">
                {profile.supportEmail && (
                  <p>
                    <strong>Email:</strong> {profile.supportEmail}
                  </p>
                )}
                {profile.supportPhone && (
                  <p>
                    <strong>Phone:</strong> {profile.supportPhone}
                  </p>
                )}
                {profile.supportWhatsapp && (
                  <p>
                    <strong>WhatsApp:</strong> {profile.supportWhatsapp}
                  </p>
                )}
                {profile.registeredAddress && (
                  <p>
                    <strong>Address:</strong> {profile.registeredAddress}
                  </p>
                )}
              </div>
            </div>
          )}
        </article>
      </main>

      <footer className="pb-8 text-center text-xs font-semibold text-slate-400">
        Powered by {profile.companyName || "Misti Agency"}
      </footer>
    </div>
  );
}
