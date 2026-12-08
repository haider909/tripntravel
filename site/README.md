# TripnTravel website and staff portal

On this Windows computer use `npm.cmd` (PowerShell blocks plain `npm`). Run from the `site` folder.

    npm.cmd install       first time only
    npm.cmd run serve     build and preview at http://127.0.0.1:8080 (keep the window open)
    npm.cmd run build     publishable site in dist/
    npm.cmd run check     looks for broken links and SEO mistakes
    npm.cmd test          trip rules and live Supabase access rules (writes nothing)

Upload the contents of `dist/` to publish. Flight bookings are requests: staff reply with the fare.

- Page text, contact details, domain, Supabase address: `src/content.mjs`
- Data: Supabase project `tripntravel`. Access is enforced by row level security.
- Packages: add them in the staff portal, then build and upload again.

## Give someone staff access

1. Supabase dashboard > Authentication > Users > Add user (set a password, auto confirm).
2. SQL Editor:

       update public.profiles set is_admin = true
       where id = (select id from auth.users where email = 'THEIR EMAIL');

A colleague appears in the portal chat after signing in once.

## Booking flow without a flight API

Customer (signed in) sends a trip > staff send up to 3 options and bank details > customer chooses and uploads a receipt >
staff check the money arrived and upload the e-ticket > customer downloads it.

## Database scripts (`database/`)

The first four below were run on the live project on 2026-12-08. Do not run them again there.
Also applied there: `lead-fields.sql`, `staff-positions.sql`, `profiles.sql` and `auto-tasks.sql`.
`staff-list.sql` is a template to fill in when adding staff.
For a new Supabase project they also need the base tables, which are not included here.

| File | What it does |
|---|---|
| `booking-offers.sql` | Flight options, choosing, e-ticket upload |
| `fix-delete-account.sql` | Makes "Delete my account" work |
| `spam-limit.sql` | Limits guest requests: 3 per number and 30 in total per 10 minutes |
| `email-alerts.sql` | Email alerts. Fill in the values in the SQL Editor only, never in this file |

## Email alerts

Supabase > Krosyn connector "Staff alerts" > Resend > inbox. Only the alert type and reference are sent.
The Resend key lives in the Krosyn header; the Krosyn token lives in the Supabase function `notify_staff`.
With the sender `onboarding@resend.dev`, verify the domain in Resend before sending to other addresses.
Sign-up and password emails are separate and still need SMTP settings in Supabase.

## Staff chat and calls

Calls are one to one, ring only while the portal is open, and have no relay server, so some networks block them.
Any staff account can read chat attachments.
