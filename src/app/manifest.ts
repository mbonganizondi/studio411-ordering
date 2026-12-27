import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return { name: "Studio411", short_name: "Studio411", description: "Order healthy food from Studio411.", start_url: "/?source=app", scope: "/", display: "standalone", background_color: "#ffc524", theme_color: "#ffc524", lang: "en-ZA", categories: ["food"],
    icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }],
    shortcuts: [{ name: "Menu", url: "/menu" }, { name: "Track an order", url: "/track" }] };
}
