"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { assignDriver, setPayment, setStatus } from "@/app/admin/actions";
import type { FormState } from "@/app/(shop)/actions";
import type { OrderDetail, OrderStatus } from "@/lib/types";
import { nextLabel } from "./orders-board";
import { ActionButton, Note } from "./ui";
const REASONS = ["An item is out of stock", "The kitchen is too busy", "We can't deliver to this address", "The customer asked to cancel"];
export function OrderActions({ o, canPay }: { o: OrderDetail; canPay: boolean }) {
  const router = useRouter(), [busy, go] = useTransition(), [m, setM] = useState<FormState>(null), [rejecting, setRejecting] = useState(false), [reason, setReason] = useState(REASONS[0]), [other, setOther] = useState("");
  const act = (f: () => Promise<FormState>) => go(async () => { const r = await f(); setM(r?.error ? r : null); if (!r?.error) setRejecting(false); router.refresh(); });
  const fresh = ["received", "payment_confirmed"].includes(o.status);
  return <div className="space-y-4"><div className="flex flex-wrap gap-2">{o.next.filter((s) => s !== "cancelled").map((s) => <button key={s} className="btn btn-main" disabled={busy} onClick={() => act(() => setStatus(o.id, s as OrderStatus))}>{nextLabel(s, o.fulfilment)}</button>)}{o.next.includes("cancelled") && !rejecting && <button className="btn btn-danger" onClick={() => setRejecting(true)}>{fresh ? "Reject order" : "Cancel order"}</button>}
      {canPay && o.payment_method !== "online" && ["pending", "failed"].includes(o.payment_status) && o.status !== "cancelled" && <ActionButton className="btn btn-line" run={() => setPayment(o.id, "paid")}>Mark as paid</ActionButton>}{canPay && o.payment_status === "refund_due" && <ActionButton className="btn btn-line" confirm="Have you sent the refund?" run={() => setPayment(o.id, "refunded")}>Mark as refunded</ActionButton>}</div>
    {rejecting && <div className="border-l-4 border-chilli bg-chilli-soft p-4"><label className="label" htmlFor="reason">Reason (the customer sees this)</label><select id="reason" className="field field-sm" value={reason} onChange={(e) => setReason(e.target.value)}>{REASONS.map((r) => <option key={r}>{r}</option>)}<option value="">Something else</option></select>{!reason && <input className="field field-sm mt-2" aria-label="Other reason" value={other} maxLength={200} onChange={(e) => setOther(e.target.value)} />}{o.payment_status === "paid" && o.total_cents > 0 && <p className="mt-3 font-semibold">This order is paid. Refund the customer in your payment provider&apos;s dashboard, then mark it as refunded here.</p>}<div className="mt-3 flex gap-2"><button className="btn btn-danger btn-sm" disabled={busy || !(reason || other.trim())} onClick={() => act(() => setStatus(o.id, "cancelled", reason || other))}>{fresh ? "Reject order" : "Cancel order"}</button><button className="btn btn-line btn-sm" onClick={() => setRejecting(false)}>Keep order</button></div></div>}
    {o.fulfilment === "delivery" && !["delivered", "cancelled"].includes(o.status) && <div><label className="label" htmlFor="driver">Delivery person</label><select id="driver" className="field field-sm max-w-xs" disabled={busy} value={o.driver_id ?? ""} onChange={(e) => act(() => assignDriver(o.id, e.target.value || null))}><option value="">Not assigned</option>{o.drivers.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>}<Note s={m} /></div>;
}
