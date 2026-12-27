import { z } from "zod";
const uuid = z.guid();
export const phone = z.string().trim().transform((s) => s.replace(/[\s()-]/g, "")).refine((s) => /^(\+\d{9,15}|0\d{9})$/.test(s), "Enter a phone number like 082 123 4567.");
export const email = z.email("Enter a valid email address.").max(200);
export const cartSchema = z.object({
  location_id: uuid, fulfilment: z.enum(["delivery", "collection"]), suburb: z.string().max(80).nullish(), promo_code: z.string().max(24).nullish(),
  items: z.array(z.object({ product_id: uuid, quantity: z.int().min(1).max(50), option_ids: z.array(uuid).max(30), note: z.string().max(200).nullish() })).max(60),
});
export const orderSchema = cartSchema.extend({
  idempotency_key: uuid, expected_total_cents: z.int().min(0), payment_method: z.enum(["online", "cash_on_collection", "manual_eft"]),
  name: z.string().trim().min(2, "Enter your name.").max(120), phone, email,
  street: z.string().trim().max(200).nullish(), postal_code: z.string().trim().nullish(), instructions: z.string().trim().max(300).nullish(),
}).superRefine((v, c) => {
  if (v.fulfilment !== "delivery") return;
  if (!v.street || v.street.length < 4) c.addIssue({ code: "custom", path: ["street"], message: "Enter your street address." });
  if (!/^\d{4}$/.test(v.postal_code ?? "")) c.addIssue({ code: "custom", path: ["postal_code"], message: "Enter a 4-digit postal code." });
});
export const fieldErrors = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [i.path.join("."), i.message]));
