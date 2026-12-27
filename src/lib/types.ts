export type Option = { id: string; name: string; price_cents: number; available: boolean };
export type Group = { id: string; name: string; min: number; max: number; options: Option[] };
export type Product = {
  id: string; slug: string; name: string; description: string | null; category_id: string;
  price_cents: number; effective_cents: number; special_ends_at: string | null;
  ingredients: string | null; allergens: string[]; dietary: string[]; portion_size: string | null; prep_minutes: number | null;
  is_featured: boolean; is_popular: boolean; is_sample: boolean; sold_out: boolean;
  images: { url: string; alt: string | null; is_placeholder: boolean }[]; groups: Group[];
};
export type Service = { enabled: boolean; open: boolean; reason?: string; closes?: string; next_open?: string };
export type Zone = { id: string; name: string; suburbs: string[]; fee_cents: number; min_order_cents: number; free_over_cents: number | null; eta_min: number; eta_max: number };
export type Location = {
  id: string; slug: string; name: string; address: string | null; suburb: string | null; postal_code: string | null;
  phone: string | null; whatsapp: string | null; email: string | null; delivery: Service; collection: Service;
  hours: { service: "delivery" | "collection"; weekday: number; opens: string; closes: string }[];
};
export type Storefront = {
  location: Location | null; locations: { id: string; slug: string; name: string; address: string | null; suburb: string | null }[];
  zones: Zone[]; categories: { id: string; slug: string; name: string; description: string | null }[]; products: Product[];
  settings: { brand?: { name: string; tagline: string; about: string; instagram: string; facebook: string; intro?: string; hero_image?: string; catering_image?: string }; payment_methods?: Record<PaymentMethod, boolean> };
  banners: { id: string; title: string; body: string | null; link_url: string | null; link_label: string | null }[];
  testimonials: { id: string; author: string; quote: string; source: string | null }[];
};
export type PaymentMethod = "online" | "cash_on_collection" | "manual_eft";
export type CartItem = { key: string; productId: string; slug: string; name: string; image: string | null; quantity: number; optionIds: string[]; optionLabels: string[]; unitCents: number; note: string };
export type QuoteError = { code: string; message: string; index?: number };
export type Quote = {
  ok: boolean; errors: QuoteError[]; subtotal_cents: number; discount_cents: number; delivery_fee_cents: number; standard_fee_cents: number; total_cents: number;
  lines: { name: string; quantity: number; line_total_cents: number; unit_price_cents: number; extras_cents: number }[];
  promo: { name: string; code: string | null; discount_cents: number } | null;
  zone: { name: string; eta_min: number; eta_max: number; free_over_cents: number | null; min_order_cents: number } | null;
  service: Service; prep_minutes: number | null;
};
export type OrderStatus = "received" | "payment_confirmed" | "accepted" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
export type OrderItem = { id: string; product_id: string | null; product_name: string; quantity: number; unit_price_cents: number; extras_cents: number; line_total_cents: number; note: string | null; options: { option_id: string | null; group: string; name: string; price_cents: number }[] };
export type Order = {
  id: string; reference: string; token?: string; location_id: string; status: OrderStatus; payment_method: PaymentMethod;
  payment_status: "pending" | "paid" | "failed" | "refund_due" | "refunded"; fulfilment: "delivery" | "collection";
  customer_name: string; customer_phone: string; customer_email: string; street: string | null; suburb: string | null; postal_code: string | null; delivery_instructions: string | null;
  zone_name: string | null; eta_min: number | null; eta_max: number | null; subtotal_cents: number; discount_cents: number; delivery_fee_cents: number; total_cents: number; promo_code: string | null;
  is_test: boolean; driver_id?: string | null; driver_name?: string | null; driver?: { name: string } | null; cancel_reason: string | null; placed_at: string; accepted_at: string | null; completed_at: string | null;
  next: OrderStatus[]; location: { name: string; address: string | null; suburb: string | null; phone: string | null; whatsapp: string | null; email: string | null } | null;
  items: OrderItem[]; timeline?: { status: OrderStatus; at: string }[];
};
export type OrderDetail = Order & {
  events: { id: number; kind: string; from_status: string | null; to_status: string | null; detail: string | null; actor_name: string; created_at: string }[];
  notes: { id: string; body: string; author_name: string; created_at: string }[];
  payments: { id: string; provider: string; mode: string; amount_cents: number; status: string; provider_reference: string | null; created_at: string }[];
  notifications: { id: string; template: string; audience: string; recipient: string; status: string; last_error: string | null }[];
  drivers: { id: string; name: string }[];
};
export type StaffProfile = { user_id: string; name: string; role: string; role_name: string; location_id: string | null; permissions: string[] };
export type Report = {
  totals: { orders: number; sales_cents: number; average_cents: number; delivery_fees_cents: number; discounts_cents: number };
  daily: { day: string; orders: number; sales_cents: number }[]; products: { name: string; quantity: number; sales_cents: number }[];
  categories: { name: string; quantity: number; sales_cents: number }[]; fulfilment: { name: string; orders: number; sales_cents: number }[]; cancelled: number;
};
