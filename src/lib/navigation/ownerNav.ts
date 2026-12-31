import type { HeaderNavItem } from "@/components/dashboard/DashboardHeader";

export const OWNER_NAV_ITEMS: HeaderNavItem[] = [
  { label: "Owner & Charts", href: "/owner" },
  { label: "Menu Manager", href: "/owner/menu" },
  { label: "Tables & QR", href: "/owner/tables" },
  { label: "Branches", href: "/owner/branches" },
  { label: "Billing & UPI", href: "/owner/billing" },
  { label: "Exports", href: "/owner/exports" },
  { label: "Support", href: "/owner/support" },
  { label: "Cashier Monitor", href: "/cashier" },
  { label: "Kitchen Monitor", href: "/kitchen" },
  { label: "Waiter Monitor", href: "/waiter" },
];
