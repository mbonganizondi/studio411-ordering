import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/env";
import { getStorefront } from "@/lib/storefront";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> { const s = await getStorefront(), u = siteUrl(); return ["", "/menu", "/privacy", ...s.products.map((p) => `/menu/${p.slug}`)].map((p) => ({ url: u + p })); }
