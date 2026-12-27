"use client";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/(shop)/actions";
import { saveSettings } from "@/app/admin/actions";
import { Note } from "./ui";
export function SettingsForm({ v }: { v: Record<string, string | boolean> }) {
  const [st, run, busy] = useActionState<FormState, FormData>(saveSettings, null), [x, setX] = useState(v);
  const t = (k: string, label: string, area?: boolean, hint?: string) => <div className={area ? "sm:col-span-2" : ""}><label className="label" htmlFor={k}>{label}</label>{area ? <textarea id={k} name={k} rows={3} className="field field-sm" value={x[k] as string} onChange={(e) => setX({ ...x, [k]: e.target.value })} /> : <input id={k} name={k} className="field field-sm" value={x[k] as string} onChange={(e) => setX({ ...x, [k]: e.target.value })} />}{hint && <p className="hint mt-1">{hint}</p>}</div>;
  const c = (k: string, label: string) => <label className="flex min-h-10 items-center gap-3"><input type="checkbox" name={k} checked={x[k] as boolean} onChange={(e) => setX({ ...x, [k]: e.target.checked })} className="size-5 accent-ink" />{label}</label>;
  return <form action={run} className="space-y-5"><div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">{t("tagline", "Homepage headline")}{t("instagram", "Instagram link", false, "Starts with https://")}{t("facebook", "Facebook link")}{t("intro", "Homepage introduction", true)}{t("about", "About Studio411", true)}</div><fieldset><legend className="label">Payment methods</legend>{c("online", "Card and instant EFT, through the payment provider")}{c("cash_on_collection", "Cash when collecting")}{c("manual_eft", "Manual EFT, checked by staff")}</fieldset>{x.manual_eft && t("eft", "Bank details shown after ordering", true)}{!x.manual_eft && <input type="hidden" name="eft" value={x.eft as string} />}<Note s={st} /><button className="btn btn-main btn-sm" disabled={busy}>Save settings</button></form>;
}
