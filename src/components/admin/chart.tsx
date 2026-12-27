"use client";
import { useState } from "react";
import { rand } from "@/lib/format";
export type Bar = { key: string; label: string; short: string; cents: number; orders: number };
/** Sales per period: one series, bars from zero, with a tooltip and a table for the same numbers. */
export function SalesChart({ data }: { data: Bar[] }) {
  const [on, setOn] = useState<number | null>(null), raw = Math.max(...data.map((d) => d.cents), 0) / 100;
  const pow = 10 ** Math.floor(Math.log10(Math.max(raw, 1))), step = [1, 2, 5, 10].map((m) => (m * pow) / 2).find((x) => raw / x <= 4) ?? pow, top = Math.max(step * Math.max(1, Math.ceil(raw / step)), 1), ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const every = Math.ceil(data.length / 8), a = on === null ? null : data[on];
  if (!raw) return <p className="border-y border-line py-10 text-center text-ink-soft">No sales in this period.</p>;
  return <figure><div className="relative grid grid-cols-[3.5rem_1fr]"><div className="relative h-56 text-right text-xs text-ink-soft" aria-hidden>{ticks.map((t) => <span key={t} className="absolute right-2 translate-y-1/2 tabular-nums" style={{ bottom: `${(t / top) * 100}%` }}>{rand(t * 100)}</span>)}</div>
    <div className="relative h-56" onMouseLeave={() => setOn(null)}>{ticks.map((t) => <div key={t} aria-hidden className={`absolute inset-x-0 border-t ${t ? "border-line" : "border-ink-soft"}`} style={{ bottom: `${(t / top) * 100}%` }} />)}
      <div className="absolute inset-0 flex">{data.map((d, i) => <button key={d.key} type="button" className="group flex h-full min-w-0 flex-1 cursor-default items-end justify-center px-px" onMouseEnter={() => setOn(i)} onFocus={() => setOn(i)} onBlur={() => setOn(null)} aria-label={`${d.label}: ${rand(d.cents)}, ${d.orders} orders`}><span className={`w-full max-w-6 rounded-t-[4px] ${on === null || on === i ? "bg-ink" : "bg-ink/45"}`} style={{ height: d.cents ? `max(2px, ${(d.cents / 100 / top) * 100}%)` : 0 }} /></button>)}</div>
      {a && <div role="status" className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap bg-ink px-3 py-1.5 text-sm text-white" style={{ left: `clamp(4.5rem, ${((on! + .5) / data.length) * 100}%, calc(100% - 4.5rem))` }}><b>{rand(a.cents)}</b>, {a.orders} {a.orders === 1 ? "order" : "orders"}<br />{a.label}</div>}</div></div>
    <div className="ml-14 mt-2 flex text-xs text-ink-soft" aria-hidden>{data.map((d, i) => <span key={d.key} className="flex min-w-0 flex-1 justify-center">{i % every === 0 && <span className="shrink-0 whitespace-nowrap">{d.short}</span>}</span>)}</div>
    <details className="mt-3"><summary className="link text-sm">Show as a table</summary><table className="mt-2 w-full max-w-md text-sm tabular-nums"><thead><tr className="border-b-2 border-ink text-left"><th className="py-1">Period</th><th className="text-right">Orders</th><th className="text-right">Sales</th></tr></thead><tbody>{data.map((d) => <tr key={d.key} className="border-b border-line"><td className="py-1">{d.label}</td><td className="text-right">{d.orders}</td><td className="text-right">{rand(d.cents)}</td></tr>)}</tbody></table></details></figure>;
}
