"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Store } from "lucide-react";

export interface HeaderNavItem {
  label: string;
  href: string;
  badge?: string;
}

interface DashboardHeaderProps {
  title: string;
  subtitle: string;
  userName: string;
  roleBadge: string;
  accentColor?: string;
  navItems?: HeaderNavItem[];
}

export function DashboardHeader({
  title,
  subtitle,
  userName,
  roleBadge,
  accentColor = "#ea580c",
  navItems = [],
}: DashboardHeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-2xs">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
            style={{ backgroundColor: accentColor }}
          >
            {roleBadge === "SUPER ADMIN" ? (
              <ShieldCheck className="h-5 w-5" />
            ) : (
              <Store className="h-5 w-5" />
            )}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold text-slate-900 sm:text-lg">
                {title}
              </h1>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700">
                {roleBadge}
              </span>
            </div>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden text-sm font-medium text-slate-600 sm:inline">
            {userName}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:text-sm"
          >
            <LogOut className="h-4 w-4" />
            {loggingOut ? "Signing out..." : "Logout"}
          </button>
        </div>
      </div>

      {/* Horizontal Navigation Header (Aadi Header) */}
      {navItems.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/80">
          <nav className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2">
            {navItems.map((item) => {
              const isHash = item.href.includes("#");
              const isActive = !isHash && pathname === item.href;
              return (
                <Link
                  key={item.href + item.label}
                  href={item.href}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isActive
                      ? "bg-slate-900 text-white"
                      : "text-slate-700 hover:bg-white hover:text-slate-900"
                  }`}
                >
                  {item.label}
                  {item.badge && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>
      )}
    </header>
  );
}
