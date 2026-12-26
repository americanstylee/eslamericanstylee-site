# ESL American Stylee site, change log
Newest entry on top. Every build session adds an entry here.

## 2026-12-21 (later)
- Upload prepared (ESL American Stylee site upload 2026-12-21.zip), built by /home/claude/build/make_upload.py from this master: every booking button goes to the Google Calendar booking page (calendar.app.google/tejhiKfRe3haDLKz9), Find a teacher, Group classes and login links hidden, team and group buttons go to Contact. The master keeps the booking site links for the upload after the booking site goes live.
- Placement test moved into the main menu, below Sample lessons.
- Placement test: after the test, the learner enters a name and email (parent's for children), sees the result on screen, and the result goes to the school automatically through the Netlify form "placement-test" (turn on its email notification in Netlify to get a copy by email). Learners can email the result to themselves or print and save it as a PDF with the logo.
- New placement.html: free adaptive placement test, A1 to C2, about ten minutes. 16 adaptive grammar and vocabulary items, a reading text and a listening recording (browser voice, en-US) at the learner's level, then an optional writing sample and 45 second recording. Shows a CEFR level with skill bars and a next step (young learner lessons for children), and sends the result, all answers, writing and recording to the school through the Netlify form "placement-test". Sidebar "Placement test" unlocked on every page; added to sitemap.xml.
- Teach with us: applications go by email to americanstylee@eslamericanstylee.com (Google Workspace). The form fills in the email; applicants attach their CV or resume and introduction video; Gmail turns large videos into Google Drive links. No files are stored on Netlify.

## 2026-12-21  Logo goes home everywhere, small fixes (preview)
- The logo returns to the home page from every page: fixed the home page logo link (it had two
  class attributes), the booking site logo and footer logo now go to the main site home, and the
  thanks page has a logo.
- Every inner page now has one main headline (h1) for Google; the look is unchanged.
- "ee" colored in two places that missed it (contact page, sample lesson captions).
- "Nine years" changed to "ten years" of experience everywhere.
- Added favicon.ico (browsers asked for it and got a missing file). Bigger tap targets in the
  booking site header on phones.

## 2026-12-20  House rules, approvals, access codes and agreements (preview)
- Student: move a lesson once, cancel and rebook by Sunday, clear warning before any charge, report a
  missing teacher, free 25-minute lesson as a credit, move a group seat to another class that week.
- Teacher: fee shown before canceling, sick days, waiting-for-a-new-time list, fees on the earnings
  page, paid for absent and late-canceling students, agreement signed before profile review.
- Alex: new Needs you tab with profile changes (old and new side by side), new teachers, reports and
  new classes. Access codes with a ready-to-send message. Fees column on payouts.
- Fixed from the December 19 audit: demo money lost when a teacher canceled, demo credit ignored,
  invite codes usable by anyone, live profiles changeable without review, no-show pay, class minimum.
- Main site wording matched to the rules. Share image redrawn (text was overlapping). sw.js added.
- Database rules tested on a local Postgres; full click-through on phone and desktop.
Not built yet: booking emails, bank and QR transfer, teacher application form, location prices,
exam pages, teacher training page, set lessons for group classes.

## 2026-12-13 (later)  One booking flow, reports, group classes, trust sections (preview)
Holistic review found the demo button made people pay $5 before seeing a teacher or a time,
then sent them to one Google calendar. Fixed across both sites:
- Every demo and booking button on the .com (header, home, lessons, prices, samples, school,
  contact, thanks) now goes to the platform: choose a teacher, then a time, then pay.
  Header button is now "Book a $5 demo". book.html is a "where would you like to start" page
  with four paths, how booking works and a FAQ. The pay-first PayPal scripts were removed.
- Platform: demo mode on Find a teacher (index.html#demo); profiles open with the demo chosen
  (teacher.html#demo-slug); every team teacher offers the $5 one-hour demo (teacher earns $2.50).
- Lesson reports: optional recording consent at booking, report editor for teachers and Alex,
  report view for students and parents (speaking time bar, grammar corrections, pronunciation,
  next focus). Policy text added under Lesson reports and recordings (draft).
- Group classes (proposed prices): platform schedule page with filters, seat booking and
  payment, teacher class creation with approval by Alex, rosters, admin Classes tab, payouts,
  and clash checks against lessons. Database tables, rules and tests added.
- Trust and marketing: branded sample report beside the home headline; Three ways to learn
  (founder, team, groups); How booking works; Why business clients and parents trust us;
  report section on Lessons; real lesson photo moved to The School; founder credential
  (Starwood, Marriott and Hyatt) on About; company invoices on request; booking FAQ.
- Fixes: phone header button no longer wraps; hero report sits beside the headline on wide
  screens; consent checkbox sized for phones; empty "video coming soon" boxes hidden from the
  public; preview font picker collapsed to a small Aa button.

## 2026-12-13  Fonts and phone layout (preview, not uploaded yet)
- Type: Plus Jakarta Sans replaces Bricolage Grotesque and Nunito Sans on every page of both sites
  (thanks.html too). The logo keeps Permanent Marker. A preview-only picker (bottom right) shows
  two alternates: B Fraunces with DM Sans, C Archivo with Inter. It never appears on the real domain.
- Phone fix: page titles (Prices, Lessons, Book, About us, The School, Contact and the rest) sat
  against the left edge because .pagehead cancelled the page margin. Margins restored at all widths.
- Platform phone fixes: account area margins restored, header fits on one line (Log out moved
  into Settings on phones), tables become stacked cards, weekly hours grid fits all seven days.

## 2026-12-09  Professional restructure, teacher team, new prices (preview, not uploaded yet)
Base: the live October 3 site (the November restyle preview was not used).

Changed on every page
- Voice aimed at business professionals; children move to the teacher team.
- Top nav: About us, Lessons, Prices, The School, Samples, Contact, Find a teacher (new,
  teal, goes to the booking platform), Book a lesson.
- Sidebar: plain professional descriptions, Find a teacher and Teach with us added,
  Coming soon list trimmed to seven (Business English and Kids' corner are live now).
- Footer: "ee" in red-orange, new tagline line, links to Teach with us and the platform login.
- New per-page titles and descriptions; structured data updated (phone, description, order).
- Removed the dormant dark palette (it turned pages navy in some viewers).
- Fixed the cream-on-white text in the bottom call-to-action box.
- Added a preview-only link helper (does nothing on the real domain).

Pages
- Home: new lead, buttons "Book a $5 demo" and "Find a teacher", program cards in order
  professionals, test takers, young learners; new "Built around your real work" and
  "Two ways to learn with us" sections; demo call-to-action replaces the free goal call.
- About Alex is now About us: the method, Alex as founder (timeline and photos kept),
  and a teacher team block.
- Lessons: rewritten cards, new how-it-works starting with the one-hour demo.
- Prices: founder rates ($5 demo 60 min, $38, 6-pack $180, 12-pack $300) and team rates
  ($8 for 25 min, $16 for 50 min). PayPal.me placeholder removed; buttons go to book.html.
- Book: free 15-minute consultation removed. Demo, single and 6-pack cards plus the
  12-lesson panel. Live PayPal amounts now 5.00, 38.00, 180.00 and 300.00. Duplicate
  closing tags at the end of the file removed.
- The School: now the teacher team page (standard, young learner prices, Find a teacher).
- Teachers: now Teach with us (requirements, steps, honest hours note, application form
  that opens a pre-filled email, lesson library waitlist kept).
- Samples: professionals first, young learners last; buttons go to the demo or the platform.
- Policies: 12-hour booking notice, children, packages and refunds (draft), privacy for
  platform data, LINE removed.
- Contact: WhatsApp +1 208 890 5758, Zalo profile link, demo button, new interest options.
- Thanks: demo button instead of the free call.

New
- robots.txt and sitemap.xml (both were missing on the live site).
- The booking platform folder for eslamericanstylee.net (separate site, see its README.md).

Still placeholder
- The Google calendar link on book.html (one link for all four products).
- The PayPal Client ID on book.html may belong to the old PayPal account; swap it for the
  ESL American Stylee account's Live Client ID.
- Hero image is a young learner lesson; swap for a business lesson screenshot when ready.
- Policies still draft.

## 2026-10-03  Next upload v1 (this zip)
State: the full multi-page site, all tabs intact, plus the new Book tab.

Added
- book.html, a new Book a lesson tab cloned from prices.html. Free 15 min consult,
  5 dollar demo, 30 dollar single class, 12 lesson plan at 240. Live PayPal buttons
  with Alex's live Client ID. Three step how it works. Google Meet wording.
- Book a lesson tab added to the sidebar on every page.
- Header red Book button on every page now goes to book.html, not a bare calendar link.
- Home hero now shows a real lesson screenshot. Student face blurred, student name
  removed from the slide footer. Alex's face kept.
- Contact page: WeChat card with the blurred QR (scan to add). LINE dropped.

Changed
- The navy "Fifteen minutes" band on Home and Prices is now a cream card.
- Prices page calendar links now go to book.html.
- "A free goal call on ClassIn" and "Lessons run on ClassIn" updated to Google Meet,
  with ClassIn kept for mainland China.

Untouched on purpose
- about.html (timeline, Off the clock photo grid), samples.html (three real
  watermarked lessons), school.html, teachers.html, policies.html (still draft),
  thanks.html, all photos and favicons, the rotating logo switcher.

Still placeholder
- All four booking buttons point at the one existing Google calendar link
  (calendar.app.google/tejhiKfRe3haDLKz9). Replace each with its own appointment
  schedule link once Alex makes them (consult, demo, single, plan).
- PAYPALHANDLE on prices.html needs the real PayPal.me handle.
- Policies still carry the "draft, to be confirmed" label.
- More lesson screenshots coming next week; swap the hero image when they arrive.

Earlier (from the other chat, before this zip)
- Dead WeChat, LINE and social links removed. Screenshot placeholder removed.
- Samples rebuilt around three real lessons, names removed, watermarked.
- Formspree considered; Netlify Forms chosen instead because the site is on Netlify.

## 2026-12-26
- Netlify linked to GitHub (americanstylee/eslamericanstylee-site, branch main, folder public). Every push now goes live automatically.
- Netlify form detection turned on (placement test and contact form submissions now captured).
- Teacher application replaced with a Google Form in the school account; Apply button opens it.
- About page photos restored (13 files in photos/).
