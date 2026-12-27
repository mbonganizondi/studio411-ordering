# How it works

```
Customer's phone ─┐                              ┌─ PayFast / Yoco / test gateway
                  ├─ Next.js on Vercel ──────────┤
Staff dashboard ──┘        │                     └─ Resend (email)
                      Supabase
        Postgres (rules, prices, permissions), sign-in, photos
```

## Main decisions

- **Prices are worked out in the database.** `quote_cart` is the only place a total is calculated. `place_order` calls it again, so a changed page or an old cart cannot change what is charged.
- **Orders change only through functions.** Staff cannot edit order rows directly. `staff_set_status` and its siblings check permission, allow only valid next steps and write to `order_events`.
- **Only a verified gateway message marks an order paid.** The page a customer returns to never does. `apply_payment_event` ignores repeats, refuses wrong amounts, and flags money that arrives for a cancelled order as a refund due.
- **One order per checkout.** Each checkout has a unique key, so double taps and retries return the same order.
- **Emails go through a queue** (`notifications`), so an email outage never blocks an order.
- **The live orders screen checks every 7 seconds** instead of holding a connection open. It recovers by itself on poor networks.

## Order steps

`received` > `payment_confirmed` > `accepted` > `preparing` > `ready` (collection) or `out_for_delivery` > `delivered`. `cancelled` is possible until the end. Cash and EFT orders skip `payment_confirmed`.

## Security

- Row Level Security is on for every table. Customers see their own orders, addresses and favourites. Staff see what their role and location allow.
- Roles: Owner, Manager, Front of house, Kitchen. Permissions are rows in `role_permissions`.
- Staff limited to one location cannot change the shared menu.
- The Supabase secret key is used only on the server. Card details never touch this app.
- Ordering, lookup, payment and staff sign-in are rate limited.
- Changes to the menu, prices, zones, staff and settings are kept in `audit_log`.

## Several locations

Hours, zones, stock, orders and staff all belong to a location. Diepkloof exists but is switched off. Give it an address, hours, zones and items, then turn on **Take online orders here**. Customers then see a location picker.

## Adding features later

| Feature | Where it fits |
|---|---|
| Another gateway, such as Peach Payments | A new file in `src/lib/payments` that implements `Gateway`, plus one line in `index.ts` |
| WhatsApp updates | A `whatsapp` channel in `src/lib/notify/index.ts`. The queue already supports it |
| WhatsApp or corporate ordering | Call `quote_cart` and `place_order` from a new route |
| Scheduled and recurring orders, meal plans | A `scheduled_for` column on `orders`, plus a job that calls `place_order` |
| Loyalty and referrals | A points table filled from `order_events` when an order is delivered |
| Driver app | A `driver` role and a page listing orders by `driver_id` |
| Reviews, catering enquiries | New tables with their own policies |
| Abandoned cart emails | Orders left at `received` are already recorded, with the customer's email |
