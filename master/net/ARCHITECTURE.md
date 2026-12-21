# Architecture notes (for Alex and any developer who joins later)

## Shape

```
eslamericanstylee.com      static marketing site (Netlify)       links to the platform
eslamericanstylee.net      static web app (Netlify)              no build step, plain ES modules
        |
        |  supabase-js (public anon key only)
        v
Supabase                   Postgres + Row Level Security, Auth (email + Turnstile), Storage (photos)
        |  Edge Function "paypal" (service role, PayPal secret)
        v
PayPal Orders API v2
```

Pages never talk to the database directly for anything that moves money or time. They call database functions that check every rule:

| Function | Who | Does |
| --- | --- | --- |
| `book_lesson(teacher, start, product, learner)` | signed in | Checks published teacher, product and length, one demo per student, 12 hour notice, booking window, weekly hours (in the teacher's zone, every 5 minutes, across midnight and daylight saving), time off and overlaps. Uses a package credit if one fits, otherwise holds the slot 15 minutes for payment. |
| `cancel_booking(id)` | student, teacher, admin | Students up to 24 hours before; teachers and admin any time. Paid lessons come back as a credit. |
| `mark_lesson(id, status)` | teacher, admin | Completed or no show, after the start time. Completed lessons feed pay. |
| `my_lessons()` | signed in | Lessons as student or teacher, with names and the Meet link once confirmed. |
| `get_busy(teacher, from, to)` | anyone | Busy times with no names. |
| `confirm_paid_order(order, capture)` | server only | After PayPal confirms the money: confirms the held lesson, or adds package credits, or keeps the money as a credit if the slot was lost. |
| `create_invite(email)`, `redeem_invite(code, name)` | admin, invited teacher | Teacher onboarding. |
| `save_lesson_report(booking, grammar, pronunciation, speaking_pct, next_focus)` | teacher, admin | The written report after a one-to-one lesson; the student of that lesson can read it. |
| `create_group_class(...)`, `cancel_class(id)` | published teacher, admin | A drop-in class or a weekly course (same wall clock time each week). Starts as pending until Alex publishes it. Checks clashes with lessons, time off and other classes. |
| `enroll_class(class, learner)`, `cancel_enrollment(id)` | signed in | Holds a seat for 15 minutes while paying; capacity and duplicate checks; cancel up to 24 hours before the first class. |
| `list_classes()`, `my_group_sessions()`, `my_teaching_classes()` | anyone, student, teacher | Public schedule with seats left; a student's classes with the Meet link; a teacher's classes with rosters. |
| `payout_report(month)` | admin, teacher (own row) | Completed lessons and pay per teacher for a month (Philippine time). |

The overlap rule is also a database constraint (`bookings_no_overlap`), so two people pressing Book at the same second cannot both get the slot.

## Data

`lesson_reports` (one per one-to-one lesson) · `group_classes`, `group_sessions`, `enrollments` (group classes) · `profiles` (role student, teacher or admin; account type self or parent) · `learners` (children on a parent account: first name, age range, level) · `teachers` (public profile; status draft, pending, published, hidden; tier founder or team) · `teacher_private` (Meet link) · `availability_rules` (weekly hours in the teacher's zone) · `time_off` · `products` (price list and teacher pay) · `orders` · `credits` · `bookings` · `payouts` · `invites` · `settings`.

All times are stored as exact moments (UTC). Weekly hours are stored as wall clock times plus the teacher's time zone, so they follow daylight saving correctly.

## Front end

- `assets/config.js` holds every setting.
- `assets/data.js` picks `store-demo.js` (sample mode) or `store-live.js` (Supabase). Both export the same functions; pages only call `api.*`. To move to another backend later, write one more store file with the same functions.
- `assets/tz.js` is the time zone math (no library). The slot logic matches the database check.
- Pages: `assets/pages/*.js`, one per HTML page. Shared header, footer, dialogs and video embeds: `assets/ui.js`.

## Phone apps (later)

Three routes, all keep this backend unchanged:

1. Installable web app (works now): manifest plus `sw.js`; Add to Home Screen on Android and iPhone.
2. Store apps from this same code with Capacitor: wrap the site, add push notifications so the app does more than the website. Apple reviews apps that are only a website wrapper harshly, so plan push reminders and a native calendar export from day one.
3. Native apps (Flutter or React Native) using the Supabase SDK and the same functions above.

Payments in store apps: one-to-one live lessons between real people can be paid outside Apple and Google in-app purchase under their person-to-person service rules; check the current store rules before submitting.

## Security checklist

- Only the anon key is public. The service role key and the PayPal secret live only in Supabase secrets.
- Row Level Security is on for every table. Students cannot change their own role, teachers cannot publish themselves or change tier, nobody can write bookings, orders or credits directly.
- Turnstile on sign up, log in and password reset; email confirmation on; teacher accounts by invite only; hidden honeypot field on forms.
- Children never hold accounts; teachers see a child's first name, age range and level only for their own lessons.
