"use client";
import { useActionState } from "react";
import type { FormState } from "@/app/(shop)/actions";
type F = { name: string; label: string; type?: string; autoComplete?: string; defaultValue?: string; hint?: string; inputMode?: "numeric"; maxLength?: number; required?: boolean };
/** A small form wired to a server action, with its result announced underneath. */
export function ActionForm({ action, fields, button, hidden, children, reset }: { action: (s: FormState, f: FormData) => Promise<FormState>; fields: F[]; button: string; hidden?: Record<string, string>; children?: React.ReactNode; reset?: boolean }) {
  const [state, run, busy] = useActionState(async (_: { r: FormState; v: Record<string, string>; n: number }, f: FormData) => { const r = await action(null, f); return { r, v: r?.error || !reset ? (Object.fromEntries([...f].filter(([k, x]) => typeof x === "string" && k !== "password")) as Record<string, string>) : {}, n: _.n + 1 }; }, { r: null, v: {}, n: 0 });
  return <form action={run} className="space-y-4" key={state.n}>{Object.entries(hidden ?? {}).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    {fields.map(({ label, hint, required = true, ...f }) => <div key={f.name}><label className="label" htmlFor={`${button}-${f.name}`}>{label}</label><input id={`${button}-${f.name}`} className="field" required={required} {...f} defaultValue={state.v[f.name] ?? f.defaultValue} />{hint && <p className="hint mt-1">{hint}</p>}</div>)}{children}
    {state.r && <p className={`notice ${state.r.error ? "notice-bad" : "notice-good"}`} role={state.r.error ? "alert" : "status"}>{state.r.error ?? state.r.ok}</p>}
    <button className="btn btn-main w-full sm:w-auto" disabled={busy}>{busy ? "One moment" : button}</button></form>;
}
