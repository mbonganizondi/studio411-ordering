"use client";
import type { CheckoutResult } from "@/lib/payments/types";
/** Sends the browser to the gateway, by link or by posting its form. */
export function goPay(c: CheckoutResult) {
  if (c.kind === "redirect") { window.location.assign(c.url); return; }
  const f = document.createElement("form"); f.method = "POST"; f.action = c.action;
  for (const [k, v] of Object.entries(c.fields)) { const i = document.createElement("input"); i.type = "hidden"; i.name = k; i.value = v; f.append(i); }
  document.body.append(f); f.submit();
}
