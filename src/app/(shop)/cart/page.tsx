import { CartView } from "@/components/shop/cart-view";
import { getStorefront } from "@/lib/storefront";
export const metadata = { title: "Your cart" };
export default async function CartPage() { const s = await getStorefront(); return <div className="wrap pt-8"><h1>Your cart</h1>{s.location && <CartView locationId={s.location.id} zones={s.zones} delivery={s.location.delivery.enabled} collection={s.location.collection.enabled} />}</div>; }
