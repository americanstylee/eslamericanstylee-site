# ESL American Stylee booking platform (eslamericanstylee.net)

The teacher marketplace that sits next to eslamericanstylee.com: families and students find a teacher, watch the introduction video, see real open times in their own time zone, book and pay. Teachers log in, write their profile, set weekly hours and see earnings. Alex approves teachers, sends invites and runs monthly payouts.

It runs in two modes, switched in `assets/config.js`:

- Sample mode: works today with no setup. Sample teachers and bookings live only in the visitor's browser. Use it to click through and decide what to change.
- Live mode: real accounts, real bookings and real PayPal payments, once the steps below are done.

## What is in the folder

| Path | What it is |
| --- | --- |
| `index.html` | Find a teacher (filters, next open time, prices); `index.html#demo` is the demo flow: choose a teacher, then a time |
| `classes.html` | Group classes: courses and drop-in classes, seats left, book a seat |
| `teacher.html#slug` | Teacher profile, intro video, booking panel, packages |
| `login.html` | Log in, create a student or parent account, teacher invite, password reset |
| `account.html` | Student and parent lessons, group classes, lesson reports, packages, children; teacher teaching, reports, availability, profile, group classes, earnings; admin teachers, classes, bookings, payouts, invites |
| `assets/config.js` | Every setting: keys, prices, notice hours, specialties |
| `assets/store-demo.js` | Sample mode backend (in the browser) |
| `assets/store-live.js` | Live backend (Supabase and PayPal) |
| `supabase/schema.sql` | The database, security rules and booking rules |
| `supabase/functions/paypal/index.ts` | Server function that creates and checks PayPal payments |
| `manifest.webmanifest`, `sw.js` | Lets the site install on phones like an app |

## Going live, step by step

Do these in order. Each step is free unless marked.

1. **Decide the address.** Recommended: `book.eslamericanstylee.com` (one brand, one domain people already trust). `eslamericanstylee.net` also works; if you use it, also make sure you own it. Whichever you pick goes in `config.js` (`netUrl`, `liveHosts`) and in the PayPal function's `ALLOWED_ORIGINS`.
2. **Netlify.** Create a new site, drag this folder in, then Domain settings and add the address from step 1.
3. **Supabase** (supabase.com). New project, region Southeast Asia (Singapore). Then:
   - SQL Editor, New query, paste all of `supabase/schema.sql`, Run.
   - Authentication, URL Configuration: Site URL is your platform address; add `https://YOUR-ADDRESS/account.html` and `https://YOUR-ADDRESS/login.html` to Redirect URLs.
   - Authentication, Providers, Email: keep "Confirm email" on.
   - Authentication, Emails, SMTP: connect a sender such as Resend or Brevo (both have free tiers). Supabase's built-in email only sends a handful per hour, which is not enough for real sign ups.
   - Storage: New bucket named `avatars`, Public. Then run the storage policy at the bottom of `schema.sql`.
   - Project Settings, API: copy the Project URL and the anon public key into `config.js` (`supabaseUrl`, `supabaseAnonKey`).
   - Paid: the free plan pauses a project after a week without visits. For a real booking site plan on the Pro plan.
4. **Bot blocking: Cloudflare Turnstile** (dash.cloudflare.com, Turnstile). Add a widget for your platform address. Put the site key in `config.js` (`turnstileSiteKey`). Put the secret key in Supabase: Authentication, Attack Protection, CAPTCHA, provider Turnstile. From then on every sign up, log in and password reset needs the bot check, checked by Supabase itself. Teacher accounts are invite only on top of that.
5. **PayPal.** Use the ESL American Stylee PayPal Business account (the one payments go to from December 1).
   - developer.paypal.com, Apps and Credentials, switch to Live, Create App (Merchant). Copy the Client ID into `config.js` (`paypalClientId`).
   - In Supabase, Edge Functions, create a function named `paypal` and paste `supabase/functions/paypal/index.ts` (or deploy with the Supabase command line: `supabase functions deploy paypal`).
   - Edge Functions, Secrets: add `PAYPAL_CLIENT_ID`, `PAYPAL_SECRET` and `PAYPAL_ENV` = `live`. The secret never goes in `config.js` or anywhere on the website.
   - Test first with sandbox keys and `PAYPAL_ENV` = `sandbox`, then switch both to live.
6. **Make yourself admin.** Create an account on the platform with americanstylee@eslamericanstylee.com, then run the four lines under "make yourself admin" at the end of `schema.sql`. That also creates your founder profile.
7. **Fill in your profile** in My account: photo, write-up, intro video, Google Meet link, weekly hours.
8. **Invite the first teacher** from My account, Invites, after their interview and training. They sign up with the link, build their profile, set hours and press Submit for review. You publish it from Teachers.
9. **Redeploy** the folder to Netlify after any change to `config.js`.

## Changing things later

- Prices, lesson lengths, teacher pay: edit `products` in `config.js` and the matching rows in the `products` table (Supabase, Table Editor). The database price is the one PayPal charges.
- Notice and cancel hours: `config.js` and the `settings` table.
- Specialties and age groups: `config.js` only.
- Group class prices, size and teacher pay: `groups` in `config.js` and the `group_` columns in the `settings` table. Set `groups.proposed` to `false` once the prices are final, which removes the "Proposed price" tags.
- Lesson reports: teachers (or Alex) write them under Teaching, Write report. A report pasted from a recording or transcript works the same way. Students and parents see it under My lessons.
- Look and colors: `assets/app.css`, same tokens as the main site.

## Not built yet (planned next)

- Recording and transcripts for the lesson reports: decide the tool (Google Meet recording and transcripts depend on the Google plan) and keep the recording consent box at booking.
- Booking emails and reminders to the student and the teacher (needs the email sender from step 3 and a small server function).
- Reviews and ratings.
- Messaging inside the platform. Left out on purpose for now so teachers and families only talk inside lessons; add it with care for child safety.
- Automatic refunds (refund from PayPal, then cancel the order in the Table Editor).
- Store apps for Android and iPhone. The site already installs from the browser (Add to Home Screen). The store apps will use the same Supabase backend, so nothing here needs to be rebuilt. See ARCHITECTURE.md.

## House rules (December 20, 2026)

- The numbers (12 hours, 15 minutes late, 16.1% fee, sick days, code life) are in `assets/config.js` and the `settings` table. Keep both the same.
- Turn on the `pg_cron` extension and run the line under "hourly clean up" in `schema.sql`. It closes canceled lessons after their deadline.
- The two agreements are in `assets/agreements.js`. After any change, raise `agreementVersion` in `config.js` and `agreement_version` in `settings`; everyone is then asked to sign again.
- Refunds for classes the school cancels are still made by hand in PayPal.
