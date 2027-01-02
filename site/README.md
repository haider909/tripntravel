# TripnTravel website and staff portal (Next.js App Router)

Run from the `site` folder using the system Node version (`nvm deactivate && nvm use system`):

    npm install          first time only
    npm run db:init      initialize and seed local SQLite database (.env -> DATABASE_URL)
    npm run dev          start the Next.js dev server at http://localhost:3000
    npm run build        build the production Next.js app
    npm run start        serve the production build
    npm run lint         run Next.js ESLint checks
    npm run typecheck    run TypeScript checks
    npm run assets       regenerate optimised images in public/img and marquee CSS from ../assets
    npm test             trip rules and database checks (writes nothing)
    npm run test:server     security, staff role and booking tests, after a build, in a copy without .env
    npm run test:roles      staff role checks, on a running test copy only

Flight bookings are requests: staff reply with the fare.

- Page text, contact details, domain, Supabase address: `src/lib/site.ts` and `src/lib/content.ts`
- Supabase config: `.env` (`NEXT_PUBLIC_APP_MODE="supabase"`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
- Local database config: `.env.local` (`DATABASE_URL="file:./data/tripntravel.db"`, `UPLOAD_DIR="./data/uploads"`, `NEXT_PUBLIC_APP_MODE="local"` — overrides `.env` locally; remove `.env.local` to use Supabase).
- Default local accounts (seeded on first run):
  - Staff portal (`/admin/`): `staff@tripntravel.pk` / `staff12345`
  - Customer account (`/account/`): `customer@tripntravel.pk` / `customer123` (or register a new account at `/account/?register`)
  - These exist only in the local SQLite database. Never create them in Supabase, or give one admin rights there: the repository is public.
- Packages: add or edit them in `/admin/`, and live pages load active packages directly from SQLite.

## Give someone staff access

On the live site (own-server database) an owner does this in **Staff portal > Profile > Staff accounts**. The steps below are only for the Supabase fallback.

1. Supabase dashboard > Authentication > Users > Add user (set a password, auto confirm).
2. SQL Editor:

       update public.profiles set is_admin = true
       where id = (select id from auth.users where email = 'THEIR EMAIL');

A colleague appears in the portal chat after signing in once.

## Booking flow without a flight API

Customer (signed in) sends a trip > staff send up to 3 options and bank details > customer chooses and uploads a receipt >
staff check the money arrived and upload the e-ticket > customer downloads it.

## Database scripts (`database/`)

The full list, in the order to run them, is in `database/README.md`.

The first four below were run on the live project on 2026-12-08. Do not run them again there.
Also applied there: `lead-fields.sql`, `staff-positions.sql`, `profiles.sql` and `auto-tasks.sql`.
`staff-list.sql` is a template to fill in when adding staff.
For a new Supabase project they also need the base tables, which are not included here.

| File | What it does |
|---|---|
| `booking-offers.sql` | Flight options, choosing, e-ticket upload |
| `fix-delete-account.sql` | Makes "Delete my account" work |
| `spam-limit.sql` | Limits guest requests: 3 per number and 30 in total per 10 minutes |
| `customer-alerts.sql` | Emails customers: received, price ready, payment, confirmed (with e-ticket link), cancelled, refund updates, flight delayed/cancelled/changed |
| `email-alerts.sql` | Email alerts. Fill in the values in the SQL Editor only, never in this file |
| `payment-settings.sql` | Bank and wallet details, changed in the staff portal by the owner only |
| `business-phone.sql` | Business phone number, changed in the staff portal by the owner only |
| `booking-receipt.sql` | Emails a receipt when a booking is confirmed (Resend, or Brevo without a domain) |
| `gmail-mail.sql` | Sends all emails from your own Gmail, using the script in `gmail-sender.gs` |
| `coupons.sql` | Coupon codes: made in the staff portal, used at checkout |
| `discounts.sql` | Percentage discounts on packages |
| `weekly-newsletter.sql` | Emails subscribers every Monday: most booked packages, then soonest departures |
| `reviews.sql` | Customer reviews. Run before `review-photo.sql` |
| `review-photo.sql` | Review photos, the review request email, a staff task per review; staff can only publish or hide a review or its picture |

## Reviews

When a booking is confirmed, the customer gets an email asking for a review and writes it in My account (photo optional).
Staff get a task, then publish or hide it under Packages > Customer reviews. The home page shows published reviews.

## Email alerts

Supabase > Krosyn connector "Staff alerts" > Resend > inbox. Only the alert type and reference are sent.
The Resend key lives in the Krosyn header; the Krosyn token lives in the Supabase function `notify_staff`.
With the sender `onboarding@resend.dev`, verify the domain in Resend before sending to other addresses.
Sign-up and password emails are separate and still need SMTP settings in Supabase.

## Customer emails

Run `email-alerts.sql` first, then `customer-alerts.sql` (replace the two PASTE_ values in the SQL Editor only).
Build a second Krosyn connector "Customer emails" > Resend, send the fields `to, subject, headline, message, button_text, button_url, ref, label, accent, accent_soft`
and use `email/customer-notification.html` as the email body (the colours and the short `label` come from the same message).
Every email links to the themed page `/notice/?e=<event>&ref=<ref>`, which shows no personal data.
The e-ticket link is a signed link that works for 7 days without signing in, and is created when staff upload the ticket. Anyone holding the link can open the ticket until it expires; customers can always download it from My account.
Guests only get emails if they typed an email address. Local mode, which the live site uses, sends its own emails once the `SMTP_` settings in `.env.example` are filled in.

## E-tickets

On a paid flight booking, staff fill in a short form (PNR, passengers, flights) under "Create the branded e-ticket". The site draws a TripnTravel A4 ticket in the browser, saves it as a PDF in the customer's private folder, confirms the booking and the confirmation email links to it. Uploading your own PDF or photo still works.

## Backups

`npm run backup` saves everything to `backups/<timestamp>/` (git-ignored, it holds customer data): every table, auth users, and every file in every storage bucket, plus a `manifest.json`.

```
SUPABASE_SERVICE_ROLE_KEY=... npm run backup        # cloud
npm run backup -- --local                           # local SQLite data/ copy
```

Password hashes are not exported by the API. For a full database dump use `pg_dump` with the connection string from Supabase, Settings, Database.

If you leave Supabase or Krosyn:

- Data: the JSON files are plain rows, so they can be imported into any Postgres or SQLite. Schema is in `database/*.sql`.
- Emails: the database only POSTs a JSON payload (to, subject, headline, message, button_text, button_url, accent, ...) to one HTTPS URL. Point `customer_mail_url` at any service that accepts it, such as your own endpoint calling Resend. The HTML template is `email/customer-notification.html`.

## Staff chat and calls

Calls are one to one, ring only while the portal is open, and have no relay server, so some networks block them.
Any staff account can read chat attachments.

## Hotels, transport and insurance

Staff add them under Packages in `/admin/` by choosing the type. Hotels and transport are always quoted first;
the customer cannot pay a listed price directly.

## Payments

Customers pay by bank transfer, Raast, JazzCash or Easypaisa, whichever are saved: an owner enters the account details under
**Bookings > Payment details**, the customer uploads a receipt, and staff confirm after checking the money in the bank app.
The site takes no card payments.

## Umrah page extras

Prayer times come from [AlAdhan](https://aladhan.com) and exchange rates from
[ExchangeRate-API](https://www.exchangerate-api.com) (its credit link must stay on the page). Both are free and need
no key. If one is down, its box is left out. The prayer box shows a live Makkah clock, highlights the next prayer
and loads the new day's times by itself. The converter turns Saudi riyal (SR), UAE dirham (AED) and US dollar ($)
into rupees.

## Live flight prices

Dates more than 330 days away are not searched, because airlines have not opened seats yet. The customer sees a short
note and carries on, and staff find the fare.

The flight list shows Google Flights prices through [serpapi.com](https://serpapi.com) (free plan available).
Create an account there, then add this line to `.env` (server only, never commit it):

```
SERPAPI_KEY=your-key
```

Without it, customers continue without prices and you send them the fare.

The site makes at most 25 new searches in 24 hours, so a bot cannot use up the month's allowance in a day. Prices already
looked up in the last 30 minutes do not count. Change `DAILY_LIMIT` in `src/app/api/flights/route.ts` if you move to a paid plan.
