# Testing

| Command | What it checks | Needs |
|---|---|---|
| `npm run typecheck` | Types | Nothing |
| `npm run test:unit` | PayFast and Yoco signing and message checks | Nothing |
| `npm run test:db` | Pricing, promotions, payments, permissions, simultaneous orders | `TEST_DATABASE_URL` for an empty Postgres server |
| `npm run test:e2e` | The full journey in Chrome, customer and staff | A build made with the demo settings, and Chrome |

To build for `test:e2e`:

```
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_local npm run build
npm run test:e2e
```

Set `CHROME_PATH` if Chrome is not at `/usr/bin/google-chrome`. Screenshots are saved in `test-output/`.

## Not covered by these tests

- **PayFast and Yoco themselves.** The code follows their published message formats and is tested with simulated messages. It has not taken a payment in either sandbox, because that needs your credentials. Do that before going live.
- **Resend.** Tested against a stand-in email server.
- **Supabase's hosted sign-in emails.** The browser tests use `scripts/local/supabase.mjs`, a small stand-in for Supabase's web API on a real Postgres engine.
- **iPhone Safari.** Tests use Chrome.
