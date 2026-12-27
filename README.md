# Studio411 online ordering

Food ordering for Studio411: a phone-first shop customers can install, and a staff dashboard for orders, menu, delivery, promotions and reports. Built with Next.js, TypeScript, Tailwind CSS and Supabase, hosted on Vercel.

## Try it on your computer

You need Node.js 20.9 or newer. No accounts are needed.

```
npm install
npm run demo
```

- Shop: http://localhost:3000
- Dashboard: http://localhost:3000/admin with `owner@demo.local` and `demo-owner-411` (this login exists only in the demo)

The demo runs the real database rules on your computer and keeps its data in `.local/`. Delete that folder to start again.

## Where things are

| Folder | What it holds |
|---|---|
| `src/app/(shop)` | Customer pages |
| `src/app/admin` | Staff dashboard and its actions |
| `src/app/api` | Pricing, orders, payment messages, exports |
| `src/lib/payments` | Payment layer: PayFast, Yoco and the test gateway |
| `src/lib/notify` | Email templates and delivery queue |
| `src/app/globals.css` | Brand colours and type, all in one place |
| `src/components/shop/brand.tsx` | The logo. Replace its contents with the real one |
| `supabase/migrations` | Database, business rules and security |
| `supabase/seed.sql` | Generic starting content, also used by the tests |
| `supabase/demo-content.sql` | Studio411's menu, prices and photos from its Instagram pages |

## Guides

- [Going live](docs/GOING-LIVE.md): hosting, payments, email and the launch checklist
- [How it works](docs/ARCHITECTURE.md): design decisions, order flow, security, adding features
- [Testing](docs/TESTING.md): what is tested, what is not, and how to run it
