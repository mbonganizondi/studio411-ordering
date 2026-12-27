import type { Order, OrderStatus } from "./types";

export const rand = (cents: number) => {
  const [w, f] = (Math.abs(cents) / 100).toFixed(2).split(".");
  return `${cents < 0 ? "-" : ""}R${w.replace(/\B(?=(\d{3})+$)/g, "\u00a0")}${f === "00" ? "" : "." + f}`;
};
const tz = "Africa/Johannesburg";
export const dateTime = (s: string) => new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(s));
export const time = (s: string) => new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(s));
export const today = (offset = 0) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(Date.now() + offset * 864e5));
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const statusLabel = (s: OrderStatus, fulfilment: Order["fulfilment"] = "delivery") =>
  ({ received: "Order received", payment_confirmed: "Payment confirmed", accepted: "Order accepted", preparing: "Preparing", ready: "Ready for collection", out_for_delivery: "Out for delivery", delivered: fulfilment === "collection" ? "Collected" : "Delivered", cancelled: "Cancelled" })[s];

export const DIETARY: Record<string, string> = { vegan: "Vegan", vegetarian: "Vegetarian", "gluten-free": "Gluten free", "high-protein": "High protein", halal: "Halal", "dairy-free": "Dairy free", "low-carb": "Low carb" };
export const ALLERGENS = ["celery", "crustaceans", "egg", "fish", "gluten", "milk", "mustard", "peanuts", "sesame", "soy", "sulphites", "tree nuts"];

export const waLink = (n: string, text = "") => { const d = n.replace(/\D/g, "").replace(/^0/, "27"); return `https://wa.me/${d}${text ? "?text=" + encodeURIComponent(text) : ""}`; };
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

/** Sunday meals are cooked for one day a week, so minutes-based delivery times don't apply to them. */
export const isSunday = (slug: string) => slug.startsWith("sunday-");
export const SUNDAY_NOTE = "Delivered on Sunday. Order by Friday so we can get everything cooking.";
