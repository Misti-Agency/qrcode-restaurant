"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Building2,
  Coins,
  CreditCard,
  Database,
  Download,
  FileText,
  Globe2,
  HardDrive,
  History,
  Languages,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  MessageCircle,
  Link2,
  Lock,
  LogOut,
  Menu,
  PlusCircle,
  Receipt,
  Scale,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  TrendingUp,
  User,
  X,
} from "lucide-react";

interface AdminEnterpriseShellProps {
  adminName: string;
  adminEmail: string;
  children: React.ReactNode;
}

const ADMIN_LANGUAGES = [
  { code: "en", label: "EN", rtl: false },
  { code: "gu", label: "ગુજરાતી", rtl: false },
  { code: "hi", label: "हिन्दी", rtl: false },
  { code: "ar", label: "العربية (RTL)", rtl: true },
  { code: "ru", label: "Русский", rtl: false },
  { code: "es", label: "Español", rtl: false },
  { code: "fr", label: "Français", rtl: false },
  { code: "de", label: "Deutsch", rtl: false },
  { code: "zh", label: "中文", rtl: false },
  { code: "ja", label: "日本語", rtl: false },
  { code: "pt", label: "Português", rtl: false },
  { code: "it", label: "Italiano", rtl: false },
];

const NAV_SECTIONS = [
  {
    title: "MAIN",
    items: [
      { label: "Global Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
      { label: "Restaurant Management", href: "/admin/restaurants", icon: Building2, exact: false },
      { label: "Add Restaurant Wizard", href: "/admin/restaurants/new", icon: PlusCircle, exact: true },
    ],
  },
  {
    title: "GLOBAL CONFIGURATION",
    items: [
      { label: "Countries, Currencies & Rates", href: "/admin/countries-currencies", icon: Coins, exact: false },
      { label: "Languages, Timezones & Branches", href: "/admin/languages-timezones", icon: Languages, exact: false },
      { label: "Per-Cafe Locales & Keys", href: "/admin/locales", icon: Globe2, exact: false },
    ],
  },
  {
    title: "BUSINESS MANAGEMENT",
    items: [
      { label: "Subscriptions & Pricing", href: "/admin/subscriptions", icon: Layers, exact: false },
      { label: "Dual Payment Gateways", href: "/admin/gateways", icon: CreditCard, exact: false },
      { label: "Tax & Invoice Center", href: "/admin/tax-invoices", icon: Receipt, exact: false },
      { label: "Global Analytics", href: "/admin/analytics", icon: BarChart3, exact: false },
    ],
  },
  {
    title: "RESTAURANT DATA VAULT",
    items: [
      { label: "Restaurant Data Vault", href: "/admin/vault", icon: Database, exact: false },
      { label: "Business Timeline", href: "/admin/vault?tab=timeline", icon: History, exact: false },
      { label: "Export Center (PDF/XLSX)", href: "/admin/exports", icon: Download, exact: false },
    ],
  },
  {
    title: "PLATFORM & GROWTH",
    items: [
      { label: "Support CRM & Read-Only View", href: "/admin/support", icon: LifeBuoy, exact: false },
      { label: "Owner Notifications", href: "/admin/notifications", icon: Megaphone, exact: false },
      { label: "Live Owner Chat", href: "/admin/live-chat", icon: MessageCircle, exact: false },
      { label: "Domains & White-Label", href: "/admin/domains", icon: Link2, exact: false },
      { label: "Growth, Leads & Referrals", href: "/admin/growth", icon: TrendingUp, exact: false },
    ],
  },
  {
    title: "SECURITY & SYSTEM",
    items: [
      { label: "Admin Users & 8-Role RBAC", href: "/admin/users-roles", icon: Shield, exact: false },
      { label: "Security Center", href: "/admin/security", icon: Lock, exact: false },
      { label: "Audit Logs", href: "/admin/audit-logs", icon: FileText, exact: false },
      { label: "Backups & Retention", href: "/admin/backups", icon: HardDrive, exact: false },
      { label: "System Health & Dev", href: "/admin/system-health", icon: Server, exact: false },
      { label: "Activity Monitor", href: "/admin#activities", icon: Activity, exact: false },
    ],
  },
  {
    title: "ADMINISTRATION",
    items: [
      { label: "Legal & Compliance", href: "/admin/legal-compliance", icon: Scale, exact: false },
      { label: "General Settings", href: "/admin/settings", icon: Settings, exact: false },
      { label: "Admin Profile", href: "/admin/profile", icon: User, exact: false },
    ],
  },
];

export function AdminEnterpriseShell({
  adminName,
  adminEmail,
  children,
}: AdminEnterpriseShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [langCode, setLangCode] = useState("en");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("misti_admin_lang");
      if (saved) setLangCode(saved);
    } catch {
      // ignore
    }
  }, []);

  const currentLang =
    ADMIN_LANGUAGES.find((l) => l.code === langCode) || ADMIN_LANGUAGES[0];

  function handleLanguageChange(nextCode: string) {
    setLangCode(nextCode);
    try {
      window.localStorage.setItem("misti_admin_lang", nextCode);
    } catch {
      // ignore
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/login");
      router.refresh();
    }
  }

  function isActive(href: string, exact: boolean) {
    if (href.includes("#") || href.includes("?")) return false;
    if (exact) return pathname === href;
    if (href === "/admin/restaurants" && pathname === "/admin/restaurants/new") {
      return false;
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0b1220] text-slate-200">
      <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
        <Link href="/admin" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-md">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-black tracking-wide text-white">
              MISTI AGENCY
            </p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400">
              Global SaaS Control
            </p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.title}>
            <p className="px-3 text-[10px] font-extrabold uppercase tracking-widest text-slate-500">
              {sec.title}
            </p>
            <div className="mt-1 space-y-0.5">
              {sec.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.href, item.exact);
                return (
                  <Link
                    key={`${sec.title}-${item.label}`}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                      active
                        ? "bg-blue-600 text-white shadow-sm"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        active ? "text-cyan-200" : "text-slate-400"
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-800 p-4">
        <div className="rounded-xl border border-emerald-900/70 bg-emerald-950/50 p-2.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
            Production Ready
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-300">
            All 6 Phases Complete &bull; Enterprise SaaS
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2">
          <Link href="/admin/profile" className="min-w-0 hover:opacity-80">
            <p className="truncate text-xs font-extrabold text-white">
              {adminName}
            </p>
            <p className="truncate text-[10px] text-slate-400">{adminEmail}</p>
          </Link>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            title="Sign Out"
            className="rounded-xl border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-red-600 hover:text-white"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="flex min-h-screen bg-slate-50"
      dir={currentLang.rtl ? "rtl" : "ltr"}
    >
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw]">{sidebarContent}</div>
          <div
            className="flex-1 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm lg:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-200 p-2 text-slate-700 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-blue-700">
                MISTI AGENCY CONTROL CENTER
              </p>
              <p className="text-[11px] text-slate-500">
                Strict Financial Separation &bull; Multi-Country SaaS Operations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Admin Display Language"
              value={langCode}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-bold text-slate-700 outline-none"
            >
              {ADMIN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <Link
              href="/admin/restaurants/new"
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-blue-700"
            >
              <PlusCircle className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">New Restaurant</span>
            </Link>
          </div>
        </header>

        <div className="flex-1 p-4 lg:p-6">{children}</div>
      </div>
    </div>
  );
}
