# Moving tripntravel.pk from BeeHost to Hostinger (planned for July 2027)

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

## 0. Choose the plan (do this first, about two weeks before)

The site needs all of these. Ask Hostinger support (or read the plan page) and write the answers down before paying:

- [ ] Runs a Node.js app (not only PHP). A Hostinger VPS is the safest; a Node.js web hosting plan also works if it passes the rest of this list.
- [ ] Node **24** (or at least 22.5), because the site uses the built-in SQLite (`node:sqlite`).
- [ ] Cron jobs, with shell access (SSH) to run the update and backup scripts.
- [ ] A mailbox on `tripntravel.pk` with SMTP sending allowed (the site sends all its emails this way).
- [ ] Free SSL for the domain.
- [ ] Uploads of at least 50 MB per file (staff chat files). On a VPS with nginx this is `client_max_body_size 55m`.
- [ ] The server passes on the visitor's address (`X-Forwarded-For`). The limits on sign-in and booking tracking count per visitor.
- [ ] Daily backups of the whole account (like BeeHost's JetBackup), or a plan to make your own.

## 1. Two weeks before

- [ ] Buy the plan. Do not point the domain yet.
- [ ] Lower the DNS "TTL" of the domain's records to 300 seconds, so the switch takes minutes, not hours (cPanel > Zone Editor on BeeHost).
- [ ] Set up the Node.js app on Hostinger with the same settings as BeeHost: copy every name in cPanel > Setup Node.js App > Environment variables. The list is in HOSTING-CHECKLIST.md section 9 (`NEXT_PUBLIC_APP_MODE=local`, `DATABASE_URL`, `UPLOAD_DIR`, `AUTH_SECRET`, `CRON_SECRET`, `REQUIRE_EMAIL_CONFIRM=1`, `SMTP_*`, `MAIL_FROM`, `STAFF_ALERT_TO`, `SITE_URL`), plus `GEMINI_API_KEY` (poster reader) and `SERPAPI_KEY` (live flight prices). `SMTP_HOST`, `SMTP_PORT` and `SMTP_PASS` change to the new mailbox; `DATABASE_URL` and `UPLOAD_DIR` change to the new folder. **Use the same `AUTH_SECRET` as today**, or every signed-in customer is signed out and password links stop working. You type the secrets yourself; they are never put in GitHub.
- [ ] Create the mailbox `info@tripntravel.pk` on Hostinger. Do not send from it until the switch day. Set its forward to the agency Gmail again.
- [ ] In cPanel > Zone Editor, write down or export **every** DNS record of `tripntravel.pk`, and add the same ones on Hostinger if its nameservers will be used.
- [ ] Make a data folder outside the site, e.g. `/home/<user>/tnt-data`, and a `tnt-backups` folder next to it.

## 2. Adapt the scripts (I do this part; it needs your server details)

The two server scripts in `site/deploy/` are written for BeeHost and cPanel:

- `beehost-update.sh`: paths `/home/tripntra/...`, the Node folder `nodevenv/tripntravel-app/24`, and the restart trick (`tmp/restart.txt`). Most of these can be overridden with the `TNT_*` settings at the top; the restart line must change to Hostinger's way (for a VPS, restart the process with PM2 or systemd).
- `beehost-jobs.sh`: reads the cron secret from a cPanel file (`.cl.selector/node-selector.json`) that does not exist on Hostinger. It must read `CRON_SECRET` from the app's environment instead.

Give me: the plan type, the Linux username, the app folder, how Node is started (PM2, systemd or the Hostinger panel), and I will make `hostinger-update.sh` and `hostinger-jobs.sh` and test them against the checklist, then you upload them.

The deploy workflow (`.github/workflows/deploy.yml`) can stay as it is: the server downloads the build from the GitHub release, GitHub never logs in to it.

## 3. Switch day (pick a quiet day, not in peak Umrah season)

1. [ ] Stop the site on BeeHost (cPanel > Setup Node.js App > Stop App), so nothing new is saved during the copy. The site is offline from here until step 8. There is no "updating" notice in the site, so tell the staff first. Also pause the BeeHost cron jobs for tripntravel.pk: after the switch they would call the new site and could send customer emails twice.
2. [ ] On BeeHost, run the backup once (`beehost-jobs.sh backup`) and download `tripntravel.db` and `uploads.tar.gz` from `tnt-backups/<today>/` to your PC. This is your safety copy; keep it until the move is finished.
3. [ ] Upload both into `tnt-data` on Hostinger (File Manager, SFTP or `scp`) and unpack `uploads.tar.gz` there, so the folder is `tnt-data/uploads`. Compare the number of files and the database size with BeeHost.
4. [ ] Install the app: download the latest `site.tar.gz` from the `beehost-live` release (or run the new update script once) and start the app.
5. [ ] Check it on Hostinger's temporary address (or with a hosts-file entry on your PC) **before** changing DNS: home page, Packages, sign in as staff, a customer account, a ticket link, an old receipt, coupons, payment details, and the staff chat with one of its files. Do not make test bookings.
6. [ ] Change DNS (the records, or the nameservers where the domain is registered): point `tripntravel.pk` and `www` to Hostinger. Leave the Google `google-site-verification` TXT record alone.
7. [ ] Email records: add Hostinger's **MX, SPF and DKIM** records, remove BeeHost's, and check that the DMARC record is still there. Without these, emails go to spam.
8. [ ] Once DNS has switched (usually within minutes with a 300 TTL), check SSL works on both `tripntravel.pk` and `www`.
9. [ ] Add the cron jobs on Hostinger: the update script every 5 minutes, the keep-awake call to `/packages/`, and `hide-expired-packages`, `review-after-trip`, `weekly-newsletter` and the nightly `backup` (times in HOSTING-CHECKLIST.md section 9).
10. [ ] Copy the old emails from the BeeHost mailbox to the new one (Hostinger's email import, or a mail program with both mailboxes open). Use BeeHost's server name, not `tripntravel.pk`, which now points to Hostinger.

## 4. Check after the switch

- [ ] Every page in the sitemap returns 200 (the old checklist: `curl` each `<loc>`).
- [ ] The next real booking or quote request sends its "New booking" alert to the staff address and the customer's confirmation email (nobody should send a test).
- [ ] The nightly backup appears in `tnt-backups` the next morning, and Hostinger's own backup lists recent dates.
- [ ] Search Console still shows the site verified; submit the sitemap again.
- [ ] Share the link with a `?v=` on the end in WhatsApp to see that the preview still shows.

## 5. Afterwards

- [ ] Keep BeeHost running for about a week as a fallback. To go back: point DNS at BeeHost again (the database there is only a week old, so copy any new bookings back first).
- [ ] Check that the nameservers no longer end in `therightservers.com`, and that the domain's registration does not end with the BeeHost plan.
- [ ] After a week with no problems, cancel the BeeHost plan for tripntravel.pk, but **only after** `stepforward.pk` has been moved or you have decided to close it.
- [ ] Update SETUP.md and HOSTING-CHECKLIST.md ("Where the site runs now") with the new paths and say so here.
- [ ] Raise the DNS TTL back to its normal value.

## Risks, in order

1. **Email going to spam** after the DNS change (fix: SPF/DKIM/DMARC as in step 7).
2. **Different `AUTH_SECRET`**: everyone is signed out and old links break.
3. **Bookings made during the copy** are lost if the BeeHost site is not stopped first.
4. **Node too old** on the plan: the site will not start. Check before buying.
5. **Cancelling BeeHost while the domain still uses its nameservers**: the site and email both stop.
