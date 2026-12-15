# TripnTravel: how to put the site online

Tick each box as you finish it. Do the sections in order.

## 1. What you need

- [ ] A host that runs **Node.js 24 or newer** (a Next.js site). Plain file hosting (basic cPanel) will **not** work.
  - Easiest: **Vercel**. Its free plan is for non-commercial use, so a business needs the paid plan.
  - Other choices: Railway, Render, or your own VPS.
- [ ] A domain name. Check who holds `tripntravel.pk` and whether email already runs on it before changing DNS.
- [ ] The Supabase project (already set up).

## 2. Put it online (Vercel)

- [ ] Sign in to vercel.com with GitHub and import `haider909/tripntravel`.
- [ ] Set **Root Directory** to `site`.
- [ ] Add the environment variables below, then press Deploy.

On other hosts, run these inside `site/`: `npm ci`, `npm run build`, `npm run start`.

## 3. Environment variables

Copy the values from `site/.env` on your computer. Type them into the host's settings. Never put them in GitHub.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_APP_MODE` | `supabase` (a live site without it also uses the real database, and the local test routes answer "Not found") |
| `NEXT_PUBLIC_SUPABASE_URL` | from `site/.env` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | from `site/.env` |
| `NEXT_PUBLIC_SITE_URL` | your real address, e.g. `https://tripntravel.pk` |
| `SITE_URL` | the same address |
| `SAFEPAY_API_KEY` | secret, from `site/.env` |
| `SAFEPAY_SECRET_KEY` | secret, from `site/.env` |
| `SUPABASE_SERVICE_ROLE_KEY` | secret, from `site/.env` |
| `SAFEPAY_ENV` | `sandbox` for testing, `production` for real money (needs live Safepay keys) |

Not in use for now (the site takes cards through Safepay). Only for switching to PayPro later (used when all four keys and `SUPABASE_SERVICE_ROLE_KEY` are set):

| Name | Value |
|---|---|
| `PAYPRO_CLIENT_ID` | secret, from PayPro |
| `PAYPRO_CLIENT_SECRET` | secret, from PayPro |
| `PAYPRO_MERCHANT_ID` | from PayPro |
| `PAYPRO_USERNAME` | from PayPro |
| `PAYPRO_ENV` | `demo` for testing, `production` for real money |

Without a domain yet, use the address the host gives you for both site address settings. Redeploy after changing any `NEXT_PUBLIC_` value.

## 4. After it is online

- [ ] Supabase > Authentication > URL Configuration: set **Site URL** to your address and add `https://YOUR-ADDRESS/**` to Redirect URLs.
- [ ] Safepay live account: create a Production account at getsafepay.pk, finish the Onboarding form (needs the owner's NTN,
      CNIC, a business bank account and the FBR certificate), then email support@getsafepay.com. Live keys appear under
      Developer, then API, only after Safepay approves. Sandbox keys are for testing and never become live keys.
- [ ] Safepay dashboard: set the webhook to `https://YOUR-ADDRESS/api/pay/safepay/webhook/`.
- [ ] PayPro, only if you use it: open a merchant account at paypro.com.pk, ask for demo keys first, and run
      `site/database/paypro.sql` in the Supabase SQL editor. The PayPro connection has not been tried with real keys yet.
- [ ] Resend: verify your domain, or customers will not receive the booking emails.
- [ ] The logo in sign-up emails loads from GitHub, so keep the repository public or update the email templates.

## 5. Check the business details

- [ ] Phone, WhatsApp, office address and hours are correct.
- [ ] The email `info@tripntravel.pk` exists and someone reads it.
- [ ] Bank, JazzCash, Easypaisa and Raast details are correct. Remove the Raast logo if you do not accept Raast.
- [ ] Package prices and dates are current.
- [ ] Delete leftover test requests and accounts.

## 6. Test on the live site

- [ ] Pages open on a phone and a computer.
- [ ] Register a customer: the email arrives and its link opens your site.
- [ ] "Forgot password" works.
- [ ] Make a booking, pay by card in sandbox, and confirm it in the staff portal (`/admin/`).
- [ ] Staff receive the email alert.

## 7. Google (free)

- [ ] Google Search Console: add the domain and submit `/sitemap.xml`.
- [ ] Google Business Profile: claim the office with the same name, address and phone.
- [ ] Put the website link on Facebook and Instagram.
- [ ] Supabase dashboard, Authentication, Passwords: turn on "Leaked password protection".

## 8. If you hand it over to a client

- [ ] Domain, hosting, Supabase, Safepay (or PayPro), Resend and the code should be in the client's name.
- [ ] Replace all secret keys and passwords after the transfer, and remove your own access.
- [ ] Free Supabase projects can pause when unused; consider the paid plan.
