# Moving tripntravel.pk from BeeHost to Hostinger (on hold: no date, the site stays on BeeHost for now)

Written for the site owner. Do the steps in order. Nothing here touches `stepforward.pk`: it shares the BeeHost account, so it needs its own plan, and BeeHost must stay until it has moved or been closed on purpose.

## What has to move

- [ ] **The database**, one file: accounts, bookings, requests, packages, coupons, reviews, tasks, staff chat, payment details, newsletter list.
- [ ] **The `uploads` folder**: receipts, e-tickets, package pictures, review photos, staff chat files.
- [ ] **The app settings** (environment variables), typed in again by you.
- [ ] **The mailbox** `info@tripntravel.pk`: its old emails, and its forward to the agency Gmail.
- [ ] **The DNS records**, all of them.
- [ ] **The cron jobs**: site updates, keep-awake, three automatic jobs, nightly backup.
- [ ] **The domain itself**: find out where `tripntravel.pk` is registered and who can sign in there. Its nameservers today are BeeHost's (`cp1` to `cp4.therightservers.com`). If they still point there when BeeHost is cancelled, the site and email stop.

The code, logo and page pictures are on GitHub and come with the build.

## 0. The plan to buy: Hostinger "Unlimited" web hosting

Chosen on 23 December 2026. A VPS is not needed: it costs more and you would have to look after the server yourself. Prices change, so check them again before paying (seen that day: Rs. 38,352 for 48 months, renews at Rs. 2,299 a month).

| The site needs | Unlimited plan | Where this comes from |
|---|---|---|
| Node.js 24 | Yes (18, 20, 22 and 24) | Hostinger help pages |
| A data folder outside the website folders | Yes, in the home directory | Hostinger support chat |
| SSH, SFTP and rsync | Yes (Premium and up) | Hostinger support chat |
| Daily backups that include that data folder | Yes, 7 days kept | Hostinger support chat |
| Cron jobs | Yes, in **UTC**, each run up to 30 minutes | Hostinger help pages |
| Mailbox with SMTP | Yes, free for the first year | Plan page |
| 30-day money back | Yes, on new purchases | Hostinger support chat |

Limits to know about:

- **Email:** about 10 a minute and 100 a day from one mailbox. Fine for booking emails, but the weekly newsletter shares it. Set `NEWSLETTER_DAILY_LIMIT=60`: the site then sends at most 60 newsletters a day and the rest on the following days, so booking emails always have room. A list of more than about 300 people needs a bigger email plan or a separate sending service.
- **Slow requests** are stopped after 120 seconds.
- **Hostinger's own deploy overwrites `hbuilds/` and `public_html`.** Never keep the database or uploads there.

Buying:

- [ ] Agree the move date first, then buy about two weeks before it: the 30 days start when you pay. Avoid the busy Umrah weeks around Ramadan (expected to start about 8 February 2027).
- [ ] If the client will own the site, use the client's own email and card.
- [ ] Skip the extras at checkout. Do not move the domain or cancel BeeHost yet.
- [ ] Save a screenshot of the support chat with the answers above.
- [ ] Find out the mailbox price after the first year.

Still to check in the first days, while money back is possible:

- [ ] The site starts on Node 24 with its database in the data folder, and the data is still there after a restart and an update.
- [ ] A 50 MB file uploads in staff chat **and downloads again at the same size**.
- [ ] The server passes on the visitor's address (`X-Forwarded-For`). The limits on sign-in and booking tracking count per visitor.
- [ ] Free SSL is on for the domain and `www` (after the DNS switch).

## 1. Two weeks before

- [ ] Buy the plan (step 0). Do not point the domain yet.
- [ ] Lower the DNS "TTL" of the domain's records to 300 seconds, so the switch takes minutes, not hours (cPanel > Zone Editor on BeeHost).
- [ ] Set up the Node.js app on Hostinger with the same settings as BeeHost: copy every name in cPanel > Setup Node.js App > Environment variables. The list is in HOSTING-CHECKLIST.md section 9 (`NEXT_PUBLIC_APP_MODE=local`, `DATABASE_URL`, `UPLOAD_DIR`, `AUTH_SECRET`, `CRON_SECRET`, `REQUIRE_EMAIL_CONFIRM=1`, `SMTP_*`, `MAIL_FROM`, `STAFF_ALERT_TO`, `SITE_URL`), plus `GEMINI_API_KEY` (poster reader), `SERPAPI_KEY` (live flight prices) and, new for Hostinger, `NEWSLETTER_DAILY_LIMIT=60`. `SMTP_HOST`, `SMTP_PORT` and `SMTP_PASS` change to the new mailbox; `DATABASE_URL` and `UPLOAD_DIR` change to the new folder. **Use the same `AUTH_SECRET` as today**, or every signed-in customer is signed out and password links stop working. You type the secrets yourself; they are never put in GitHub.
- [ ] Create the mailbox `info@tripntravel.pk` on Hostinger. Do not send from it until the switch day. Set its forward to the agency Gmail again.
- [ ] In cPanel > Zone Editor, write down or export **every** DNS record of `tripntravel.pk`, and add the same ones on Hostinger if its nameservers will be used.
- [ ] Make a data folder outside the site, e.g. `/home/<user>/tnt-data`, and a `tnt-backups` folder next to it.

## 2. Adapt the scripts (I do this part; it needs your server details)

The two server scripts in `site/deploy/` are written for BeeHost and cPanel:

- `beehost-update.sh`: paths `/home/tripntra/...`, the Node folder `nodevenv/tripntravel-app/24`, and the restart trick (`tmp/restart.txt`). Most of these can be overridden with the `TNT_*` settings at the top; the restart line must change to Hostinger's way (to be found out over SSH once the plan is bought).
- `beehost-jobs.sh`: reads the cron secret from a cPanel file (`.cl.selector/node-selector.json`) that does not exist on Hostinger. Hostinger's cron jobs do not get the app's settings either, so it must read `CRON_SECRET` from a private file in the data folder that you fill in yourself.

Give me the Linux username and the app folder (never the password), and I will make `hostinger-update.sh` and `hostinger-jobs.sh` and test them against the checklist, then you upload them.

The deploy workflow (`.github/workflows/deploy.yml`) can stay as it is: the server downloads the build from the GitHub release, GitHub never logs in to it. Hostinger can also deploy straight from GitHub, but that skips the checks our workflow runs first, so the download way is preferred. If GitHub is connected anyway, give it access to the `tripntravel` repository only.

## 3. Switch day (pick a quiet day, not in peak Umrah season)

1. [ ] Tell the staff. Pause **all** BeeHost cron jobs for tripntravel.pk first: after the switch they would call the new site and could send customer emails twice, and the update job would take the notice below for a broken site. Then make an empty file `maintenance.on` in `/home/tripntra/tnt-data` (File Manager). Visitors now see "We will be back soon" with WhatsApp and call buttons, nothing new is saved, and no emails go out. **Leave it there for good**: visitors whose internet provider still sends them to BeeHost keep seeing the notice instead of an old copy of the site.
2. [ ] On BeeHost, run the backup once (`beehost-jobs.sh backup`) and download `tripntravel.db` and `uploads.tar.gz` from `tnt-backups/<today>/` to your PC. This is your safety copy; keep it until the move is finished.
3. [ ] Upload both into `tnt-data` on Hostinger (File Manager, SFTP or `scp`) and unpack `uploads.tar.gz` there, so the folder is `tnt-data/uploads`. Compare the number of files and the database size with BeeHost. Do not copy `maintenance.on`.
4. [ ] Install the app: download the latest `site.tar.gz` from the `beehost-live` release (or run the new update script once) and start the app.
5. [ ] Check it on Hostinger's temporary address (or with a hosts-file entry on your PC) **before** changing DNS: `/api/health/` must say `ok`, `database`, `uploads`, `email` and `open` are all true. Then the home page, Packages, sign in as staff, a customer account, a ticket link, an old receipt, coupons, payment details, and the staff chat with one of its files. Do not make test bookings.
6. [ ] Change DNS (the records, or the nameservers where the domain is registered): point `tripntravel.pk` and `www` to Hostinger. Leave the Google `google-site-verification` TXT record alone.
7. [ ] Email records: add Hostinger's **MX, SPF and DKIM** records, remove BeeHost's, and check that the DMARC record is still there. Without these, emails go to spam.
8. [ ] Once DNS has switched (usually within minutes with a 300 TTL), check SSL works on both `tripntravel.pk` and `www`.
9. [ ] Add the cron jobs on Hostinger: the update script every 5 minutes, the keep-awake call to `/packages/`, and `hide-expired-packages`, `review-after-trip`, `weekly-newsletter` and the nightly `backup` (times in HOSTING-CHECKLIST.md section 9). Hostinger's times are in UTC and BeeHost's clock is 5 hours behind UTC in winter, so add 5 hours to keep the same moments: `5 5 * * *`, `0 11 * * *`, `0 11 * * 1` and `30 7 * * *`. A cron command can be at most 255 characters and cannot contain `%`.
10. [ ] Copy the old emails from the BeeHost mailbox to the new one (Hostinger's email import, or a mail program with both mailboxes open). Use BeeHost's server name, not `tripntravel.pk`, which now points to Hostinger.

## 4. Check after the switch

- [ ] Every page in the sitemap returns 200 (the old checklist: `curl` each `<loc>`).
- [ ] The next real booking or quote request sends its "New booking" alert to the staff address and the customer's confirmation email (nobody should send a test).
- [ ] `https://tripntravel.pk/api/health/` says everything is true (a free uptime service can watch this address and email you when it is not).
- [ ] No booking or request in the Staff portal shows "Email not sent". If one does, fix the mailbox settings, then press **Send again**.
- [ ] The nightly backup appears in `tnt-backups` the next morning, and Hostinger's own backup lists recent dates.
- [ ] Search Console still shows the site verified; submit the sitemap again.
- [ ] Share the link with a `?v=` on the end in WhatsApp to see that the preview still shows.

## 5. Afterwards

- [ ] Keep BeeHost running for about a week as a fallback. To go back: point DNS at BeeHost again, delete `maintenance.on` there and switch its cron jobs back on (the database there is only a week old, so copy any new bookings back first).
- [ ] Check that the nameservers no longer end in `therightservers.com`, and that the domain's registration does not end with the BeeHost plan.
- [ ] After a week with no problems, cancel the BeeHost plan for tripntravel.pk, but **only after** `stepforward.pk` has been moved or you have decided to close it.
- [ ] Update SETUP.md and HOSTING-CHECKLIST.md ("Where the site runs now") with the new paths and say so here.
- [ ] Raise the DNS TTL back to its normal value.

## Risks, in order

1. **Email going to spam** after the DNS change (fix: SPF/DKIM/DMARC as in step 7).
2. **Different `AUTH_SECRET`**: everyone is signed out and old links break.
3. **Bookings made during the copy** are lost if the BeeHost site is not stopped first.
4. **Node too old**: the site will not start. Choose Node 24 when the app is set up.
5. **Cancelling BeeHost while the domain still uses its nameservers**: the site and email both stop.
6. **Data saved in the wrong folder**: a deploy on Hostinger would wipe it. Keep `DATABASE_URL` and `UPLOAD_DIR` in `tnt-data`, outside `hbuilds/` and `public_html`.
