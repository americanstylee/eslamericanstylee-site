"""Build the interim upload of eslamericanstylee.com (December 2026).
The master copy in /home/claude/site keeps the links to the new booking site (eslamericanstylee.net).
This script writes /home/claude/upload/site with every booking button pointed at Alex's Google Calendar
booking page, and the booking-site menu items and logins hidden, until the booking site is live."""
import os, re, shutil, glob, sys

SRC = '/home/claude/site'
OUT = '/home/claude/upload/site'
CAL = 'https://calendar.app.google/tejhiKfRe3haDLKz9'
NET = 'https://eslamericanstylee.net/'

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(OUT)
for f in os.listdir(SRC):
    if f in ('net', '.git', 'BUILD_RULES.md', 'CHANGELOG.md'):
        continue
    s_, d_ = os.path.join(SRC, f), os.path.join(OUT, f)
    (shutil.copytree(s_, d_) if os.path.isdir(s_) else shutil.copy2(s_, d_))

TEXT = [
    # booking page and the "how booking works" block
    ('<p>Choose your teacher first. Then pick a time that suits you, in your own time zone, and pay.</p>',
     '<p>Choose your lesson, pick a time that suits you, shown in your own time zone, and pay.</p>'),
    ('<div class="len">With any teacher, 60 minutes</div>', '<div class="len">With our founder, 60 minutes</div>'),
    ('Every option shows you the teacher and their real open times before you pay anything.',
     'Every option shows you real open times before you pay anything.'),
    ('Teacher first, then the time, then payment. You never pay before you know who you will meet and when.',
     'Lesson first, then the time, then payment. You always know exactly when we will meet before you pay.'),
    ('<h3>Choose a teacher</h3><p>Watch their introduction video, read their write-up and see what they teach.</p>',
     '<h3>Choose your lesson</h3><p>A $5 demo, a single lesson or a package, each built around your own goals.</p>'),
    ('<p>A Google Meet link in your account, then a written report after every one-to-one lesson.</p>',
     '<p>A Google Meet link in your confirmation email, then a written report after every one-to-one lesson.</p>'),
    ('Choose your teacher, pick a time in your own time zone, and get a full 60-minute lesson for $5',
     'Pick a time in your own time zone and get a full 60-minute lesson for $5'),
    # policies
    ('are booked on our booking site, eslamericanstylee.net: choose a teacher, pick an open time, then pay.',
     'are booked through our online booking page: pick an open time, then pay.'),
    ('teachers contact families only through our booking site.',
     'teachers contact families only through the school.'),
    # teacher team wording while team booking is not open
    ('Choose a teacher, see their real open times in your time zone and book directly on our booking site. Every team teacher also offers the $5 one-hour demo.',
     'Online booking for the teacher team opens soon. Until then, message us and we will match your child with the right teacher. Every team teacher also offers the $5 one-hour demo.'),
    ('Choose a teacher, watch their introduction video, see their real open times in your time zone and book directly. Start with the $5 one-hour demo.',
     'Online booking for the teacher team opens soon. Until then, message us and we will match your child with the right teacher. Start with the $5 one-hour demo.'),
    ('Choose a teacher and book 25 or 50-minute lessons directly, or join a small group class.',
     'Book 25 or 50-minute lessons with our teacher team, or join a small group class. Message us to get started.'),
    ('Every teacher has an introduction video and a short write-up. Watch a few, then book the one your child will enjoy.',
     'Every teacher is trained and certified by our founder. Tell us about your child, and we will suggest the teacher they will enjoy.'),
    ('Teachers join the booking site only after they complete', 'Teachers join our team only after they complete'),
    ('Want to start sooner? Choose a teacher and book the one-hour demo lesson for $5.', 'Want to start sooner? Book the one-hour demo lesson for $5.'),
    ('and families book them directly.</p>', 'and families book them through the school.</p>'),
]

def links(s):
    # menu items and logins that only exist on the booking site
    s = re.sub(r'\s*<a class="sb net" href="https://eslamericanstylee\.net/[^"]*">.*?</a>', '', s)
    s = s.replace('\n      <a class="net" href="https://eslamericanstylee.net/">Find a teacher</a>', '')
    s = s.replace('<a class="net" href="https://eslamericanstylee.net/">Find a teacher</a>', '')
    s = s.replace('<a href="https://eslamericanstylee.net/login.html">Teacher and student login</a>', '')
    s = s.replace('Already on the team? <a href="https://eslamericanstylee.net/login.html">Teacher login</a>. ', '')
    s = s.replace('\n    <p class="payline">Already on the team? <a href="https://eslamericanstylee.net/login.html">Teacher login</a>.</p>', '')
    # the school page's team call to action goes to contact
    s = s.replace('<a class="btn red" href="https://eslamericanstylee.net/#demo">Choose a teacher for a $5 demo</a>',
                  '<a class="btn red" href="contact.html">Ask us to match a teacher</a>')
    # every demo and lesson with Alex goes to the Google Calendar booking page
    for path in ('#demo', 'teacher.html#demo-alex', 'teacher.html#alex'):
        s = s.replace('href="' + NET + path + '"', 'href="' + CAL + '"')
    s = s.replace("'Book a $5 demo lesson: https://eslamericanstylee.net/#demo'", "'Book a $5 demo lesson: " + CAL + "'")
    s = s.replace('>Choose a teacher for your demo<', '>Book your $5 demo<')
    s = s.replace('>Choose a teacher for a $5 demo<', '>Book a $5 demo<')
    # teacher team and group classes: message the school for now
    s = re.sub(r'href="https://eslamericanstylee\.net/classes\.html">[^<]*<', 'href="contact.html">Ask about group classes<', s)
    s = s.replace('<a class="btn line" href="https://eslamericanstylee.net/">See all teachers</a>', '')
    s = s.replace('href="https://eslamericanstylee.net/">Find a teacher<', 'href="contact.html">Ask about our teacher team<')
    return s

for f in glob.glob(OUT + '/*.html'):
    s = open(f).read()
    for a, b in TEXT:
        s = s.replace(a, b)
    s = links(s)
    open(f, 'w').write(s)

left = []
for f in sorted(glob.glob(OUT + '/*.html')):
    s = open(f).read()
    for m in re.finditer(r'href="https://eslamericanstylee\.net[^"]*"', s):
        left.append((os.path.basename(f), m.group(0)))
    for k in ('Choose a teacher', 'booking site', 'Find a teacher', 'See all teachers'):
        for m in re.finditer(k, re.sub(r'<script.*?</script>', '', s, flags=re.S)):
            left.append((os.path.basename(f), k))
from collections import Counter
print('left over:', Counter(left))
print('calendar links:', sum(open(f).read().count(CAL) for f in glob.glob(OUT + '/*.html')))
