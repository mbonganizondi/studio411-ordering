import type { Metadata, Viewport } from "next";
import "@fontsource-variable/jost/wght.css";
import "./globals.css";
import { siteUrl } from "@/lib/env";

export async function generateMetadata(): Promise<Metadata> {
  const description = "Order Sunday meals, breakfast, lunch and coffee from Studio411 for delivery or collection.";
  return { metadataBase: new URL(siteUrl()), title: { default: "Studio411: order food online", template: "%s | Studio411" }, description,
    icons: { icon: "/icons/favicon-32.png", apple: "/icons/apple-touch-icon.png" }, appleWebApp: { capable: true, title: "Studio411", statusBarStyle: "default" },
    openGraph: { title: "Studio411: order food online", description, images: ["/brand/sunday-trays.webp"], locale: "en_ZA", type: "website" } };
}
export const viewport: Viewport = { themeColor: "#2b2928", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en-ZA"><body>{children}</body></html>; }
