import { notFound } from "next/navigation";
import { PrintNow } from "@/components/admin/print-now";
import { dateTime, rand } from "@/lib/format";
import { requireStaff } from "@/lib/server";
import { userClient } from "@/lib/supabase";
import type { OrderDetail } from "@/lib/types";
export const metadata = { title: "Receipt", robots: { index: false } };
/** 80 mm receipt. Prints on a till roll or ordinary paper. */
export default async function Receipt({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff(); const { id } = await params; if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); const { data } = await (await userClient()).rpc("admin_order", { p_order: id }); if (!data) notFound(); const o = data as OrderDetail, line = "my-2 border-t border-dashed border-black";
  return <main className="mx-auto w-[76mm] p-2 text-[13px] leading-snug text-black"><style>{"@page{margin:3mm}"}</style><PrintNow /><p className="text-center text-xl font-extrabold">Studio411</p><p className="text-center">{o.location?.name}<br />{[o.location?.address, o.location?.suburb].filter(Boolean).join(", ")}{o.location?.phone && <><br />{o.location.phone}</>}</p>{o.is_test && <p className="mt-2 border-2 border-black text-center font-bold">TEST ORDER</p>}<div className={line} />
    <p className="text-center text-lg font-extrabold">{o.reference}</p><p className="text-center text-base font-bold">{o.fulfilment === "delivery" ? "Delivery" : "Collection"}</p><p>{dateTime(o.placed_at)}<br />{o.customer_name}, {o.customer_phone}</p>{o.fulfilment === "delivery" && <p>{o.street}, {o.suburb}, {o.postal_code}{o.delivery_instructions && <><br /><b>{o.delivery_instructions}</b></>}</p>}<div className={line} />
    {o.items.map((i) => <div key={i.id} className="mb-1.5"><p className="flex justify-between gap-2"><b>{i.quantity} × {i.product_name}</b><span>{rand(i.line_total_cents)}</span></p>{i.options.map((x) => <p key={x.group + x.name} className="pl-4">{x.name}</p>)}{i.note && <p className="pl-4 font-bold">Note: {i.note}</p>}</div>)}<div className={line} />
    {[["Subtotal", o.subtotal_cents], ...(o.discount_cents ? [["Discount", -o.discount_cents]] : []), ...(o.fulfilment === "delivery" ? [["Delivery", o.delivery_fee_cents]] : [])].map(([a, b]) => <p key={a} className="flex justify-between"><span>{a}</span><span>{rand(b as number)}</span></p>)}<p className="mt-1 flex justify-between text-base font-extrabold"><span>Total</span><span>{rand(o.total_cents)}</span></p><p className="mt-1 text-center font-bold">{o.payment_status === "paid" ? "Paid" : o.payment_status === "refunded" ? "Refunded" : o.payment_status === "refund_due" ? "Refund due" : "NOT PAID"}</p></main>;
}
