import Link from "next/link";
import { redirect } from "next/navigation";
import { getUser } from "@/lib/supabase";
import { signOut } from "@/app/(shop)/actions";
const TABS = [["orders", "Orders"], ["favourites", "Favourites"], ["addresses", "Addresses"], ["password", "Details"]];
export async function AccountShell({ tab, children }: { tab: string; children: React.ReactNode }) {
  const u = await getUser(); if (!u) redirect(`/account?next=/account/${tab}`);
  return <div className="wrap pt-8"><div className="flex items-center justify-between gap-4"><h1>Your account</h1><form action={signOut}><button className="btn btn-line btn-sm">Sign out</button></form></div>
    <nav className="no-bar mb-8 mt-5 flex gap-6 overflow-x-auto border-b border-line" aria-label="Account">{TABS.map(([k, t]) => <Link key={k} href={`/account/${k}`} aria-current={k === tab ? "page" : undefined} className={`whitespace-nowrap border-b-4 py-3 font-semibold ${k === tab ? "border-ink" : "border-transparent hover:border-line"}`}>{t}</Link>)}</nav>{children}</div>;
}
