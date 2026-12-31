# TripnTravel: how to put the site online

**The site is live at https://tripntravel.pk.** Staff portal: https://tripntravel.pk/admin/. Every push to `main` on GitHub updates it.

Tick each box as you finish it. Do the sections in order.

## Where the site runs now (since 17 December 2026)

The live site is **https://tripntravel.pk** on TheBeeHost (cPanel).

**To publish a change:** commit it and push to `main`. That's all.

1. GitHub first runs the typecheck, lint and tests. If one fails, nothing is published. Then it builds the site (repo > Actions > "Deploy to tripntravel.pk") and puts the build in the `beehost-live` release.
2. A cron job on the server runs `/home/tripntra/beehost-update.sh` every 5 minutes. When there is a new build it installs it and restarts the site, then visits every page in the sitemap, because GitHub builds the pages without your database.
3. If the site does not answer afterwards, the script puts the previous version back by itself.

So a change is live about 5 to 15 minutes after the push.

**If a change doesn't appear:** look at repo > Actions for a red run, then at `/home/tripntra/tnt-deploy/deploy.log` in cPanel File Manager. A build that was rolled back is not tried again; push a new commit after fixing it.

**Where things are**

- App folder: `/home/tripntra/tripntravel-app` (cPanel > Setup Node.js App, Node 24, startup file `app.cjs`)
- Poster reader key: `GEMINI_API_KEY` goes in Setup Node.js App > Environment variables (or the `.env` in that folder). Press Restart afterwards.
- Keys: `.env` in that folder. They are not in GitHub. The database and email settings are under Environment variables in Setup Node.js App. After changing either, press Restart there.
- Data: `/home/tripntra/tnt-data` (database and uploaded pictures). Backups: `/home/tripntra/tnt-backups`.
- The update script is kept in the repo at `site/deploy/beehost-update.sh`. The server runs its own copy, so after editing it, upload it to `/home/tripntra` again.
- Old WordPress: files are still in `public_html`, switched off by the `TNT` rules in `public_html/.htaccess`.
- DNS (including the three Resend records for email): cPanel > Zone Editor.

**Set up in cPanel**

- Cron Jobs also runs `beehost-jobs.sh` four times (see section 9). Besides those, it has two jobs: the update script every 5 minutes, and a `curl` of `/packages/` every 10 minutes, which keeps the site from going to sleep and, if the site fails twice a minute apart, emails info@tripntravel.pk (the Cron Email address on that page). Don't delete any of them. The old WordPress `wp-cron.php` jobs were removed.
- `info@tripntravel.pk` is a mailbox (read and reply at https://tripntravel.pk/webmail) and also forwards a copy to the agency's Gmail (cPanel > Forwarders). The password is reset in cPanel > Email Accounts.
- The site's emails are sent from the `info@tripntravel.pk` mailbox: `SMTP_PASS` and `MAIL_FROM` in cPanel > Setup Node.js App. If the mailbox password changes, change `SMTP_PASS` too.
- Google Search Console: tripntravel.pk is verified under the agency Gmail (17 December 2026) and `https://tripntravel.pk/sitemap.xml` is submitted. Do not delete the `google-site-verification` TXT record in Zone Editor, or Google unverifies the site.
- Already on and needing nothing: AutoSSL, SPF/DKIM/DMARC, JetBackup daily and weekly backups, the Imunify360 malware scanner.
- `stepforward.pk` shares this cPanel account (folder `public_html/stepforward.pk`). It is a separate site: leave it alone.

## 1. What you need

- [x] A host that runs **Node.js 24 or newer** (a Next.js site). Plain file hosting (basic cPanel) will **not** work.
  - We use **TheBeeHost** (cPanel with Setup Node.js App).
- [x] A domain name: `tripntravel.pk`.
- [x] The Supabase project (already set up).

## 2. Put it online

Done: see "Where the site runs now" at the top. On another host, run these inside `site/`: `npm ci`, `npm run build`, `npm run start`.

## 3. Environment variables

Copy the values from `site/.env` on your computer. Type them into the host's settings. Never put them in GitHub.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_APP_MODE` | `supabase` (a live site without it also uses the real database, and the local test routes answer "Not found") |
| `NEXT_PUBLIC_SUPABASE_URL` | from `site/.env` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from `site/.env` |
| `NEXT_PUBLIC_SITE_URL` | your real address, e.g. `https://tripntravel.pk` |
| `SITE_URL` | the same address |
| `SUPABASE_SERVICE_ROLE_KEY` | secret, from `site/.env` |
| `SERPAPI_KEY` | secret, from `site/.env` (live flight prices, at most 25 searches a day, every one counted; the free SerpApi plan gives 250 a month, check what is left at serpapi.com) |
| `GEMINI_API_KEY` | secret, from `site/.env` (poster reader in the staff portal) |

The site takes no card payments. Customers pay by bank transfer, Raast, JazzCash or Easypaisa, upload the receipt, and staff check it.

Without a domain yet, use the address the host gives you for both site address settings. Redeploy after changing any `NEXT_PUBLIC_` value.

## 4. After it is online

- [x] Supabase > Authentication > URL Configuration: set **Site URL** to your address and add `https://YOUR-ADDRESS/**` to Redirect URLs.
- [x] Resend: tripntravel.pk is verified (17 December 2026) and the 3 DNS records are in cPanel > Zone Editor. Emails send from info@tripntravel.pk.
- [ ] Supabase > Integrations > Cron: the job `review-after-trip` is on. It asks customers for a review two days after their trip.
- [ ] The logo in all emails loads from GitHub, so keep the repository public or update the email templates.

## 5. Check the business details

- [ ] Phone, WhatsApp, office address and hours are correct.
- [ ] `info@tripntravel.pk` forwards to the agency Gmail (set up 17 December 2026). Send it one email from another address to confirm someone receives it.
- [ ] Google Business Profile: the office is already on Google Maps as "Tripntravel.pk", managed by someone else's Gmail (checked 31 December 2026). Get owner access for the agency Gmail: the current manager adds it under People and access, or approves the request from Google. Then correct the phone number, and make the address and map pin match the website. Not approved yet on 1 January 2027. Do not create a second profile.
- [ ] Phone number: the client's numbers are 0325 9900339 (WhatsApp, changed in the Staff portal) and 0325 9900559 (calls, `callPhone` in `site/src/lib/site.ts`). Google Maps still shows 0336 0088811; change it there once we have access to the profile.
- [x] The bank account is saved (Staff portal > Bookings > Payment details, 1 January 2027). JazzCash, Easypaisa and Raast are empty, so the site offers bank transfer only; their names and logos appear by themselves once a number is saved.
- [ ] Send a small test payment to the saved account and check that the right name comes up and the money arrives.
- [ ] Package prices and dates are current.
- [ ] Delete leftover test requests and accounts.

## 6. Test on the live site

- [ ] Pages open on a phone and a computer.
- [ ] Register a customer: the email arrives and its link opens your site.
- [ ] "Forgot password" works.
- [ ] Make a booking, upload a payment receipt in My account, and confirm it in the staff portal (`/admin/`).
- [ ] Send a package from `/build-your-package/`: it appears in **Bookings**, and **Make receipt** lists each part on its own line.
- [ ] On a paid booking send the airline's original ticket, or create ours: the customer gets an email with the ticket attached.
- [ ] Staff receive the email alert.

## 7. Google (free)

- [x] Google Search Console: the domain is verified and `/sitemap.xml` is submitted. On 28 December 2026 Google had 75 pages indexed. The others were kept out on purpose (`/request/` and `/account/` pages), redirects or old hosting addresses. The 4 guides added on 1 January 2027 were sent for indexing the same day.
- [ ] Google Business Profile: see section 5.
- [ ] Put the website link on Facebook and Instagram.
- [ ] Supabase dashboard, Authentication, Passwords: turn on "Leaked password protection".

## 8. If you hand it over to a client

- [ ] Domain, hosting, Supabase, Resend and the code should be in the client's name.
- [ ] Replace all secret keys and passwords after the transfer, and remove your own access.
- [ ] Free Supabase projects can pause when unused; consider the paid plan.

## 9. Own-server database (live since 20 December 2026)

The live site runs this way now: sections above that mention Supabase settings, Resend or Supabase Cron describe the old setup, kept as a fallback until about 19 January 2027. Supabase's three scheduled jobs were turned off on 20 December 2026; turn them on again only if you switch back. Anyone whose password was not copied uses **Forgot password** once. The steps below are a record of the switch-over.

**Before the evening**
- In cPanel make a folder outside the site, e.g. `/home/tripntra/tnt-data` (the update script only replaces `.next` and `public`, so data there is safe).
- Make sure the mailbox `info@tripntravel.pk` exists. You type its password into the Node.js App settings yourself.
- In the Node.js App settings add: `NEXT_PUBLIC_APP_MODE=local`, `DATABASE_URL=file:/home/tripntra/tnt-data/tripntravel.db`, `UPLOAD_DIR=/home/tripntra/tnt-data/uploads`, `AUTH_SECRET` and `CRON_SECRET` (long random text), `REQUIRE_EMAIL_CONFIRM=1`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `STAFF_ALERT_TO`, `SITE_URL`. The site refuses to start without a real `AUTH_SECRET`. No demo accounts or sample packages are created on a live server.
- On your PC: in Supabase SQL editor run `select id, email, encrypted_password, raw_user_meta_data, created_at, email_confirmed_at from auth.users;`, export as JSON to `site/backups/auth-users.json` (keeps every password working; it is git-ignored, never commit it).

**On the evening**
1. Put the Staff portal into its "updating" notice so no new bookings land in Supabase.
2. In `site/`: `node scripts/import-from-supabase.mjs` (needs `SUPABASE_SERVICE_ROLE_KEY` in `site/.env`). It prints rows per table and files copied; compare with the live site (2 accounts, 51 packages, 4 media files at the last check).
3. Upload the resulting `tripntravel.db` and `uploads/` folder into `tnt-data` with cPanel File Manager.
4. In `.github/workflows/deploy.yml` change `NEXT_PUBLIC_APP_MODE` to `local`, push, wait for the update script.
5. Sign in as staff, check Packages, Bookings, a customer account and a ticket link by hand. Do not make test bookings.

**Cron jobs (cPanel > Cron Jobs)** run `/home/tripntra/beehost-jobs.sh` (kept in the repo as `site/deploy/beehost-jobs.sh`; upload it again after editing):
- `5 0 * * *` `hide-expired-packages`
- `0 6 * * *` `review-after-trip`
- `0 6 * * 1` `weekly-newsletter`
- `30 2 * * *` `backup` (keeps 14 days in `/home/tripntra/tnt-backups`). No downloads needed: BeeHost JetBackup also keeps daily and weekly copies of the whole account, including `tnt-data`. Check once in cPanel > JetBackup that recent dates are listed.

Results are logged in `/home/tripntra/tnt-backups/jobs.log`.

**Health check:** `https://tripntravel.pk/api/health/` answers `"ok":true` when the database and the uploads folder work. `email` says whether the email settings are filled in (it does not send one), `open` is false while the "back soon" page is on.

**"Back soon" page:** make an empty file named `maintenance.on` in `/home/tripntra/tnt-data` (cPanel > File Manager). Every page then shows a short notice with WhatsApp and call buttons, nothing new can be saved, and the automatic jobs and emails wait. Delete the file to open the site again. No restart is needed. Pause the site update cron job first: it would take the notice for a broken site and put the previous version back.

**Emails that fail** are kept in the `mail_log` table and tried again for 3 days, by a timer and by the two daily jobs. Staff see "Email not sent" with a **Send again** button on the booking or request. The text is deleted once it is sent. Password and sign-up links are never kept.

**Newsletter limit:** `NEWSLETTER_DAILY_LIMIT` (optional) is the most newsletters sent in one day. The rest go out on the following days. Leave it empty on BeeHost for no limit.

**Risks to know:** the site, its data and its backups are all with one host, and no copy is kept elsewhere yet, so choose a private place for one (never GitHub, the repo is public); keeping the server and `AUTH_SECRET` private is now our job.

**Going back:** set `NEXT_PUBLIC_APP_MODE` back to `supabase` in `deploy.yml` and push.
