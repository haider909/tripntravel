# Database scripts

These add to the Supabase database. Run each one once, in this order, in the Supabase SQL editor.

**Important:** the first tables (products, bookings, profiles, quote requests, documents and the staff
tables) were made directly in the Supabase project and are not in these files. To set up a new
project, first copy that structure from the current one (`supabase db dump --schema public`).

| # | File | What it adds |
|---|---|---|
| 1 | booking-offers.sql | Prices and flight options sent to customers |
| 2 | lead-fields.sql | Extra fields on requests |
| 3 | staff-list.sql | Staff list |
| 4 | staff-positions.sql | Staff job titles |
| 5 | spam-limit.sql | Limit on repeated requests |
| 6 | email-alerts.sql | Email alerts to staff |
| 7 | fix-delete-account.sql | Customers deleting their account |
| 8 | profiles.sql | Customer profiles |
| 9 | auto-tasks.sql | To-dos created automatically |
| 10 | profile-details.sql | More profile fields |
| 11 | customer-alerts.sql | Emails to customers |
| 12 | digest-and-newsletter.sql | Staff summary and newsletter |
| 13 | reviews.sql | Reviews |
| 14 | pos.sql | Point of sale |
| 15 | buy-now.sql | Buying a package at a fixed price |
| 16 | safepay.sql | Card payments (no longer used: card payment was removed from the site) |
| 17 | resend-mail.sql | Sending email through Resend |
| 18 | payment-and-mail-fixes.sql | Payment, order and email fixes |
| 19 | payment-settings.sql | Bank and wallet details |
| 20 | business-phone.sql | The business phone number |
| 21 | review-photo.sql | Photos on reviews |
| 22 | weekly-newsletter.sql | Weekly newsletter |
| 23 | discounts.sql | Package discounts |
| 24 | booking-receipt.sql | Receipt email |
| 25 | coupons.sql | Coupon codes |
| 26 | gmail-mail.sql | Sending email through Gmail (see gmail-sender.gs) |
| 27 | speed-and-fare-cache.sql | Speed fixes and shared flight-price cache |
| 28 | saved-travellers.sql | Saved family travellers |
| 29 | umrah-details.sql | Seats left and hotel distance for Umrah |
| 30 | transport-packages.sql | Transport packages; hotels and transport are quoted first |
| 31 | receipt-method.sql | A receipt can only be sent with a real way to pay |
| 32 | paypro.sql | Card payments through PayPro (no longer used: card payment was removed from the site) |
| 33 | product-source.sql | Marks packages saved by the poster reader |
| 34 | hide-expired-packages.sql | Hides a package every day once all its dates have passed |
| 35 | eticket-attachment.sql | Attaches the e-ticket file to the customer's email (Resend). Change the Supabase project address inside it if you use another project |
| 36 | review-after-trip.sql | Asks for a review 2 days after the trip ends, not when the booking is confirmed |
| 37 | email-links-vercel.sql | Old, do not run: pointed email links at the former Vercel address. They now point at tripntravel.pk |
