"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, Bike, ChefHat, ClipboardList, LayoutGrid, Settings, Tag, Users } from "lucide-react";
const LINKS = [["/admin", "Today", LayoutGrid, "reports.view"], ["/admin/orders", "Orders", ClipboardList, "orders.view"], ["/admin/menu", "Menu", ChefHat, "availability.manage"], ["/admin/promotions", "Promotions", Tag, "promotions.manage"], ["/admin/delivery", "Delivery and hours", Bike, "delivery.manage"], ["/admin/reports", "Reports", BarChart3, "reports.view"], ["/admin/staff", "Staff", Users, "staff.manage"], ["/admin/settings", "Settings", Settings, "settings.manage"]] as const;
export function AdminNav({ permissions }: { permissions: string[] }) {
  const path = usePathname();
  return <nav aria-label="Dashboard" className="no-bar flex gap-1 overflow-x-auto px-2 pb-2 lg:flex-col lg:px-3">{LINKS.filter((l) => permissions.includes(l[3])).map(([h, t, I]) => { const on = h === "/admin" ? path === h : path.startsWith(h); return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={`flex min-h-11 items-center gap-3 whitespace-nowrap rounded-sm px-3 font-semibold ${on ? "bg-yolk text-ink" : "text-white hover:bg-white/10"}`}><I size={19} aria-hidden />{t}</Link>; })}</nav>;
}
