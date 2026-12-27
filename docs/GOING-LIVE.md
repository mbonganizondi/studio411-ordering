# Going live

## 1. Database (Supabase)

1. Create a project at supabase.com. London (`eu-west-2`) is the closest region to South Africa on the standard list.
2. In the SQL editor, run each file in `supabase/migrations` in number order, then `supabase/seed.sql`, then `supabase/demo-content.sql` for Studio411's own menu and photos. Run each one once.
3. Under **Authentication > URL configuration**, set **Site URL** to your shop address and add `https://YOUR-ADDRESS/auth/confirm` to the redirect list. Without this, links in sign-up emails go to the wrong place.
4. Under **Authentication > Emails**, connect your own email sender (SMTP). Supabase's built-in sender is for testing only and stops after a few emails an hour.

## 2. Hosting (Vercel)

1. Import this repository into Vercel.
2. Add these under **Settings > Environment Variables**, then redeploy:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |
| `SUPABASE_SECRET_KEY` | Supabase secret key. Mark it **Sensitive**. Never share it |
| `SITE_URL` | Your shop address, once you have a domain |

`/api/health` shows whether the database and ordering are connected.

Vercel's free Hobby plan is for non-commercial use, so move to a paid plan before you take real orders. Supabase's free plan pauses quiet projects and has no downloadable daily backups, so move that to a paid plan too.

## 3. First owner

Create an account on the shop's **Account** page. Then, in the Supabase SQL editor:

```sql
insert into public.staff (user_id, role_key, display_name, email)
select id, 'owner', 'Your name', email from auth.users where email = 'you@example.com';
```

Sign in at `/admin`. Add everyone else from **Staff**.

## 4. Payments

Leave `PAYMENT_PROVIDER` as `test` until everything else is ready. In test mode every page says so and no money moves.

**PayFast**

1. Get your Merchant ID, Merchant Key and set a Salt Passphrase in the PayFast dashboard.
2. Set `PAYMENT_PROVIDER=payfast`, `PAYFAST_MODE=sandbox`, and your **sandbox** `PAYFAST_MERCHANT_ID`, `PAYFAST_MERCHANT_KEY` and `PAYFAST_PASSPHRASE`. Redeploy.
3. Place an order and pay in the sandbox. The order must reach the dashboard as paid.
4. Swap in the live values and set `PAYFAST_MODE=live`. Place one small real order and refund it.

**Yoco**

1. Get your secret key from the Yoco portal. Start with the test key.
2. Register the payment message address once. Yoco shows the `whsec_` secret only in this reply, so save it:

```
curl -X POST https://payments.yoco.com/api/webhooks \
  -H "Authorization: Bearer YOUR_SECRET_KEY" -H "Content-Type: application/json" \
  -d '{"name":"studio411","url":"https://YOUR-ADDRESS/api/webhooks/yoco"}'
```

3. Set `PAYMENT_PROVIDER=yoco`, `YOCO_SECRET_KEY` and `YOCO_WEBHOOK_SECRET`. Redeploy and test, then repeat with live keys.

Refunds are made in the PayFast or Yoco dashboard, then marked as refunded on the order.

## 5. Email

1. Create an account at resend.com and verify your domain.
2. Set `EMAIL_PROVIDER=resend`, `RESEND_API_KEY` and `EMAIL_FROM`. Redeploy.
3. In the dashboard, open **Delivery and hours** and set the email that receives new orders.

## 6. Housekeeping job

Set `CRON_SECRET` to long random text. Vercel then runs a daily clean-up. While a dashboard is open, the same clean-up also runs every minute: it cancels orders left unpaid for an hour and resends failed emails. If you will often have no dashboard open, call `/api/cron/maintenance` every five minutes from any scheduler, with the header `Authorization: Bearer YOUR_CRON_SECRET`.

## 7. Launch checklist

The dashboard's **Today** page lists what is still missing. Also:

- [ ] Real menu, prices, ingredients, **allergens** and photos
- [ ] Real delivery zones, hours and contact details for the location that will fulfil orders
- [ ] Real logo in `src/components/shop/brand.tsx` and brand colours in `src/app/globals.css`
- [ ] Privacy page checked against POPIA
- [ ] One real payment and one refund
- [ ] Backups confirmed in Supabase, and one practice restore
- [ ] Ordering address in the Instagram bio

## Backups

Supabase paid plans take daily backups. Before any database change, also download a copy with `supabase db dump`. Product photos live in Supabase Storage and are not part of database backups, so keep the originals.
