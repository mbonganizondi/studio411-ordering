import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ProductEditor } from "@/components/admin/menu-bits";
import { getLocations } from "@/lib/admin-data";
import { requireStaff } from "@/lib/server";
import { userClient } from "@/lib/supabase";
export const metadata = { title: "Menu item" };
export default async function Item({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const me = await requireStaff("menu.manage"), { id } = await params, isNew = id === "new", db = await userClient(); if (me.location_id) redirect("/admin/menu"); if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const none = Promise.resolve({ data: null }), [p, im, pg, pl, c, g, o, locs] = await Promise.all([isNew ? none : db.from("products").select("*").eq("id", id).maybeSingle(), isNew ? none : db.from("product_images").select("url,is_placeholder").eq("product_id", id).order("sort").limit(1), isNew ? none : db.from("product_option_groups").select("group_id").eq("product_id", id), isNew ? none : db.from("product_locations").select("location_id").eq("product_id", id), db.from("categories").select("id,name").order("sort"), db.from("option_groups").select("*").order("sort"), db.from("options").select("group_id"), getLocations()]);
  if (!isNew && !p.data) notFound();
  const image = (im.data as { url: string; is_placeholder: boolean }[] | null)?.[0] ?? null;
  return <><Link className="link" href="/admin/menu">Menu</Link><h1 className="mb-5 mt-3 text-3xl">{isNew ? "Add an item" : (p.data as { name: string }).name}</h1><ProductEditor key={image?.url ?? "none"} p={p.data ?? {}} image={image} categories={(c.data ?? []).map((x) => [x.id, x.name])} groups={(g.data ?? []).map((x) => ({ id: x.id, name: x.name, summary: `${(o.data ?? []).filter((y) => y.group_id === x.id).length} choices` }))} locations={locs} chosenGroups={((pg.data ?? []) as { group_id: string }[]).map((x) => x.group_id)} chosenLocations={isNew ? locs.filter((l) => l.is_active).map((l) => l.id) : ((pl.data ?? []) as { location_id: string }[]).map((x) => x.location_id)} justSaved={(await searchParams).saved === "1"} /></>;
}
