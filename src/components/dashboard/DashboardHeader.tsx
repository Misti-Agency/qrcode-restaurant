"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  ExternalLink,
  LogOut,
  Megaphone,
  ShieldCheck,
  Sparkles,
  Store,
  X,
} from "lucide-react";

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

interface AgencyNotice {
  id: string;
  title: string;
  message: string;
  severity: "info" | "success" | "warning" | "urgent";
  actionLabel: string | null;
  actionUrl: string | null;
  isPinned: boolean;
  isRead: boolean;
  sentByName: string;
  createdAt: string;
}

interface OwnerPlanMeta {
  planCode: string;
  planName: string;
  maxTables: number | null;
  maxBranches: number | null;
  featureFlags: Record<string, boolean>;
}

const GATED_ROUTES: Record<string, string> = {
  "/owner/billing": "billing_invoices",
  "/owner/exports": "data_export",
  "/owner/branches": "multi_branch",
  "/waiter": "staff_roles",
};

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

  const isOwner = roleBadge.toUpperCase() === "OWNER";
  const [planMeta, setPlanMeta] = useState<OwnerPlanMeta | null>(null);
  const [notices, setNotices] = useState<AgencyNotice[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bellOpen, setBellOpen] = useState(false);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetch("/api/owner/workspace-meta", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (data.plan) setPlanMeta(data.plan);
        if (Array.isArray(data.notifications)) setNotices(data.notifications);
        if (typeof data.unreadCount === "number") setUnreadCount(data.unreadCount);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOwner]);

  const visibleNavItems = useMemo(() => {
    if (!isOwner) return navItems;
    return navItems.filter((item) => {
      const requiredFlag = GATED_ROUTES[item.href];
      if (!requiredFlag) return true;
      if (!planMeta) return false; // Prevent flash of higher-plan tabs before plan loads
      return planMeta.featureFlags?.[requiredFlag] === true;
    });
  }, [isOwner, navItems, planMeta]);

  const topBannerNotice = useMemo(() => {
    return notices.find((n) => !n.isRead && (n.isPinned || n.severity === "urgent"));
  }, [notices]);

  async function markNoticeRead(notificationId?: string) {
    try {
      await fetch("/api/owner/workspace-meta", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          notificationId ? { notificationId } : { markAll: true }
        ),
      });
      setNotices((prev) =>
        prev.map((n) =>
          !notificationId || n.id === notificationId ? { ...n, isRead: true } : n
        )
      );
      setUnreadCount((prev) =>
        notificationId ? Math.max(0, prev - 1) : 0
      );
    } catch {
      // ignore
    }
  }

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

  const bannerColors: Record<string, string> = {
    info: "bg-blue-600 text-white",
    success: "bg-emerald-600 text-white",
    warning: "bg-amber-500 text-slate-950",
    urgent: "bg-red-600 text-white",
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-2xs">
      {isOwner && topBannerNotice && (
        <div
          className={`px-4 py-2 text-xs font-semibold ${
            bannerColors[topBannerNotice.severity] || bannerColors.info
          }`}
        >
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Megaphone className="h-4 w-4 shrink-0" />
              <span className="font-black uppercase tracking-wide">
                {topBannerNotice.sentByName}:
              </span>
              <span className="font-bold">{topBannerNotice.title}</span>
              <span className="opacity-95">&mdash; {topBannerNotice.message}</span>
            </div>
            <div className="flex items-center gap-2">
              {topBannerNotice.actionUrl && topBannerNotice.actionLabel && (
                <Link
                  href={topBannerNotice.actionUrl}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/20 px-2.5 py-1 text-[11px] font-bold hover:bg-white/30"
                >
                  {topBannerNotice.actionLabel}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              )}
              <button
                type="button"
                onClick={() => markNoticeRead(topBannerNotice.id)}
                className="rounded-lg bg-black/15 p-1 hover:bg-black/25"
                title="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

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
              {isOwner && planMeta && (
                <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 ring-1 ring-blue-200">
                  <Sparkles className="h-3 w-3" />
                  {planMeta.planName}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {isOwner && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                title="Misti Agency Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white">
                    {unreadCount}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-2.5">
                    <span className="text-xs font-black text-slate-900">
                      Misti Agency Notifications
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => markNoticeRead()}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                      >
                        <CheckCheck className="h-3.5 w-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                    {notices.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-500">
                        No messages from Misti Agency yet.
                      </p>
                    ) : (
                      notices.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3.5 ${n.isRead ? "bg-white" : "bg-blue-50/50"}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-bold text-slate-900">
                              {n.title}
                            </p>
                            {!n.isRead && (
                              <button
                                type="button"
                                onClick={() => markNoticeRead(n.id)}
                                className="shrink-0 text-[10px] font-bold text-blue-600 hover:underline"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                          <div className="mt-2 flex items-center justify-between">
                            <span className="text-[10px] text-slate-400">
                              {new Date(n.createdAt).toLocaleDateString()}
                            </span>
                            {n.actionUrl && n.actionLabel && (
                              <Link
                                href={n.actionUrl}
                                onClick={() => setBellOpen(false)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline"
                              >
                                {n.actionLabel}
                                <ExternalLink className="h-3 w-3" />
                              </Link>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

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

      {/* Horizontal Navigation Header (Filtered Strictly by Active Plan) */}
      {visibleNavItems.length > 0 && (
        <div className="border-t border-slate-100 bg-slate-50/80">
          <nav className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2">
            {visibleNavItems.map((item) => {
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
