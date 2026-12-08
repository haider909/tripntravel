# TripnTravel: hosting and handover checklist

Tick each box as you finish it. Do the sections in order.

## 1. Before buying hosting

- [ ] Agree who owns what: domain, hosting, Supabase and the code should be in the client's name.
- [ ] Confirm who holds `tripntravel.pk`, and whether a site or email already runs on it. Do not change DNS until you know where the email is.
- [ ] Choose hosting. The site is plain files, so any host works. No server program or database is needed on the host.
- [ ] Check the host gives free HTTPS (SSL).

## 2. Confirm the business details

- [ ] One correct phone and WhatsApp number (site shows +92 333 2990779; some posters show others).
- [ ] One correct office address (site shows Kashmir Road, PECHS; some posters mention Centrum Mall).
- [ ] The email `info@tripntravel.pk` exists and someone reads it.
- [ ] Office hours are right (Monday to Saturday, 10am to 9pm).
- [ ] Bank account details staff will send to customers.
- [ ] Package prices and dates are still correct. Hide anything sold out in the staff portal.

## 3. Upload the site

- [ ] In the `site` folder run: `npm run build`
- [ ] Upload everything **inside** `site/dist` to the web root (often `public_html`). Upload the contents, not the `dist` folder itself.
- [ ] The upload zip on the Desktop (`tripntravel-upload.zip`) holds the same files.
- [ ] Turn on HTTPS and send `http://` visitors to `https://`. On cPanel, remove the `#` from the last three lines of `.htaccess` once the certificate works.
- [ ] "Page not found": `.htaccess` handles it on cPanel (turn on "show hidden files" to see it). Netlify and Cloudflare Pages use `404.html` by themselves.
- [ ] Decide between `tripntravel.pk` and `www.tripntravel.pk`; redirect the other. The site is built for `https://tripntravel.pk`.
- [ ] If you use a different address, change `url` in `site/src/content.mjs` and build again.

## 4. Supabase settings (needed for sign-up and password reset)

- [ ] Authentication > URL Configuration > Site URL: `https://tripntravel.pk`
- [ ] Add to Redirect URLs: `https://tripntravel.pk/account/`
- [ ] Authentication > Emails: set up your own email sending (SMTP). The built-in sender is limited and not meant for real customers.
- [ ] Never put the secret or `service_role` key in the website files.

## 5. Test on the live site

Use a test email and phone number.

- [ ] Home, All packages, Tours, Umrah, Visas and Contact open, on a phone and a computer.
- [ ] A made-up address shows the "Page not found" page.
- [ ] Send a request as a guest; check it under Track request and in the staff portal.
- [ ] Register a customer; the confirmation email arrives and its link opens the site.
- [ ] "Forgot password" works for a customer and a staff member.
- [ ] Full booking: customer books > staff send price and bank details > customer accepts and uploads a receipt > staff confirm and upload documents > customer downloads them. The database rules for this passed a test on 8 Dec 2026; the screens still need clicking through.
- [ ] Staff receive the email alert for a new request, booking and receipt.
- [ ] Staff can add, edit, hide and show a package with a picture.
- [ ] Urdu button, dark mode and WhatsApp button work.

## 6. Keeping it up to date

- [ ] After changing packages, build and upload again. The package lists are made at build time.
- [ ] Delete test bookings, requests and accounts before announcing the site.

## 7. Google (free)

- [ ] Google Search Console: add the domain and submit `https://tripntravel.pk/sitemap.xml`
- [ ] Google Business Profile: claim the office with the same name, address and phone as the site.
- [ ] Put the website link on Facebook and Instagram.
- [ ] Ask happy customers for Google reviews.

## 8. Handover to the client

Do this after payment is agreed.

- [ ] Client creates a Supabase account and organisation, then invites you as **Developer**.
- [ ] Transfer: Project Settings > General > Transfer project. There is no undo button.
- [ ] Client resets the database password and replaces the secret keys.
- [ ] Replace the Krosyn email-alert connector and token with the client's own (see `site/database/email-alerts.sql`; keep real values out of that file).
- [ ] Transfer the GitHub repository or give the client a copy.
- [ ] Create real staff logins with new passwords; remove placeholder and test accounts.
- [ ] Remove your own access, unless you are providing support.
- [ ] Agree in writing: who updates packages, who pays hosting and domain renewals, and what support you give.
- [ ] Consider Supabase's paid plan: free projects can be paused after a period without activity.

## Still open

- Card payments need a payment company (for example Safepay or PayFast). The site takes bank transfer only.
- Check the licence before adding the Jameel Noori Urdu font to the site. Visitors without it see Noto Nastaliq.
- The Urdu text is machine translation; have someone read through it.
- Live airline flight lists would need a flight-data service.
