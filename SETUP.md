# TripnTravel — Project & Database Setup Guide

Complete setup guide for the **TripnTravel.pk** Next.js application (`site/`), covering Node environment setup, `.env` configuration, local SQLite database & file storage, cloud Supabase mode, routes, and scripts.

---

## Hosting

The live site runs on TheBeeHost at https://tripntravel.pk. A push to `main` updates it automatically in about 5 to 15 minutes, once the typecheck, lint and tests pass. See "Where the site runs now" in HOSTING-CHECKLIST.md, which also covers the cron jobs, backups and the info@ email forwarder.

## Own-server database (optional)

**The live site uses this since 20 December 2026** (`NEXT_PUBLIC_APP_MODE=local` in `.github/workflows/deploy.yml`): a SQLite file on BeeHost in `/home/tripntra/tnt-data`, with emails sent from the `info@tripntravel.pk` mailbox. Settings are listed in `site/.env.example`; scheduled jobs and the nightly backup run through `site/deploy/beehost-jobs.sh`. Supabase is only a fallback: its three scheduled jobs are turned off. Details are in section 9 of HOSTING-CHECKLIST.md.

On 23 December 2026 the staff and customer features that had been hidden in this mode were switched back on: the poster reader (needs `GEMINI_API_KEY` in the Node.js App settings on the server, then Restart), coupon codes (staff box and the checkout field), customer reviews with staff approval, the Receipts tab, payment details, the business phone box (owner only), the newsletter sign-up with its confirm and unsubscribe links, and package discount, seats left and hotel distance. The server side for all of them was already in `site/src/app/api/local`.

How the own server behaves:

- **Seats:** optional, for Umrah and tour packages. The box is hidden until staff tick **Count seats for this group**; unticking it removes the number. Where seats are entered, confirming a booking takes its travellers off, and cancelling gives them back. Staff do not lower the number by hand. If a group goes over, a high-priority task appears. Bookings confirmed before this was added are not counted.
- **References** (`TT-XXXXXX`) are unique in the database. If old duplicates exist, the site still runs and writes "references are used more than once" to its error log.
- **Files:** customers can add receipts and profile pictures (150 files at most) but cannot replace or delete a receipt or ticket.
- **Password reset link:** works once, for one hour.
- **Uploaded package pictures:** phones get a 600px copy (`?w=600`), made on the first visit and kept in `media-small` inside the uploads folder. It can be deleted safely; originals are never changed.
- **Newsletter:** sent in small groups. If a run is cut off or reaches `NEWSLETTER_DAILY_LIMIT`, the two daily jobs finish it for up to 6 days without mailing anyone twice. Each trip has its picture, date, price and button; fully booked trips are left out. Mail apps can show their own Unsubscribe button.
- **Emails:** every email also has a plain-text version, and the ticket email has the PDF attached. A failed email is tried again for 3 days, and staff see "Email not sent" with a **Send again** button. The email logo is `site/public/img/logo-mail.png`; keep `logo-email.png`, as emails already sent still show it.
- **E-ticket maker** (`site/src/lib/eticket.ts`): fills in from the flight the customer chose, takes up to 6 flights and 24 passengers, and adds pages to the same PDF by itself. The words in the PDF can be copied and searched. Its logo is `site/public/img/logo-ticket.png`.
- **Original ticket:** on a booking being paid or confirmed, staff choose "Airline's original ticket" or "TripnTravel ticket". The original goes out exactly as uploaded: up to 5 files (PDF, JPG, PNG, WebP, 5 MB each), attached to the email up to 15 MB in all, and always on the ticket page and in My account. Sending again replaces the old one. Hotel, visa and other bookings use the same upload for documents. Rules are in `site/src/lib/tickets.ts`; the paths are kept in `booking_offers.ticket_files`, a column added by itself when the new version starts.
- **Deleting an account:** a customer cannot delete it while a confirmed trip is still ahead. A confirmed booking without a travel date blocks it for 90 days after booking; cancelling the booking in the portal frees it sooner.
- **Calls:** times come from the server, so a laptop with a wrong clock still rings. Closing the page leaves the voice room at once. Old hidden call records are cleared daily.
- **New packages** stay hidden until **Show to customers** is ticked.
- **Staff chat files:** up to 50 MB. Files over 10 MB sent before 24 December 2026 may have been cut off and should be sent again.
- **Live flight prices:** every search sent to SerpApi counts towards the 25 a day.
- **Staff roles:** each role opens only its own work, checked on the server too. The list is in `site/src/lib/staff-roles.ts`; an owner chooses the role in Staff accounts and can add roles there with **+ New role**, which is also the last choice in every role list (saved in the `staff_roles` table). Staff without a role see only tasks and chat. Check it on a test copy, never on the live site: `TEST_BASE_URL=... TEST_DB=... npm run test:roles`.
- **Payments:** a refused payment needs a reason, which is emailed to the customer. Every owner is emailed when the bank details change. The site names only the ways to pay that are saved. On My account, a customer waiting to pay reads "Our staff will contact you soon", with the bank details below once they are saved; after a refused payment it says not to pay the full amount again.
- **Owner:** payment details and the business phone can only be saved by the owner account. If no account is marked as owner, the Staff portal says so.

The header logo picture has the letters exactly in its middle (768x317) and is pulled up with a negative margin so the header stays slim; the logo size per screen is set by `--lh` in `globals.css`.

## Replacing a picture

Browsers keep everything in `site/public/img/` and `site/public/posters/` for 30 days (set in `site/next.config.ts`, and in the `.htaccess` file in both folders because the web server sends these pictures itself). To replace a picture, give the new file a new name and update where it is used, or returning visitors will keep seeing the old one.

## Phone numbers

- **WhatsApp** (all WhatsApp buttons, emails and receipts): changed by the owner in the Staff portal. The fallback is `DEFAULT_PHONE` in `site/src/lib/site.ts`.
- **Calls** (Call buttons, header and footer, Google business info): `callPhone` and `callDigits` in `site/src/lib/site.ts`. Change both, then push.

## 1. Prerequisites & Node Version

This project uses **Next.js 16.5.3** (App Router, React 19, TypeScript) and Node's built-in `node:sqlite` (`DatabaseSync`) module, which requires the system Node version (**Node `v26.7.0`**).

Before running any commands, unlock the latest system Node version:

```bash
nvm deactivate && nvm use system
node -v   # v26.7.0
npm -v    # 11.19.0
```

> **Note:** Always run `npm` and `node` commands from inside the `site/` folder.

---

## 2. Quick Start (Local Mode with SQLite)

```bash
nvm deactivate && nvm use system
cd site
npm install
npm run db:init
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 3. Environment Configuration (`.env` & `.env.local`)

The project includes two environment files inside `site/` (plus `site/.env.example` as a reference):

### `site/.env` — Supabase Cloud Config

Loaded by default when `.env.local` is absent (for example, in production hosting):

```env
NEXT_PUBLIC_APP_MODE="supabase"
NEXT_PUBLIC_SUPABASE_URL="https://cjaezuvibjehyokogiwk.supabase.co"
NEXT_PUBLIC_SUPABASE_ANON_KEY="sb_publishable_dV4REKNm_8TS9-ONTgtopg_FZt275ck"
```

### `site/.env.local` — Local SQLite Database Override

Overrides `.env` automatically during local development and local builds:

```env
DATABASE_URL="file:./data/tripntravel.db"
UPLOAD_DIR="./data/uploads"
AUTH_SECRET="tripntravel-local-dev-secret-change-in-production"
NEXT_PUBLIC_APP_MODE="local"
```

### Switching Between Local DB & Supabase

- **Use Local SQLite DB (default locally):** Keep `site/.env.local` in place (`NEXT_PUBLIC_APP_MODE="local"`).
- **Use Cloud Supabase:** Remove or rename `site/.env.local` (or set `NEXT_PUBLIC_APP_MODE="supabase"`), then restart the Next.js server / rebuild.

> Both `.env`, `.env.*`, and `site/data/` are ignored by `.gitignore`.

---

## 4. Database Setup

### A. Local SQLite Database (`NEXT_PUBLIC_APP_MODE="local"`)

The local backend is implemented in `site/src/lib/local-db.ts` and `site/src/lib/local-auth.ts`, backed by Next.js Route Handlers under `site/src/app/api/local/`:

- **Database file:** `site/data/tripntravel.db` (configured via `DATABASE_URL` in `.env.local`, WAL mode + foreign keys enabled).
- **Uploaded files directory:** `site/data/uploads/` (configured via `UPLOAD_DIR` in `.env.local`), split into `documents/`, `media/`, and `staff-chat/`.

#### Initialize / Seed Database

```bash
cd site
npm run db:init
```

On first run (or automatically on the first request), `getLocalDb()` creates all 10 tables and seeds initial data if empty:

| Table | Purpose |
|---|---|
| `users` | Auth accounts with `scrypt` password hashes and metadata |
| `profiles` | User profile info (`full_name`, `phone`, `position`, `is_admin`, `details` JSON) |
| `products` | Packages (Umrah, Tours, Visas, Hotels, Transport, Insurance) |
| `quote_requests` | Public lead / quote inquiries (`TT-XXXXXX` reference, spam-limited: on the own server 8 per visitor and 3 per phone number per 10 minutes, 300 in all; newsletter sign-ups 5 per visitor) |
| `bookings` | Authenticated customer bookings and receipt metadata |
| `booking_offers` | Up to 3 staff fare options, bank instructions, chosen index, ticket files (`ticket_path` is the first, `ticket_files` the full list) |
| `staff_tasks` | Staff Kanban tasks (`todo`, `doing`, `done`), including auto-generated tasks |
| `mail_log` | Emails sent by the site and whether they went out. Failed ones are tried again for 3 days (`site/src/lib/mail.server.ts`). Rows go after 60 days |
| `staff_messages` | Team chat, direct messages, files of any type (50 MB each), replies, reactions, pins, and WebRTC call signals. A direct message can only be read by the two people in it; messages change only through the `chat_*` functions (`site/src/lib/staff-chat.server.ts`) |
| `staff_reads` | Up to where each staff member has read each conversation (unread counts, "Seen") |
| `staff_presence` | Staff online/last-seen timestamps |
| `staff_activity` | Audit log of staff actions |

#### Seeded Data & Default Accounts

> **Warning:** these accounts exist only in the local SQLite database. Never create them (or any account with these passwords) in the cloud Supabase project, and never give one admin rights there. This repository is public, so anyone can read these passwords.

- **Packages:** 29 active packages seeded from `site/src/lib/seed-products.json` (with poster images in `site/public/posters/`).
- **Default Staff Account (`/admin/`):**
  - **Email:** `staff@tripntravel.pk`
  - **Password:** `staff12345`
- **Default Customer Account (`/account/`):**
  - **Email:** `customer@tripntravel.pk`
  - **Password:** `customer123`
  - *(You can also register new customer accounts at `/account/?register`.)*

#### Resetting the Local Database

To wipe all local data and re-seed from scratch:

```bash
cd site
rm -rf data
npm run db:init
```

#### Staff accounts

The owner opens **Staff portal > Profile > Staff accounts**, types the person's email, picks a role (Operations, Sales and so on; it decides what the person can open and change) and chooses Staff or Owner. The role is changed in the list next to the person, and **Edit** changes the name, phone and access; the email stays, because it is the sign-in. A green label means the person accepted, yellow means waiting, red means the invite ended. The site emails a link (7 days, works once) where the person chooses their own password; then they are in. Someone with a confirmed customer account gets access at once. The box can send an invite again or cancel it. The same box removes access, which counts at once. Owners can change the payment details, the business phone and staff access; nobody can change their own access. Each change is written to the staff activity log.

The first owner has to be set in the database, because the box only shows for an owner:

```bash
sqlite3 site/data/tripntravel.db "UPDATE profiles SET is_admin = 1, is_owner = 1, position = 'Owner' WHERE id = (SELECT id FROM users WHERE email = 'someone@example.com');"
```

---

### B. Cloud Supabase Setup (`NEXT_PUBLIC_APP_MODE="supabase"`)

SQL migration scripts live in `site/database/`. The full list, in the order to run them, is in `site/database/README.md`. The main early ones:

| File | Purpose |
|---|---|
| `profiles.sql` | Adds `phone` column and `update_my_profile` RPC |
| `profile-details.sql` | Adds `details` JSONB column and `update_my_profile_details` RPC |
| `staff-positions.sql` | Adds `position` column on `profiles` |
| `staff-list.sql` | Template SQL to assign staff titles and `is_admin = true` |
| `lead-fields.sql` | Adds `name`, `email`, `service` columns to `quote_requests` |
| `booking-offers.sql` | `booking_offers` table, RLS policies, `choose_option` RPC, and staff upload policy |
| `auto-tasks.sql` | Triggers creating automatic `staff_tasks` on new inquiries, bookings, and receipts |
| `spam-limit.sql` | Rate-limits `quote_requests` (3 per number / 30 total per 10 minutes) |
| `fix-delete-account.sql` | Allows authenticated users to delete own storage files and `delete_my_account` RPC |
| `email-alerts.sql` | Krosyn/Resend trigger (`notify_staff`) — replace placeholder tokens in Supabase SQL Editor only |

To grant staff access in Supabase:
1. Create the user in **Supabase Dashboard > Authentication > Users > Add user** (auto-confirm).
2. Run in **SQL Editor**:
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'THEIR EMAIL');
   ```

---

## 5. Application Routes

### Public & SEO Routes
- Phone and iPad layout rules sit at the end of `site/src/app/globals.css`: a wider shade behind the home hero text on upright iPads, the flight search on one line from 1024px wide, and trip-type tabs that do not wrap. From 1024 to 1199px four featured packages share one row, and from 700 to 1199px a package on its own fills the row with its picture beside the text. Check widths 360, 820 and 1180 after changing the header, hero or search box. The header logo is sized per screen width there too, and the menu shows words without icons from 1200 to 1440px.
- `/` — Home page (search box for flights, hotel requests and transport requests; the More menu is kept to five links, with Featured, Travel news, Travel guides and Request a refund in the footer; a cookie banner with Accept and Decline (site/src/components/CookieNotice.tsx), and any analytics or ad pixel added later must wait until tt-cookies in localStorage is accepted; the server runs in Mumbai (`site/vercel.json`) to stay next to the Supabase database, so move both together; featured packages; airline logos that drift non-stop; phones load the smaller hero picture `site/public/img/banner-wing-sm.webp`, so replace both sizes if the picture changes; to keep the PageSpeed score, leave the Urdu button font as a normal stylesheet in `site/src/app/layout.tsx`, the desktop menu on one line, and the loading screen (`.page-loading`) a full screen tall, or the page jumps while loading; FAQs; yellow doodles around "What we book" in `site/src/components/Doodles.tsx` (on both sides of the centered heading; phones show only the plane and suitcase))
- `/news/` — Travel headlines from publishers' RSS feeds (hidden from search engines; also `/api/news/`). The newest headline also shows as a small popup once a visitor scrolls down, and hides itself after 7 seconds on screen (the timer waits while the cookie banner is up, the tab is in the background or the visitor is hovering over it) (site/src/components/LatestNews.tsx)
- `/air-tickets/` — Air tickets service page
- `/umrah-packages/` — Umrah & Hajj packages, live prayer times and currency converter — includes an Umrah or Hajj section; Hajj is by request only, no prices
- `/umrah-calendar/` — Umrah group departure dates
- `/hotels/`, `/transport/`, `/insurance/` — Items staff add under Packages
- `/flights/<route>/`, `/visa-services/<country>/`, `/guides/` — Route, visa and guide pages
- `/privacy/`, `/terms/`, `/refund-policy/` — Policies
- Every page: a back-to-top button on larger screens, hidden on phones (bottom left, `site/src/components/BackToTop.tsx`) and smooth scrolling that respects the visitor's reduce-motion setting
- `/packages/<name>--<id>/` — One package page. The address is the package name plus its id (made by `packageHref()` in `site/src/lib/packages.ts`); old id-only links and links with an old name forward to the current address
- Drag a picture or file near the top or bottom edge of the window and the page scrolls (`site/src/components/DragAutoScroll.tsx`)
- Text font: League Spartan for body text and headings, the variable file from github.com/theleagueof/league-spartan in `site/src/app/fonts/` (WOFF2, licence beside it). The copies in `site/public/fonts/` are for the e-ticket and emails. `site/src/app/layout.tsx` sets its line measurements, which centre text in buttons and menus, and draws body text 12% larger (`size-adjust`). While it loads, two stand-ins at the end of `globals.css` ("TT Body Loading", "TT Head Loading") show the text at the same size so pages do not jump; measure them again if the font changes. Urdu uses Noto Nastaliq Urdu E-tickets and receipt pictures are drawn on a canvas with the same font, declared as 'TT Ticket' in globals.css (file in `site/public/fonts/`, loaded by `site/src/lib/canvas-font.ts`); emails ask for League Spartan from the site and fall back to Arial (Gmail and Outlook ignore custom fonts). Headings, prices and badges are bold (700); nothing on the site is extra bold.
- Colours: black `#12130F` and yellow `#F5D000`. Dark mode uses that one black everywhere, with thin outlines to mark boxes
- Logo (the tick and paper-plane logo): `site/public/img/logo.webp` (black letters, light header) and `logo-dark.webp` (white letters, dark header and footer), no slogan; the picture is padded so the letters sit in its exact middle (768x317), shown with letters 50px high on desktop and pulled up with a negative margin so the header stays slim; `logo-tight.webp` is the cropped version for receipts and search results, from the vector logo at 4x; the full-size 1200x380 original is `assets/bfea01a42eaa1efcc8fb933a86f69eda.png`. `logo-email.png` (emails, e-ticket) is the dark-letter logo; raise the `?v=` where they are used if you replace them
- Password boxes: the eye button shows the password until it is pressed again
- `/visa-services/` — Visa services catalog (countries with their own page are VISA_COUNTRIES in site/src/lib/destinations.ts; the "Other countries" list is COUNTRIES in site/src/app/visa-services/page.tsx; the eight in the header menu are VISA_MENU in site/src/lib/destinations.ts)
- Footer (site/src/components/SiteChrome.tsx): the text under the logo, link columns, then the newsletter and How you pay boxes (.foot-boxes: side by side from 1024px, stacked below; always dark, like the footer, in both themes), then the legal links. The site opens in light mode for everyone; the sun/moon button switches to dark and the choice is remembered in the browser (`tt-theme`). The script in layout.tsx sets it before the page paints. On phones (under 761px) the bottom bar has Call, WhatsApp and Get a quote with small icons (`BarIcon` in `Icons.tsx`, styles near `.mobile-bar` in globals.css), and a dark layer (`.hero.banner::before`) sits over the home photo so the headline stays easy to read; the photo itself is unchanged. A signed-in customer is greeted "Hi, Name" (first name) in the header; on phones it is the first row of the menu. The name is kept in the browser session (`name` in `tt-customer`, set in `site/src/lib/auth.ts`) and updated when the profile is saved.
- Newsletter box (site/src/components/NewsletterForm.tsx): title and text, the email field under it, dark to match the footer.
- Header menu links are in site/src/components/SiteChrome.tsx: MAIN_LINKS (main bar), MORE_LINKS (More and ☰ menu) and TABLET_LINKS (extra links in the second header row on iPad and tablets, 761–1199px; Insurance and Contact appear from 1024px)
- `/tours/` — Tour packages catalog, then info sections styled like the corporate page (corp-cards, corp-sectors chips, corp-mice box, corp-cta bar). The 2, 3 and 4 country lists, destination prices and tour questions are built from the open packages (fully booked ones are left out), with the texts in site/src/lib/tour-facts.ts: to add a country, add it to COUNTRIES there, and write the country in the package name or location. Destinations, ideas and winter lists are POPULAR, IDEAS and WINTER at the top of site/src/app/tours/page.tsx. Tour package pages get their trip summary, similar tours and search title (such as "3 Country Tour from Pakistan") the same way; the visa page's "How we help" cards are HELP in site/src/app/visa-services/page.tsx
- `/packages/` — All active packages with type tabs, search, sort, price / month / length filter chips, poster shown in full with hover preview (built-in and staff-uploaded pictures alike) & details modal. A package can show a price per departure city: staff fill in **Price by departure city** in the package form (saved as lines like `From Lahore: PKR 525,000`, which the poster reader also writes); a package discount lowers every city price by the same share; the city lines then show in their own list and not again under Good to know; at checkout the customer picks **Leaving from**, pays that city's price (`cityPricesNow` in site/src/lib/packages.ts; the server works out the amount itself and refuses a booking without a city), and the booking shows "Leaving from: …"; the main price must be the lowest city price (the form checks this). A package with "not per person", "for N adults", "Minimum N" or "Ask us whether" in its details can only be asked for, not bought online, and a family price is never multiplied by the travellers
- `/corporate-travel/` — Corporate & MICE travel page (benefits, how it works, sectors, proposal request)
- `/about/` — About TripnTravel
- `/contact/` — Karachi office details, hours & embedded map
- `/robots.txt` & `/sitemap.xml` — Generated via `src/app/robots.ts` and `src/app/sitemap.ts` (the sitemap gives every page a last-modified date)

### Customer Interactive Routes
- `/build-your-package/` — signed-in customers put a trip together in 6 steps (Trip, Flight, Hotel, Transport, Extras, Review) and send it as a `custom` booking for staff to price; active hotel, transport and visa packages for the destination appear as choices, and **Make receipt** lists each part on its own line
- `/book/` — 4-step flight request wizard (Trip → Flights → Travellers → Review); one way or round trip with live prices, or multi-city (up to four flights) sent to staff for a price. Live prices come from Google Flights through SerpApi (`/api/flights`, needs `SERPAPI_KEY`) with `deep_search` on, because without it Google often answers "no results" for routes that do have flights; a search takes about 5 to 15 seconds and the site waits up to 30. Each flight shows where it stops and how long the wait is (from Google's layover data; 8 hours or more is shown in red). The flight list marks Cheapest, Earliest and Best; Best leans on price (flight time counts a quarter as much, each stop is marked down a little), set in `score` in site/src/components/LiveFares.tsx. A landing time on a later day shows +1 with "next day" written out on every screen, no hover (`ArrivalTime` in the same file). In the flight list "next day" hangs under the arrival airport so both times line up; on an upright iPad the times get their own line, and on phones the three sort boxes show the price above the time. A customer can skip picking a flight with **Skip this step** (outlined while flights are listed, so Select stays the main choice; it turns into a yellow Continue once a flight is picked) and staff find the flight On phones the flight cards use the full screen width (`.fares` in `globals.css`).
- `/request/` — Package checkout (`?package=<uuid>`; asks for the departure city when the package has a price per city) or custom travel request (`?about=...&hint=...`); what is typed is kept for the browser tab
- `/track/` — Guest request status lookup by reference (`TT-XXXXXX`) + mobile number (also the Track booking tab in the home search box; both are site/src/components/TrackRequestClient.tsx). It searches both quote_requests and bookings through the Supabase function track_request
- `/account/` — Customer sign-in, registration, profile & avatar upload, booking options, bank receipt upload, e-ticket download, and account deletion (removes the account, bookings, enquiries, files, saved travellers and reviews)

### Staff Portal
How staff get in: the **Staff portal** link in the header (laptops), the menu (phones and iPads) and the footer.

Anyone can search flights and see prices on `/book/`. Booking a flight asks for sign-in at the Travellers step (BookFlightClient, mustSignIn), and the fare alert asks for sign-in too (FareAlert). Sending a request or buying a package (`/request/`) and refund requests (`/refund/`) need a signed-in customer for the whole page (site/src/components/SignInGate.tsx).

Social links in the footer (Facebook, Instagram, TikTok, YouTube, X, LinkedIn) are set in site/src/lib/site.ts.

How sign-in works (staff and customers): a customer stays signed in on that browser until they press sign out, or for 30 days without a visit (`localStorage`). A staff sign-in lasts for its tab only (`sessionStorage`): a refresh keeps it and a new tab or visit asks again, as office computers are often shared. Staff are also signed out after 30 minutes without using the portal, except during a call (`IDLE_MS` in site/src/components/portal/StaffPortal.tsx). An email confirmation link does not sign the customer in, and a password reset link only lets them choose a new password; after either, they press Sign in. See `site/src/lib/auth.ts`.

- `/admin/` — Staff dashboard with live alert badges, **Today** (counts of what is waiting), **Requests**, **Bookings** (send up to 3 fare options, payment instructions, send the airline's original ticket or our own, per-booking history), **Packages** (create/edit/hide/upload picture, full poster on hover, coupon codes, **Add packages from posters**: staff pick poster pictures, drop them in, or copy a picture (from Facebook, WhatsApp…) and press Ctrl + V while the section is open (pasting the same picture twice adds it once), Google Gemini's free tier reads them through `/api/read-poster` (staff only, needs `GEMINI_API_KEY` in `site/.env`), a package already in the list is skipped (same words in the title plus the same price or dates; the manual Add package form blocks it too, see site/src/lib/duplicate-offer.ts), and each package that looks right is saved hidden (marked source poster_reader, see site/database/product-source.sql) for staff to check and show one by one (a picture that fails to read, or is past the 10 limit, stays in the list to try again); the poster text is sent to Google, whose free tier may use it to improve its products), **Tasks** (3-column Kanban board), **Chat** (team/DM messages, file attachments, WebRTC voice/video calls), **Receipts** (walk-in sales: fill from a customer's booking, with the **Make receipt** button on each booking card, or from a package, discount, part payment, print or WhatsApp), and **Profile** (the owner can download all data as Excel)

### Local Backend API Routes (`site/src/app/api/local/`)
- `/api/health` — Yes or no for the database, uploads folder, email settings and whether the site is open (`site/src/app/api/health`)
- `site/src/proxy.ts` — Runs before every page: the "back soon" page while `maintenance.on` exists beside the database, and no local test backend in Supabase mode. Uploads pass through it too, so `proxyClientMaxBodySize` in `next.config.ts` must stay above the largest file allowed (50 MB in staff chat)
- `/api/local/auth/v1/*` — `token`, `signup`, `user`, `recover`, `logout`
- `/api/local/rest/v1/[table]` — Filtered CRUD (`GET`, `POST`, `PATCH`, `DELETE`) with role/ownership checks
- `/api/local/rest/v1/rpc/[fn]` — `track_request`, `update_my_profile`, `update_my_profile_details`, `choose_option`, `submit_receipt`, `delete_my_account`
- `/api/local/storage/v1/object/[...segments]` — Local disk upload, list, delete, public media & authenticated document downloads

---

## 6. Available Scripts (`site/package.json`)

Run inside `site/`:

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js development server (`http://localhost:3000`) |
| `npm run build` | Build production bundle (`next build`) |
| `npm run start` | Serve production build (`next start`) |
| `npm run lint` | Run ESLint (`eslint-config-next`) |
| `npm run typecheck` | Run TypeScript compiler check (`tsc --noEmit`) |
| `npm run db:init` | Initialize and seed local SQLite database (`site/data/tripntravel.db`) |
| `npm run assets` | Regenerate optimized images into `site/public/img/` and airline sprite CSS (`src/app/marquee.css`) from `../assets/`. Logo and icon files are not built here |
| `npm test` | Run `test-app.mjs` (trip validation + local DB checks; pass `TEST_BASE_URL=http://127.0.0.1:3000/api/local` to test live HTTP endpoints) |
| `npm run test:server` | Security, staff role and booking tests. Starts its own servers with empty databases. Needs `npm run build` first and a copy without `.env`. GitHub runs it on every push |
| `npm run test:roles` | What each staff role may open and change, on a running test copy (`TEST_BASE_URL` and `TEST_DB`). Never on the live site |

The staff portal is in `site/src/components/portal/`. `StaffPortal.tsx` holds the page and its tabs; the sign-in form, request card, task board, profile form, list filters (`ListTools.tsx`) and one-to-one calls (`useStaffCalls.ts`) each have their own file. The typecheck also reports unused code.

---

## 7. Workspace Skills

The **`ui-ux-pro-max`** skill (along with bundled sub-skills `banner-design`, `brand`, `design`, `design-system`, `slides`, and `ui-styling`) is installed in `.agents/skills/` for Antigravity workspace discovery. To test its CLI search locally (requires Python 3):

```bash
python3 .agents/skills/ui-ux-pro-max/scripts/search.py "travel booking" --domain style
```

## SEO

- Page titles and descriptions: PAGE_META in site/src/lib/content.ts, or the page's own buildPageMetadata call. Keep titles under about 60 characters; brandTitle() in site/src/lib/seo.ts adds "| TripnTravel" only when it fits.
- New city route page (/flights/karachi-to-…/): add an entry to FLIGHT_ROUTES in site/src/lib/destinations.ts. Set `visa` to a visa page slug to link the two.
- New visa page (/visa-services/…/): add an entry to VISA_COUNTRIES in the same file, then link it from VISA_MENU and COUNTRIES (site/src/app/visa-services/page.tsx).
- New guide (/guides/…/): add an entry to GUIDES in site/src/lib/guides.ts. When you change a guide's text, change its `updated` date too: it shows on the page and Google reads it.
- All of these appear in /sitemap.xml by themselves. Never write fares, visa fees or processing times on these pages: they change.
- The site runs on tripntravel.pk. Canonicals, sitemap and robots.txt follow SITE.url.
- Package filters (Price, Leaving in, Length) start on All and only offer choices that find something. Each count is how many a click would show, with the search and the other chosen filters applied. A choice that would show 0 is greyed out and can't be picked (unless it is already chosen). On /packages/, changing the type tab clears the filters. The price split points are priceBands() in site/src/lib/packages.ts: PKR 50,000 / 100,000 for visas, 100,000 / 300,000 for everything else. Length is not offered for visas, hotels, transport or insurance. On iPad and laptops the choices show straight away on every page, with no Filters button: one filter (visas: price) sits on the same line as search and sort, several get their own line under it on iPad, while on laptops they flow into the space after Sort (that bar then stops following the scroll). Phones keep the Filters button and an open panel. Lists of more than 15 show the first 12 with a "Show more" button; the rest stay in the page for Google.
- Share picture (WhatsApp, Facebook, X previews): site/public/img/og-image.jpg, 1200x1200, the tick and plane in black on yellow; square so WhatsApp never crops the sides. Its link in site/src/lib/seo.ts ends in ?v=10: raise the number whenever you replace the picture, or apps keep showing their saved copy. WhatsApp saves previews: after changing the picture, scrape the address again at developers.facebook.com/tools/debug, or share it with a new ?v= on the end.
- Site icon (browser tab, Google results, iPhone home screen, installed app): the yellow circle with the tick and plane, files `site/public/favicon.ico` and `site/public/img/tt-icon-*.png`; the links in `site/src/app/layout.tsx` and `manifest.ts` end in `?v=7`: raise it when you replace the icons.
- Sitemap: `https://tripntravel.pk/sitemap.xml`, built by `site/src/app/sitemap.ts`. It lists the main pages, flight routes, visa countries, guides and every package that is showing and not past its dates, so new packages appear on their own within a minute. `/build-your-package/` is left out because it needs sign-in; `/book/` is in, as the flight search is open to everyone. After a big change, resubmit it in Google Search Console > Sitemaps.
- Keep the home description (PAGE_META.home) under about 110 characters: WhatsApp cuts longer ones off.
- Google Search Console: tripntravel.pk is verified under the agency Gmail with a DNS record (do not delete it, see HOSTING-CHECKLIST.md) and /sitemap.xml is submitted. For a new page, paste its address in the box at the top and press Request indexing; once is enough.
- Search Console Shopping reports (Product snippets, Merchant listings) show warnings only, no errors. Package pages send a Product with a price and the brand as TripnTravel.pk. Reviews, ratings, shipping and return policy are left out on purpose: they do not suit tours, and fake reviews can get the site penalised.
- Trust strip under the home banner: FACTS in site/src/components/TrustStrip.tsx (office, how you pay, tracking, email updates).
- Off-site: Google Business Profile for the PECHS office, and the website link in the Facebook and Instagram bios.
