import type { Metadata } from "next";
import { AdminNav } from "@/components/admin/nav";
import { Wordmark } from "@/components/shop/brand";
import { env } from "@/lib/env";
import { requireStaff } from "@/lib/server";
import { staffSignOut } from "../actions";
export const metadata: Metadata = { title: { default: "Dashboard", template: "%s | Studio411 dashboard" }, robots: { index: false } };
export const dynamic = "force-dynamic";
export default async function Panel({ children }: { children: React.ReactNode }) {
  const me = await requireStaff();
  return <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]"><header className="no-print bg-ink text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col"><div className="flex items-center justify-between px-5 py-4"><Wordmark className="text-xl" /><form action={staffSignOut} className="lg:hidden"><button className="link text-sm">Sign out</button></form></div><AdminNav permissions={me.permissions} />
    <div className="mt-auto hidden border-t border-white/20 p-5 text-sm lg:block"><p className="font-bold">{me.name}</p><p className="text-white/80">{me.role_name}</p><form action={staffSignOut} className="mt-3"><button className="link">Sign out</button></form></div></header>
    <div className="min-w-0">{env.paymentProvider === "test" && <p className="no-print bg-chilli px-5 py-1.5 text-sm font-semibold text-white">Test payments are on. Paid orders here are simulated.</p>}<main className="mx-auto max-w-6xl px-4 py-6 text-base sm:px-8">{children}</main></div></div>;
}
