# ESL American Stylee site, build rules
Read this first in every site chat. Then read CHANGELOG.md.

## The one source of truth
The site files in the project knowledge are the only base. They match what is live on
eslamericanstylee.com. Every chat starts from them. After Alex approves a preview and uploads
it, he replaces the project files with the new ones so the next chat never starts stale.
Work in the preview until Alex approves; only then prepare the upload (no zip during iteration).

## Working copy between uploads (December 21, 2026)
Upload held until the booking site is live. The master copy of the next upload is the preview
artifact "ESL American Stylee, December restructure preview" (slug 552b18b8-f136-47c3-8055-aee788c61899).
Every new change goes into that artifact, and the next chat starts from it, not from the older
project files. Make the upload zip only when Alex says the booking site is live and approves.

## How Claude works on this site
1. Start from the project files. Never start from memory of an older build or an old preview.
2. Edit the real pages in place. Never rebuild a page from scratch.
3. A new page is cloned from an existing page (prices.html is the cleanest template)
   so it inherits the real header, wide SVG logo, sidebar, footer and the logo switcher.
   Then only the content inside <main> changes.
4. Never replace the header logo, the sidebar look, or any page already built.
5. Site-wide style changes go in the <style id="site-2026-12"> block at the end of <head>
   on every page. The base stylesheet above it stays as it was.
6. Show a live preview of every page touched. Wait for Alex before the next step.
7. Student names never appear on any public page. Student faces are blurred.

## Audience and voice (set December 2026)
Business professionals first: presentations, meetings, negotiations, client calls,
interviews and American pronunciation. Casual and fun, never childish, always professional;
the brand motto stays. No casual idioms in navigation. Young learners are taught by the
teacher team. Speak as a school ("we"), with Alex presented as the founder and head coach.

## Structure
Preply style. Home has buttons and cards that push to the separate pages.
Pages: index, about (About us), lessons, prices, book, samples, school (The School: teacher
team and young learners), teachers (Teach with us: hiring and application), policies,
contact, thanks. Each has the shared chrome except thanks.html (bare success page).
Top nav: About us, Lessons, Prices, The School, Samples, Contact, Find a teacher, Book a lesson.
"Find a teacher" and teacher logins go to the booking platform (eslamericanstylee.net,
separate folder, see its README.md). A small preview helper at the end of each page points
those links at the bundled net/ copy and shows a font picker when the page is not on the
real domain; on the real domain it does nothing.

## Colour and type (locked)
Cream background FFF8F0, navy text 14294B, red buttons E4452E, gold F2A93B,
teal 1F8A9E. The clean look of the Book page is the reference. No large navy bands;
navy only as small accent blocks (the 12-lesson package box, the WeChat card, form boxes).
Type (December 13, 2026): Plus Jakarta Sans for headlines (800) and body, on both the main site
and the platform; the rounded Bricolage Grotesque and Nunito Sans pair read as childish. Fonts
are set once through the variables --fh and --fb, so a future change is one line.
Permanent Marker only in the logo.
The "ee" in American Stylee is always red-orange (<span class="ee">ee</span>) wherever the
name appears as text. No dark mode: the old dark palette was removed because some viewers
switched it on and turned the page navy. No em dashes or en dashes anywhere on the site.
No bold asterisk formatting. American English; hyphenate compound modifiers (one-to-one,
50-minute lesson, 12-lesson package).

## Phones and desktops
Every page must work on a phone (390 px), a tablet (768 px) and a desktop: no sideways
scrolling, side margins on every section (never set horizontal padding to 0 on a .wrap
element), buttons at least 40 px tall, tables become stacked cards on phones. Check all three
widths before showing a preview.

## Platform and money (decided December 2026)
Google Meet is the main platform. ClassIn only for students in mainland China.
Prices in USD, local currency fine.
Founder coaching (Alex): 5 dollar demo, 60 minutes, one per student (demos are always one hour);
38 dollar single 50-minute lesson; 6-lesson package 180 dollars (30 a lesson);
12-lesson package 300 dollars (25 a lesson, best value). No free consultation call.
Teacher team (young learners): 8 dollars for 25 minutes, 16 dollars for 50 minutes,
booked on the platform. Teacher pay is half (4 and 8 dollars); never shown on public pages.
Booking (December 13, 2026): every demo and booking button on the .com goes to the booking
platform: choose a teacher first, then an open time in your own time zone, then pay. The old
pay-first PayPal buttons and the Google calendar link on book.html are retired; book.html is now
the "where would you like to start" page. LAUNCH ORDER: the platform must be live (Supabase,
Turnstile, PayPal) before this version of the .com is uploaded, or visitors land on sample data.
Every teacher offers the 5 dollar one-hour demo; a team teacher earns 2.50 dollars for it.
Group classes (PROPOSED, not final): up to 12 students, held no matter how many come, 50 minutes, drop-in
6 dollars a class, 8-week course 40 dollars (5 a class); teacher earns 8 dollars a class plus
1 dollar per student. Shown with "Proposed price" tags until Alex confirms.
Contact form is a Netlify form (built in, no third party), success page thanks.html.
Business WhatsApp +1 208 890 5758. Zalo profile link zaloapp.com/qr/p/1i95xq6frf2xw.

## House rules (Alex, December 19 and 20, 2026)
Built into the platform; the numbers live in net/assets/config.js and the settings table.
12-hour line for students and teachers. A student who cancels in time must rebook in the same
week (Monday to Sunday) or is charged; late or absent is charged and the teacher is paid. One
move per lesson. A teacher who cancels and is not rebooked that week, or cancels late, pays the
Schedule Disruption Fee, 16.1% of the pay for that lesson; a teacher who misses a lesson teaches
a free 25-minute lesson. Two sick days a quarter, no fee. Classes are held no matter how many come.
Alex approves every name, photo, video and text, and every later change, before it is public.
Access codes: last name plus random characters, one use, tied to the email, 7 days.
Both agreements live in net/assets/agreements.js and match the two Word files. If a rule changes,
change all three and raise agreementVersion (config.js and settings) so everyone signs again.
Not confirmed yet: 7 days instead of the same week, a student sick allowance, group prices.

## Promises the site makes (confirmed by Alex, December 13, 2026)
A written report after every one-to-one lesson (grammar corrections, pronunciation notes,
speaking time, next focus), prepared from the lesson recording with AI help when the student or
parent ticks the optional consent box at booking, otherwise from the teacher's notes.
Company invoices on request. NOT promised until Alex confirms: background checks for teachers,
a demo money-back guarantee, student reviews (use only real, permitted reviews).

## Honest claims (locked)
Team teachers are described as: C1 English or higher, assessed in person by the founder,
trained in our method, certified by ESL American Stylee. Never "CELTA level" (CELTA is a
teaching certificate, not a language level), never "American certified", never implied to be
native speakers or CELTA holders unless they are.

## Placeholders still to fill (see CHANGELOG)
All four booking buttons on book.html point at one Google calendar link until Alex makes
the separate appointment schedules. The PayPal Client ID on book.html must be the one from the
ESL American Stylee PayPal account. Policies are still marked draft. About page photos live in
the photos folder on the live site (not in the project files).
