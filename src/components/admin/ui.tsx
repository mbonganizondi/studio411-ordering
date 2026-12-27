"use client";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/(shop)/actions";
import { deleteRow, saveRow } from "@/app/admin/actions";

export type FieldDef = { name: string; label: string; type?: "text" | "textarea" | "money" | "number" | "check" | "select" | "list" | "datetime" | "date" | "email" | "tel"; options?: [string, string][]; hint?: string; wide?: boolean; placeholder?: string };
type Values = Record<string, unknown>;
const local = (v: string) => new Date(+new Date(v) + 72e5).toISOString().slice(0, 16);  // Johannesburg is always UTC+2
const show = (f: FieldDef, v: unknown) => v == null ? "" : f.type === "money" ? (Number(v) % 100 ? (Number(v) / 100).toFixed(2) : Number.isFinite(Number(v)) ? String(Number(v) / 100) : String(v)) : f.type === "datetime" ? local(String(v)) : f.type === "list" ? (v as string[]).join(", ") : String(v);

export function Fields({ fields, values, id }: { fields: FieldDef[]; values: Values; id: string }) {
  return <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{fields.map((f) => { const k = `${id}-${f.name}`, v = values[f.name];
    if (f.type === "check") return <label key={k} className="flex min-h-10 items-center gap-3 self-end font-semibold"><input type="checkbox" name={f.name} defaultChecked={!!v} className="size-5 accent-ink" />{f.label}</label>;
    const common = { id: k, name: f.name, className: "field field-sm", defaultValue: show(f, v), placeholder: f.placeholder };
    return <div key={k} className={f.wide || f.type === "textarea" || f.type === "list" ? "sm:col-span-2" : ""}><label className="label" htmlFor={k}>{f.label}{f.type === "money" && " (R)"}</label>
      {f.type === "select" ? <select {...common}>{f.options!.map(([a, b]) => <option key={a} value={a}>{b}</option>)}</select> : f.type === "textarea" || f.type === "list" ? <textarea {...common} rows={f.type === "list" ? 2 : 3} /> : <input {...common} type={f.type === "datetime" ? "datetime-local" : f.type === "money" ? "text" : f.type ?? "text"} inputMode={f.type === "money" ? "decimal" : undefined} />}
      {f.hint && <p className="hint mt-1">{f.hint}</p>}</div>; })}</div>;
}
export const Note = ({ s }: { s: FormState }) => s ? <p className={`notice py-2 ${s.error ? "notice-bad" : "notice-good"}`} role={s.error ? "alert" : "status"}>{s.error ?? s.ok}</p> : null;

/** Add or edit one record. After an error the form keeps what was typed. */
export function RowForm({ table, id, values = {}, fields, hidden = {}, canDelete, onAction, button }: { table: string; id?: string; values?: Values; fields: FieldDef[]; hidden?: Record<string, string>; canDelete?: boolean; onAction?: (s: FormState, f: FormData) => Promise<FormState>; button?: string }) {
  const [st, run, busy] = useActionState(async (p: { r: FormState; v: Values; n: number }, f: FormData) => {
    const r = await (onAction ?? saveRow)(null, f), raw: Values = {};
    if (r?.error) for (const x of fields) { const t = String(f.get(x.name) ?? ""); raw[x.name] = x.type === "check" ? t === "on" : x.type === "money" ? (t && Number.isFinite(Number(t)) ? Number(t) * 100 : t ? t : null) : x.type === "datetime" ? (t ? `${t}:00+02:00` : null) : x.type === "list" ? t.split(",").map((y) => y.trim()).filter(Boolean) : t; }
    return { r, v: r?.error ? raw : id ? {} : {}, n: p.n + 1 };
  }, { r: null, v: {}, n: 0 });
  const [del, setDel] = useState<FormState>(null), [ask, setAsk] = useState(false), [deleting, go] = useTransition();
  return <form action={run} key={st.n} className="space-y-4"><input type="hidden" name="_table" value={table} /><input type="hidden" name="_id" value={id ?? ""} /><input type="hidden" name="_checks" value={fields.filter((f) => f.type === "check").map((f) => f.name).join(",")} />
    {Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}<Fields fields={fields} values={{ ...values, ...st.v }} id={`${table}-${id ?? "new"}`} /><Note s={del ?? st.r} />
    <div className="flex flex-wrap gap-2"><button className="btn btn-main btn-sm" disabled={busy}>{busy ? "Saving" : button ?? (id ? "Save" : "Add")}</button>
      {id && canDelete && (ask ? <><button type="button" className="btn btn-danger btn-sm" disabled={deleting} onClick={() => go(async () => { const r = await deleteRow(table, id); if (r?.error) { setDel(r); setAsk(false); } })}>Yes, delete it</button><button type="button" className="btn btn-line btn-sm" onClick={() => setAsk(false)}>Keep it</button></> : <button type="button" className="btn btn-danger btn-sm" onClick={() => setAsk(true)}>Delete</button>)}</div></form>;
}
/** A row that opens to its edit form. */
export const Row = ({ title, meta, children, off }: { title: React.ReactNode; meta?: React.ReactNode; children: React.ReactNode; off?: boolean }) => <details className="group border-b border-line"><summary className="flex min-h-14 list-none flex-wrap items-center gap-x-4 gap-y-1 py-2.5 [&::-webkit-details-marker]:hidden"><span className={`font-bold ${off ? "text-ink-soft" : ""}`}>{title}</span><span className="flex-1 text-[.95rem] text-ink-soft">{meta}</span><span className="link text-sm group-open:hidden">Edit</span><span className="link hidden text-sm group-open:inline">Close</span></summary><div className="mb-5 border-l-4 border-yolk bg-mist p-4">{children}</div></details>;
export const Adder = ({ label, children }: { label: string; children: React.ReactNode }) => <details className="group mt-4"><summary className="btn btn-yolk btn-sm list-none [&::-webkit-details-marker]:hidden">{label}</summary><div className="mt-4 border-l-4 border-yolk bg-mist p-4">{children}</div></details>;
export function ActionButton({ run, children, className = "btn btn-line btn-sm", confirm }: { run: () => Promise<FormState | void>; children: React.ReactNode; className?: string; confirm?: string }) {
  const [busy, go] = useTransition(), [m, setM] = useState<FormState>(null), [ask, setAsk] = useState(false), router = useRouter();
  const act = () => go(async () => { const r = await run(); setAsk(false); setM(r?.error ? r : null); router.refresh(); });
  return <span className="inline-flex flex-wrap items-center gap-2">{ask ? <><span className="text-sm font-semibold">{confirm}</span><button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={act}>Yes</button><button type="button" className="btn btn-line btn-sm" onClick={() => setAsk(false)}>No</button></> : <button type="button" className={className} disabled={busy} onClick={() => (confirm ? setAsk(true) : act())}>{children}</button>}{m?.error && <span className="text-sm font-semibold text-chilli" role="alert">{m.error}</span>}</span>;
}
