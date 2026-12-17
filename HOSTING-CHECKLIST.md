# TripnTravel: how to put the site online

**The site is live at https://tripntravel.vercel.app** (since 16 December 2026). Staff portal: https://tripntravel.vercel.app/admin/. Every push to `main` on GitHub updates it.

Tick each box as you finish it. Do the sections in order.

## Where the site runs now (since 17 December 2026)

The live site is **https://tripntravel.pk** on TheBeeHost (cPanel). The Vercel instructions further down are the old setup.

**To publish a change:** commit it and push to `main`. That's all.

1. GitHub builds the site (repo > Actions > "Deploy to tripntravel.pk", about 3 minutes) and puts the build in the `beehost-live` release.
2. A cron job on the server runs `/home/tripntra/beehost-update.sh` every 5 minutes. When there is a new build it installs it and restarts the site.
3. If the site does not answer afterwards, the script puts the previous version back by itself.

So a change is live about 5 to 10 minutes after the push.

**If a change doesn't appear:** look at repo > Actions for a red run, then at `/home/tripntra/tnt-deploy/deploy.log` in cPanel File Manager. A build that was rolled back is not tried again; push a new commit after fixing it.

**Where things are**

- App folder: `/home/tripntra/tripntravel-app` (cPanel > Setup Node.js App, Node 24, startup file `app.cjs`)
- Keys: `.env` in that folder. They are not in GitHub. After changing one, press Restart in Setup Node.js App.
- The update script is kept in the repo at `site/deploy/beehost-update.sh`. The server runs its own copy, so after editing it, upload it to `/home/tripntra` again.
- Old WordPress: files are still in `public_html`, switched off by the `TNT` rules in `public_html/.htaccess`.
- DNS (including the three Resend records for email): cPanel > Zone Editor.

**Set up in cPanel**

- Cron Jobs has two jobs: the update script every 5 minutes, and `curl -s -o /dev/null --max-time 30 https://tripntravel.pk/packages/` every 10 minutes, which keeps the site from going to sleep. Don't delete either. The old WordPress `wp-cron.php` jobs were removed.
- `info@tripntravel.pk` is a mailbox (read and reply at https://tripntravel.pk/webmail) and also forwards a copy to the agency's Gmail (cPanel > Forwarders). The password is reset in cPanel > Email Accounts.
- The sender of the site's emails is `mail_from` in the Supabase `mail_settings` table (`TripnTravel <info@tripntravel.pk>`). Without it, emails don't reach customers.
- Google Search Console: tripntravel.pk is verified under the agency Gmail (17 December 2026) and `https://tripntravel.pk/sitemap.xml` is submitted. Do not delete the `google-site-verification` TXT record in Zone Editor, or Google unverifies the site.
- Already on and needing nothing: AutoSSL, SPF/DKIM/DMARC, JetBackup daily and weekly backups, the Imunify360 malware scanner.
- `stepforward.pk` shares this cPanel account (folder `public_html/stepforward.pk`). It is a separate site: leave it alone.

## 1. What you need

- [x] A host that runs **Node.js 24 or newer** (a Next.js site). Plain file hosting (basic cPanel) will **not** work.
  - Easiest: **Vercel**. Its free plan is for non-commercial use, so a business needs the paid plan.
  - Other choices: Railway, Render, or your own VPS.
- [ ] A domain name. Check who holds `tripntravel.pk` and whether email already runs on it before changing DNS.
- [x] The Supabase project (already set up).

## 2. Put it online (Vercel)

- [x] Sign in to vercel.com with GitHub and import `haider909/tripntravel`.
- [x] Set **Root Directory** to `site`.
- [x] Add the environment variables below, then press Deploy. You get a free `https://` address.

On other hosts, run these inside `site/`: `npm ci`, `npm run build`, `npm run start`.

### Using tripntravel.pk

Do this only when the client has said yes. It replaces their current website.

- [ ] Take a backup of the current website in cPanel.
- [ ] **Protect their email first.** Their MX points to `tripntravel.pk` itself, so moving the domain would stop their mail. In cPanel > Zone Editor, add an A record `mail` for their current server, change the MX to `mail.tripntravel.pk`, and check that an email to them still arrives.
- [ ] Vercel > Settings > **Domains**: add `tripntravel.pk` and add the DNS records it shows. HTTPS turns on by itself.
- [ ] Set `NEXT_PUBLIC_SITE_URL` and `SITE_URL` to `https://tripntravel.pk` and redeploy.
- [ ] Change the Supabase **Site URL** (section 4) to `https://tripntravel.pk`.
- [ ] Point the email links back: swap the two addresses at the top of `site/database/email-links-vercel.sql` and run it.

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
| `SERPAPI_KEY` | secret, from `site/.env` (live flight prices, at most 25 new searches a day; the free SerpApi plan gives 250 a month, check what is left at serpapi.com) |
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
- [ ] Google Business Profile: the office is already on Google Maps as "Tripntravel.pk", but not under the agency Gmail. Ask the client who has the login and have them add the agency Gmail as a manager. Do not create a second profile.
- [ ] Phone number: the client's numbers are 0325 9900339 (WhatsApp, changed in the Staff portal) and 0325 9900559 (calls, `callPhone` in `site/src/lib/site.ts`). Google Maps still shows 0336 0088811; change it there once we have access to the profile.
- [ ] Bank, JazzCash, Easypaisa and Raast details are correct. Remove the Raast logo if you do not accept Raast.
- [ ] Package prices and dates are current.
- [ ] Delete leftover test requests and accounts.

## 6. Test on the live site

- [ ] Pages open on a phone and a computer.
- [ ] Register a customer: the email arrives and its link opens your site.
- [ ] "Forgot password" works.
- [ ] Make a booking, upload a payment receipt in My account, and confirm it in the staff portal (`/admin/`).
- [ ] Send a package from `/build-your-package/`: it appears in **Bookings**, and **Make receipt** lists each part on its own line.
- [ ] Upload or create an e-ticket on a paid booking: the customer gets an email with the ticket attached.
- [ ] Staff receive the email alert.

## 7. Google (free)

- [ ] Google Search Console: add the domain and submit `/sitemap.xml`.
- [ ] Google Business Profile: claim the office with the same name, address and phone.
- [ ] Put the website link on Facebook and Instagram.
- [ ] Supabase dashboard, Authentication, Passwords: turn on "Leaked password protection".

## 8. If you hand it over to a client

- [ ] Domain, hosting, Supabase, Resend and the code should be in the client's name.
- [ ] Replace all secret keys and passwords after the transfer, and remove your own access.
- [ ] Free Supabase projects can pause when unused; consider the paid plan.
