// Sample-data backend. Same functions as store-live.js, but everything lives in this browser
// (localStorage), so the whole platform can be clicked through before the real backend exists.
// The rules here mirror the database rules in supabase/schema.sql.
import { CONFIG, product } from './config.js';
import { openSlots, isOpen, zonedToUtc, partsIn, addDays, viewerZone } from './tz.js';

const KEY = 'eas-platform-demo-v3';
const H = 3600000, D = 86400000;
const uid = (p) => p + '-' + Math.random().toString(36).slice(2, 9);
const nowMs = () => Date.now();

let mem = null;
function load() {
  if (mem) return mem;
  try { const raw = localStorage.getItem(KEY); if (raw) mem = JSON.parse(raw); } catch (e) { /* storage blocked */ }
  if (!mem || mem.v !== 3) { mem = seed(); save(); }
  return mem;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* keep in memory only */ } }
function fail(msg) { const e = new Error(msg); e.userMessage = msg; throw e; }

const ALEX_ABOUT = `I'm a CELTA certified American English teacher and pronunciation specialist, born and raised in Boise, Idaho. I studied Psychology at Boise State University and did master's work in Instructional Design.

I started in resort management in Hawaii, training international staff whose English had to work by the next shift. Then came Vietnam, where I earned the CELTA, and classrooms in Taiwan, Portugal and Hong Kong. Today I coach professionals and test takers online.

Every lesson is built from scratch for one student. We work from your calendar: the presentation, the meeting, the client call, the exam. You'll never hear "wrong". You'll hear "you can do it better", and then you will.`;

function seed() {
  const tz = viewerZone();
  const teachers = [
    { id: 't-alex', slug: 'alex', name: 'Alex Heitzman', headline: 'Business English and American pronunciation coach', country: 'United States', languages: ['English (native, American)'],
      about: ALEX_ABOUT, specialties: ['Business English', 'Presentations', 'Pronunciation', 'Test prep', 'IELTS'], videoUrl: '', photo: null,
      timeZone: 'Asia/Ho_Chi_Minh', tier: 'founder', lengths: [50], status: 'published', color: '#E4452E', founder: true, meetLink: 'https://meet.google.com/aaa-bbbb-ccc' },
    { id: 't-joy', slug: 'joy', name: 'Joy', headline: 'Patient, playful lessons for young learners', country: 'Philippines', languages: ['English (C1)', 'Filipino', 'Cebuano'],
      about: 'Sample profile. A teacher write-up goes here: who they are, how they teach children, and what a first lesson looks like. Teachers write this themselves in their account and Alex approves it before it goes live.',
      specialties: ['Young learners', 'Conversation', 'KET and PET'], videoUrl: '', photo: null, timeZone: 'Asia/Manila', tier: 'team', lengths: [25, 50], status: 'published', color: '#1F8A9E', sample: true, meetLink: 'https://meet.google.com/ddd-eeee-fff' },
    { id: 't-paolo', slug: 'paolo', name: 'Paolo', headline: 'Speaking confidence for kids and teens', country: 'Philippines', languages: ['English (C1)', 'Filipino'],
      about: 'Sample profile. This teacher focuses on getting shy students talking, with games, stories and lots of speaking time.',
      specialties: ['Young learners', 'Conversation', 'Pronunciation'], videoUrl: '', photo: null, timeZone: 'Asia/Manila', tier: 'team', lengths: [25, 50], status: 'published', color: '#14294B', sample: true, meetLink: 'https://meet.google.com/ggg-hhhh-iii' },
    { id: 't-rica', slug: 'rica', name: 'Rica', headline: 'Reading and phonics for beginners', country: 'Philippines', languages: ['English (C1)', 'Filipino', 'Ilocano'],
      about: 'Sample profile. This teacher works with beginners on letter sounds, reading aloud and first conversations.',
      specialties: ['Young learners', 'Pronunciation'], videoUrl: '', photo: null, timeZone: 'Asia/Manila', tier: 'team', lengths: [25], status: 'published', color: '#B9731B', sample: true, meetLink: '' },
    { id: 't-lea', slug: 'lea', name: 'Lea', headline: 'Fun English for ages 7 to 12', country: 'Philippines', languages: ['English (C1)', 'Filipino'],
      about: 'Sample profile waiting for review. Alex sees it under Teachers in his account and can publish it.',
      specialties: ['Young learners'], videoUrl: '', photo: null, timeZone: 'Asia/Manila', tier: 'team', lengths: [25, 50], status: 'pending', color: '#7A4EA3', sample: true, meetLink: '' },
  ];
  const wk = (from, to, ranges) => { const r = []; for (let d = from; d <= to; d++) for (const [s, e] of ranges) r.push({ dow: d, start: s, end: e }); return r; };
  const rules = {
    't-alex': [...wk(1, 4, [['08:00', '11:00'], ['19:00', '23:00']]), ...wk(7, 7, [['19:00', '23:00']])],
    't-joy': [...wk(1, 5, [['16:00', '21:00']]), ...wk(6, 6, [['09:00', '12:00']])],
    't-paolo': wk(1, 6, [['07:00', '11:00'], ['18:00', '22:00']]),
    't-rica': wk(2, 7, [['13:00', '19:00']]),
    't-lea': wk(1, 5, [['17:00', '21:00']]),
  };
  const users = [
    { id: 'u-student', email: 'student@sample.test', name: 'Sam (sample student)', role: 'student', accountType: 'self', timeZone: tz },
    { id: 'u-parent', email: 'parent@sample.test', name: 'Kim (sample parent)', role: 'student', accountType: 'parent', timeZone: tz },
    { id: 'u-joy', email: 'joy@sample.test', name: 'Joy', role: 'teacher', teacherId: 't-joy', timeZone: 'Asia/Manila' },
    { id: 'u-alex', email: 'americanstylee@eslamericanstylee.com', name: 'Alex Heitzman', role: 'admin', teacherId: 't-alex', timeZone: 'Asia/Ho_Chi_Minh' },
  ];
  const learners = [
    { id: 'l-mia', ownerId: 'u-parent', firstName: 'Mia', ageGroup: '7 to 9', level: 'Elementary' },
    { id: 'l-leo', ownerId: 'u-parent', firstName: 'Leo', ageGroup: '10 to 12', level: 'Pre-intermediate' },
  ];
  const s = { v: 3, users, teachers, rules, learners, timeOff: [], bookings: [], credits: [], orders: [], invites: [], payouts: [], reports: {}, classes: [], enrollments: [], session: null,
    charges: [], sickDays: [], issues: [], changes: {}, agreements: [] };
  for (const [id, n, k] of [['u-student', 'Sam (sample)', 'student'], ['u-parent', 'Kim (sample)', 'student'], ['u-joy', 'Joy (sample)', 'teacher']]) s.agreements.push({ userId: id, kind: k, version: CONFIG.agreementVersion, name: n, at: nowMs() - 20 * D });

  // Sample bookings: a few finished lessons this month (for earnings and payouts) and a few upcoming ones.
  const mk = (teacherId, studentId, learnerId, startMs, code, status, extra = {}) => {
    const p = product(code);
    s.bookings.push({ id: uid('b'), teacherId, studentId, learnerId, start: startMs, end: startMs + p.minutes * 60000, minutes: p.minutes, kind: p.kind === 'demo' ? 'demo' : 'lesson',
      productCode: code, status, holdUntil: null, priceCents: p.kind === 'package' ? Math.round(p.price / p.lessons) : p.price, teacherPayCents: p.teacherPay || (code.startsWith('team') ? p.price / 2 : 0),
      paidBy: extra.paidBy || 'order', creditId: extra.creditId || null, createdAt: startMs - 3 * D });
  };
  const pastSlot = (teacherId, daysAgo, hour) => {
    const t = s.teachers.find(x => x.id === teacherId);
    const p = partsIn(new Date(nowMs() - daysAgo * D), t.timeZone);
    return zonedToUtc(p.y, p.m, p.d, hour, 0, t.timeZone).getTime();
  };
  const thisMonthDays = Math.max(1, partsIn(new Date(), 'Asia/Manila').d - 1);
  for (let i = 0; i < 3; i++) mk('t-joy', 'u-parent', 'l-mia', pastSlot('t-joy', Math.min(thisMonthDays, 1 + i * 2), 17), 'team_50', 'completed');
  for (let i = 0; i < 4; i++) mk('t-paolo', 'u-parent', 'l-leo', pastSlot('t-paolo', Math.min(thisMonthDays, 1 + i), 8), 'team_25', 'completed');
  mk('t-joy', 'u-parent', 'l-leo', pastSlot('t-joy', 1, 19), 'team_25', 'confirmed');

  const credit = { id: uid('c'), ownerId: 'u-student', teacherId: 't-alex', productCode: 'founder_pack12', minutes: 50, total: 12, remaining: 10, createdAt: nowMs() - 10 * D };
  s.credits.push(credit);
  mk('t-alex', 'u-student', null, pastSlot('t-alex', 3, 20), 'founder_pack12', 'completed', { paidBy: 'credit', creditId: credit.id });

  const next = (teacherId, minutes, afterDays) => {
    const t = s.teachers.find(x => x.id === teacherId);
    const from = nowMs() + afterDays * D;
    const slots = openSlots({ rules: s.rules[teacherId], tz: t.timeZone, minutes, fromMs: from, toMs: from + 7 * D, busy: busyOf(s, teacherId), minNoticeHours: 0 });
    return slots.length ? slots[Math.min(2, slots.length - 1)].getTime() : null;
  };
  let t1 = next('t-joy', 50, 3); if (t1) mk('t-joy', 'u-parent', 'l-mia', t1, 'team_50', 'confirmed');
  let t2 = next('t-alex', 50, 2); if (t2) mk('t-alex', 'u-student', null, t2, 'founder_pack12', 'confirmed', { paidBy: 'credit', creditId: credit.id });

  // Sample lesson reports on two finished lessons (written by a teacher or pasted in by Alex).
  const joyDone = s.bookings.find(b => b.teacherId === 't-joy' && b.status === 'completed');
  if (joyDone) s.reports[joyDone.id] = { sample: true, speakingPct: 64, createdAt: nowMs(),
    grammar: 'I goed to the zoo -> I went to the zoo\nShe have a cat -> She has a cat\nI like play soccer -> I like playing soccer',
    pronunciation: 'three: tongue between the teeth for th\nvery: top teeth on the lip for v, not b\nGood rising tone on questions',
    nextFocus: 'Past tense of common verbs, and asking "Do you like...?" questions.' };
  const alexDone = s.bookings.find(b => b.teacherId === 't-alex' && b.status === 'completed');
  if (alexDone) s.reports[alexDone.id] = { sample: true, speakingPct: 71, createdAt: nowMs(),
    grammar: 'We discussed about the budget -> We discussed the budget\nI am working here since 2019 -> I have worked here since 2019\nThe datas show -> The data show',
    pronunciation: 'deTERmine: stress on the second syllable\nfocused: one syllable at the end, /t/ not /id/\nLink "result in" as one word: resultin',
    nextFocus: 'Signposting the presentation opening: "Today I will cover three points."' };

  // Things waiting for Alex: an edit to a live profile and a report from a parent. Plus one lesson the teacher had to cancel.
  s.changes['t-joy'] = { patch: { headline: 'Patient, playful lessons for ages 6 to 12', about: 'Sample edit. Joy rewrote her introduction. Students still see the old one until Alex approves this.' }, at: nowMs() - 2 * H };
  const paoloDone = s.bookings.filter(b => b.teacherId === 't-paolo' && b.status === 'completed').sort((a, b) => b.start - a.start)[0];
  if (paoloDone) { paoloDone.status = 'confirmed'; paoloDone.studentJoined = paoloDone.start - 2 * 60000;
    s.issues.push({ id: 'i-1', bookingId: paoloDone.id, openedBy: 'u-parent', side: 'student', kind: 'teacher_missed', note: 'Sample report. Leo waited 20 minutes and nobody came.', status: 'open', reply: '', at: paoloDone.start + H }); }
  const t3 = next('t-paolo', 25, 4);
  if (t3) { mk('t-paolo', 'u-parent', 'l-leo', t3, 'team_25', 'rebook'); const b = s.bookings[s.bookings.length - 1]; b.cancelledBy = 'teacher'; b.rebookBy = deadline(s, b); }

  // Sample group classes (team teachers): two drop-in classes, one 8-week course, one waiting for approval.
  const at = (teacherId, daysAhead, dow, hour) => {
    const t = s.teachers.find(x => x.id === teacherId);
    const p0 = partsIn(new Date(nowMs() + daysAhead * D), t.timeZone);
    for (let i = 0; i < 7; i++) { const d = addDays(p0.y, p0.m, p0.d, i); if (d.dow === dow) return zonedToUtc(d.y, d.m, d.d, hour, 0, t.timeZone).getTime(); }
    return null;
  };
  const weekly = (teacherId, first, n) => { const t = s.teachers.find(x => x.id === teacherId); const p0 = partsIn(new Date(first), t.timeZone);
    return [...Array(n)].map((_, i) => { const d = addDays(p0.y, p0.m, p0.d, i * 7); return zonedToUtc(d.y, d.m, d.d, p0.h, p0.mi, t.timeZone).getTime(); }); };
  const g = CONFIG.groups;
  const sat1 = at('t-joy', 2, 6, 13);
  s.classes.push(
    { id: 'g-club1', teacherId: 't-joy', kind: 'dropin', title: 'Speaking Club: Animals and Adventures', about: 'Sample class. Games, stories and lots of talking for young beginners. Every child speaks in every activity.',
      audience: 'Kids 6 to 9', level: 'Beginner to elementary', minutes: g.minutes, starts: [sat1], capacity: g.maxStudents, priceCents: g.dropinPrice, status: 'published', sample: true },
    { id: 'g-club2', teacherId: 't-joy', kind: 'dropin', title: 'Speaking Club: My Town', about: 'Sample class. Places in town, directions and describing where you live.',
      audience: 'Kids 6 to 9', level: 'Beginner to elementary', minutes: g.minutes, starts: [sat1 + 7 * D], capacity: g.maxStudents, priceCents: g.dropinPrice, status: 'published', sample: true },
    { id: 'g-club3', teacherId: 't-joy', kind: 'dropin', title: 'Speaking Club: Food and Cooking', about: 'Sample class. Favorite foods, ordering and simple recipes.',
      audience: 'Kids 6 to 9', level: 'Beginner to elementary', minutes: g.minutes, starts: [sat1 + 2 * H], capacity: g.maxStudents, priceCents: g.dropinPrice, status: 'published', sample: true },
    { id: 'g-teen8', teacherId: 't-paolo', kind: 'course', title: 'Confident Speakers: 8-Week Course', about: 'Sample course. Same group, same time every week: opinions, short talks and real conversations, building to a two-minute talk in week 8.',
      audience: 'Teens 13 to 17', level: 'Intermediate', minutes: g.minutes, starts: weekly('t-paolo', at('t-paolo', 3, 3, 14), g.courseWeeks), capacity: g.maxStudents, priceCents: g.coursePricePerClass * g.courseWeeks, status: 'published', sample: true },
    { id: 'g-phonics', teacherId: 't-rica', kind: 'dropin', title: 'Phonics Fun: Letter Sounds', about: 'Sample class waiting for approval in the admin Classes tab.',
      audience: 'Kids 6 to 9', level: 'Beginner', minutes: g.minutes, starts: [at('t-rica', 4, 4, 11)], capacity: g.maxStudents, priceCents: g.dropinPrice, status: 'pending', sample: true });
  s.enrollments.push({ id: 'e-mia', classId: 'g-club1', studentId: 'u-parent', learnerId: 'l-mia', status: 'confirmed', priceCents: g.dropinPrice, createdAt: nowMs() });
  for (let i = 1; i <= 4; i++) s.enrollments.push({ id: 'e-s' + i, classId: 'g-club1', studentId: 'u-sample-' + i, learnerId: null, status: 'confirmed', priceCents: g.dropinPrice, createdAt: nowMs() });
  for (let i = 5; i <= 7; i++) s.enrollments.push({ id: 'e-s' + i, classId: 'g-teen8', studentId: 'u-sample-' + i, learnerId: null, status: 'confirmed', priceCents: g.coursePricePerClass * g.courseWeeks, createdAt: nowMs() });
  return s;
}

// ---------- house rules (mirror supabase/schema.sql)
const PAID = ['completed', 'no_show', 'charged'];
const zoneOfStudent = (s, b) => (s.users.find(u => u.id === b.studentId) || {}).timeZone || viewerZone();
function weekEnd(ms, tz) {
  if (CONFIG.rebookDays) return ms + CONFIG.rebookDays * D;
  const p = partsIn(new Date(ms), tz); const dow = addDays(p.y, p.m, p.d, 0).dow; const e = addDays(p.y, p.m, p.d, 8 - dow);
  return zonedToUtc(e.y, e.m, e.d, 0, 0, tz).getTime();
}
const tierOf = (s, id) => (s.teachers.find(t => t.id === id) || {}).tier;
const offers = (t, b) => b.kind === 'demo' || t.tier === 'founder' || t.lengths.includes(b.minutes);
function slotsOf(s, t, minutes, toMs) {
  return toMs <= nowMs() ? [] : openSlots({ rules: s.rules[t.id] || [], tz: t.timeZone, minutes, fromMs: nowMs(), toMs, busy: busyOf(s, t.id), minNoticeHours: CONFIG.minNoticeHours, stepMinutes: CONFIG.slotStepMinutes });
}
function deadline(s, b) {
  if (b.rebookBy) return b.rebookBy;
  const d = weekEnd(b.start, zoneOfStudent(s, b));
  const open = s.teachers.some(t => t.status === 'published' && t.tier === tierOf(s, b.teacherId) && offers(t, b) && slotsOf(s, t, b.minutes, d).length);
  return open ? d : d + 7 * D;
}
function returnCredit(s, b) {
  const c = b.creditId && s.credits.find(x => x.id === b.creditId);
  if (c) c.remaining += 1;
  else s.credits.push({ id: uid('c'), ownerId: b.studentId, teacherId: b.teacherId, productCode: b.productCode, minutes: b.minutes, total: 1, remaining: 1, createdAt: nowMs(), returned: true });
}
function addFee(s, b) {
  const cents = Math.round((b.teacherPayCents || 0) * CONFIG.feeBps / 10000);
  if (b.excused || cents <= 0 || s.charges.some(c => c.bookingId === b.id)) return;
  s.charges.push({ id: uid('f'), teacherId: b.teacherId, bookingId: b.id, cents, at: nowMs(), waived: false });
}
function settle(s) {
  let n = 0;
  for (const b of s.bookings) if (b.status === 'rebook' && b.rebookBy <= nowMs()) {
    if (b.cancelledBy === 'student') b.status = 'charged'; else { returnCredit(s, b); addFee(s, b); b.status = 'cancelled'; }
    n++;
  }
  if (n) save();
}
const agreed = (s, userId, kind) => s.agreements.some(a => a.userId === userId && a.kind === kind && a.version === CONFIG.agreementVersion);
const quarter = (day) => day.slice(0, 5) + Math.floor((Number(day.slice(5, 7)) - 1) / 3);
const dayIn = (ms, tz) => { const p = partsIn(new Date(ms), tz); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
const CONTENT = ['name', 'headline', 'country', 'languages', 'about', 'specialties', 'videoUrl', 'photo'];

const GROUP_LIVE = (c) => c.status === 'published' || c.status === 'pending';
function seatsTaken(s, classId) {
  const now = nowMs();
  return s.enrollments.filter(e => e.classId === classId && (e.status === 'confirmed' || (e.status === 'held' && e.holdUntil > now))).length;
}
function groupSessions(s, teacherId) {
  return s.classes.filter(c => c.teacherId === teacherId && GROUP_LIVE(c)).flatMap(c => c.starts.map(st => ({ start: st, end: st + c.minutes * 60000, classId: c.id })));
}
function groupPayFor(s, c) {
  const n = s.enrollments.filter(e => e.classId === c.id && (e.status === 'confirmed' || e.status === 'charged')).length;
  return CONFIG.groups.teacherPayPerClass + CONFIG.groups.teacherPayPerStudent * n;
}
function groupRowsForMonth(s, teacherId, month) {
  return s.classes.filter(c => c.teacherId === teacherId && c.status === 'published').flatMap(c => c.starts
    .filter(st => st + c.minutes * 60000 < nowMs() && monthOf(st) === month && !(c.off || []).includes(st))
    .map(st => ({ id: c.id + '-' + st, kind: 'group', title: c.title, start: st, minutes: c.minutes, teacherPayCents: groupPayFor(s, c) })));
}

function busyOf(s, teacherId, exceptId = null) {
  const now = nowMs();
  const b = s.bookings.filter(x => x.teacherId === teacherId && x.id !== exceptId &&
      (x.status === 'confirmed' || x.status === 'completed' || x.status === 'no_show' || (x.status === 'held' && x.holdUntil > now)))
    .map(x => ({ start: x.start, end: x.end }));
  const off = s.timeOff.filter(x => x.teacherId === teacherId).map(x => ({ start: x.start, end: x.end }));
  return b.concat(off, (s.classes ? groupSessions(s, teacherId) : []).map(x => ({ start: x.start, end: x.end })));
}

const pub = (t) => {
  const { meetLink, ...rest } = t;
  return rest;
};
function me() {
  const s = load();
  return s.users.find(u => u.id === s.session) || null;
}
function need(role) {
  const u = me();
  if (!u) fail('Please log in first.');
  if (role === 'admin' && u.role !== 'admin') fail('Only the school admin can do that.');
  if (role === 'teacher' && !u.teacherId) fail('This is for teachers.');
  return u;
}
function sessionView(u) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name, role: u.role, accountType: u.accountType || 'self', timeZone: u.timeZone, teacherId: u.teacherId || null };
}

export function createDemo() {
  return {
    mode: 'demo',
    async getSession() { return sessionView(me()); },

    // ---------- accounts
    async demoLogin(userId) { const s = load(); if (!s.users.find(u => u.id === userId)) fail('Unknown sample account.'); s.session = userId; save(); return sessionView(me()); },
    async resetDemo() { mem = seed(); save(); },
    async signUp({ name, email, password, accountType }) {
      const s = load();
      email = String(email || '').trim().toLowerCase();
      if (!name || !email || !password) fail('Please fill in every field.');
      if (password.length < 10) fail('Use a password of at least 10 characters.');
      if (s.users.some(u => u.email === email)) fail('That email already has an account. Log in instead.');
      const u = { id: uid('u'), email, password, name, role: 'student', accountType: accountType === 'parent' ? 'parent' : 'self', timeZone: viewerZone() };
      s.users.push(u); s.session = u.id; save();
      return sessionView(u);
    },
    async signIn({ email, password }) {
      const s = load();
      email = String(email || '').trim().toLowerCase();
      const u = s.users.find(x => x.email === email);
      if (!u || (u.password && u.password !== password)) fail('That email and password do not match.');
      s.session = u.id; save();
      return sessionView(u);
    },
    async signOut() { const s = load(); s.session = null; save(); },
    async resetPassword() { return true; },
    async updateMe(patch) {
      const s = load(); const u = need();
      const row = s.users.find(x => x.id === u.id);
      if (patch.name) row.name = String(patch.name).slice(0, 80);
      if (patch.timeZone) row.timeZone = patch.timeZone;
      if (patch.accountType) row.accountType = patch.accountType === 'parent' ? 'parent' : 'self';
      save(); return sessionView(row);
    },
    async redeemInvite({ code, name, email, password }) {
      const s = load();
      const inv = s.invites.find(i => i.code === String(code || '').trim().toUpperCase() && !i.usedBy);
      email = String(email || '').trim().toLowerCase();
      if (!inv || inv.email !== email || inv.expiresAt < nowMs()) fail('That access code is not valid for this email, has expired or has been used.');
      if (!password || password.length < 10) fail('Use a password of at least 10 characters.');
      if (s.users.some(u => u.email === email)) fail('That email already has an account.');
      const tid = uid('t');
      const slug = (name || 'teacher').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + tid.slice(-4);
      s.teachers.push({ id: tid, slug, name, headline: '', country: 'Philippines', languages: ['English'], about: '', specialties: ['Young learners'], videoUrl: '', photo: null,
        timeZone: 'Asia/Manila', tier: 'team', lengths: [25, 50], status: 'draft', color: '#1F8A9E', meetLink: '' });
      s.rules[tid] = [];
      const u = { id: uid('u'), email, password, name, role: 'teacher', teacherId: tid, timeZone: 'Asia/Manila' };
      s.users.push(u); inv.usedBy = u.id; s.session = u.id; save();
      return sessionView(u);
    },

    // ---------- public
    async listTeachers() { const s = load(); return s.teachers.filter(t => t.status === 'published').map(t => ({ ...pub(t), rules: s.rules[t.id] || [] })); },
    async getTeacher(slug) {
      const s = load(); const t = s.teachers.find(x => x.slug === slug);
      if (!t) return null;
      const u = me();
      const own = u && (u.teacherId === t.id || u.role === 'admin');
      if (t.status !== 'published' && !own) return null;
      return { ...pub(t), rules: s.rules[t.id] || [] };
    },
    async getBusy(teacherId) { return busyOf(load(), teacherId); },
    async demoUsed() {
      const u = me(); if (!u) return false;
      return load().bookings.some(b => b.studentId === u.id && b.kind === 'demo' && ['held', 'confirmed', 'completed', 'no_show', 'rebook', 'charged'].includes(b.status) && !(b.status === 'held' && b.holdUntil < nowMs()));
    },

    // ---------- learners (children on a parent account)
    async listLearners() { const u = need(); return load().learners.filter(l => l.ownerId === u.id); },
    async addLearner({ firstName, ageGroup, level }) {
      const s = load(); const u = need();
      if (!firstName) fail('Add a first name.');
      const l = { id: uid('l'), ownerId: u.id, firstName: String(firstName).slice(0, 40), ageGroup, level };
      s.learners.push(l); save(); return l;
    },
    async removeLearner(id) {
      const s = load(); const u = need();
      if (s.bookings.some(b => b.learnerId === id && b.status === 'confirmed' && b.start > nowMs())) fail('That learner has upcoming lessons. Cancel them first.');
      s.learners = s.learners.filter(l => !(l.id === id && l.ownerId === u.id)); save();
    },

    // ---------- packages and booking
    async listCredits() {
      const u = need(); const s = load();
      return s.credits.filter(c => c.ownerId === u.id).map(c => ({ ...c, teacherName: (s.teachers.find(t => t.id === c.teacherId) || {}).name }));
    },
    async createBooking({ teacherId, start, productCode, learnerId, recordOk }) {
      const s = load(); const u = need();
      if (!agreed(s, u.id, 'student')) fail('Sign the student agreement first.');
      const t = s.teachers.find(x => x.id === teacherId && x.status === 'published');
      if (!t) fail('That teacher is not available.');
      if (u.teacherId === teacherId) fail('You cannot book yourself.');
      const p = product(productCode);
      if (!p || p.tier !== t.tier || p.kind === 'package') fail('That lesson type is not offered by this teacher.');
      if (p.kind === 'lesson' && !t.lengths.includes(p.minutes)) fail('That lesson length is not offered by this teacher.');
      if (learnerId && !s.learners.some(l => l.id === learnerId && l.ownerId === u.id)) fail('Choose one of your learners.');
      start = new Date(start).getTime();
      const open = isOpen({ rules: s.rules[t.id] || [], tz: t.timeZone, minutes: p.minutes, busy: busyOf(s, t.id), minNoticeHours: CONFIG.minNoticeHours, stepMinutes: CONFIG.slotStepMinutes }, start);
      if (!open) fail('That time was just taken or is no longer open. Please pick another.');
      const credit = s.credits.find(c => { const k = (product(c.productCode) || {}).kind; return c.ownerId === u.id && c.teacherId === t.id && c.minutes === p.minutes && c.remaining > 0 && (p.kind === 'lesson' ? ['lesson', 'package'].includes(k) : k === p.kind); }) || null;
      if (p.kind === 'makeup' && !credit) fail('You do not have a free lesson with this teacher.');
      if (p.kind === 'demo' && !credit && await this.demoUsed()) fail('The demo lesson is one per student.');
      const b = { id: uid('b'), teacherId: t.id, studentId: u.id, learnerId: learnerId || null, start, end: start + p.minutes * 60000, minutes: p.minutes, kind: p.kind === 'demo' ? 'demo' : 'lesson',
        productCode: p.code, status: credit ? 'confirmed' : 'held', holdUntil: credit ? null : nowMs() + CONFIG.holdMinutes * 60000,
        priceCents: credit ? Math.round(product(credit.productCode).price / product(credit.productCode).lessons) : p.price, teacherPayCents: p.teacherPay,
        paidBy: credit ? 'credit' : null, creditId: credit ? credit.id : null, recordOk: !!recordOk, createdAt: nowMs() };
      if (credit) credit.remaining -= 1;
      s.bookings.push(b); save();
      return { booking: b, needsPayment: !credit, amountCents: credit ? 0 : p.price };
    },
    // Sample mode stands in for PayPal: the page calls this when the pretend payment button is pressed.
    async payBooking(bookingId) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === bookingId && x.studentId === u.id);
      if (!b) fail('Booking not found.');
      if (b.status !== 'held' || b.holdUntil < nowMs()) fail('This hold expired. Please pick the time again.');
      const o = { id: uid('o'), buyerId: u.id, productCode: b.productCode, teacherId: b.teacherId, amount: b.priceCents, status: 'paid', createdAt: nowMs(), bookingId: b.id };
      s.orders.push(o); b.status = 'confirmed'; b.paidBy = 'order'; b.holdUntil = null; save();
      return b;
    },
    async buyPackage({ teacherId, productCode }) {
      const s = load(); const u = need();
      const p = product(productCode); const t = s.teachers.find(x => x.id === teacherId);
      if (!p || p.kind !== 'package' || !t || t.tier !== p.tier) fail('That package is not offered by this teacher.');
      const o = { id: uid('o'), buyerId: u.id, productCode, teacherId, amount: p.price, status: 'paid', createdAt: nowMs() };
      const c = { id: uid('c'), ownerId: u.id, teacherId, productCode, minutes: p.minutes, total: p.lessons, remaining: p.lessons, createdAt: nowMs(), orderId: o.id };
      s.orders.push(o); s.credits.push(c); save();
      return c;
    },
    // Stands in for the PayPal buttons in sample mode.
    async renderPayment(container, payload, onDone, onError) {
      const st = load();
      const amount = payload.bookingId ? (st.bookings.find(b => b.id === payload.bookingId) || {}).priceCents
        : payload.enrollmentId ? (st.enrollments.find(e => e.id === payload.enrollmentId) || {}).priceCents : (product(payload.productCode) || {}).price;
      container.innerHTML = `<button type="button" class="pp-fake"><span>Pay</span><b>Pal</b></button><p class="mini">Sample mode: no money moves. In the live site real PayPal buttons appear here (PayPal balance, card or Venmo).</p>`;
      container.querySelector('.pp-fake').addEventListener('click', async () => {
        try {
          if (payload.bookingId) await this.payBooking(payload.bookingId);
          else if (payload.enrollmentId) await this.payEnrollment(payload.enrollmentId);
          else await this.buyPackage(payload);
          onDone(payload.productCode ? 'credits' : 'confirmed', amount);
        } catch (e) { onError && onError(e.userMessage || e.message); }
      });
    },
    async uploadPhoto(blob) {
      return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Could not read the photo.')); r.readAsDataURL(blob); });
    },
    async updatePassword() { return true; },
    async myLessons() {
      const s = load(); const u = need(); settle(s);
      const mine = s.bookings.filter(b => (b.studentId === u.id || (u.teacherId && b.teacherId === u.teacherId)) && b.status !== 'expired' && b.status !== 'moved' && !(b.status === 'held' && b.holdUntil < nowMs()));
      return mine.map(b => {
        const t = s.teachers.find(x => x.id === b.teacherId) || {};
        const st = s.users.find(x => x.id === b.studentId) || {};
        const l = s.learners.find(x => x.id === b.learnerId);
        const asTeacher = u.teacherId === b.teacherId;
        return { ...b, teacherName: t.name, teacherSlug: t.slug, teacherZone: t.timeZone, studentName: st.name, learnerName: l ? l.firstName : null,
          learnerInfo: l ? `${l.ageGroup}, ${l.level}` : null, role: asTeacher ? 'teacher' : 'student',
          meetLink: b.status === 'confirmed' ? (t.meetLink || null) : null, hasReport: !!(s.reports && s.reports[b.id]), recordOk: !!b.recordOk, moves: b.moves || 0,
          feeCents: asTeacher ? (s.charges.find(c => c.bookingId === b.id && !c.waived) || {}).cents || 0 : 0, issue: (({ status, reply } = {}) => status ? { status, reply } : null)(s.issues.find(i => i.bookingId === b.id && i.openedBy === u.id)) };
      }).sort((a, b) => a.start - b.start);
    },
    async rebookInfo(id) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === id && (x.studentId === u.id || x.teacherId === u.teacherId)); if (!b) fail('Not your lesson.');
      const by = deadline(s, b);
      const teachers = s.teachers.filter(t => t.status === 'published' && t.tier === tierOf(s, b.teacherId) && t.id !== u.teacherId && offers(t, b))
        .map(t => ({ id: t.id, name: t.name, slots: slotsOf(s, t, b.minutes, by).map(x => x.getTime()).filter(x => x !== b.start || t.id !== b.teacherId) }))
        .sort((a, c) => (c.id === b.teacherId) - (a.id === b.teacherId));
      return { by, teachers };
    },
    async cancelBooking(id) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === id);
      if (!b) fail('Lesson not found.');
      const isStudent = b.studentId === u.id, isTeacher = u.teacherId === b.teacherId;
      if (!isStudent && !isTeacher && u.role !== 'admin') fail('Not your lesson.');
      if (b.status === 'held') { b.status = 'cancelled'; save(); return b; }
      if (b.status !== 'confirmed') fail('This lesson cannot be canceled.');
      if (b.start <= nowMs()) fail('This lesson has already started.');
      const late = b.start - nowMs() < CONFIG.cancelNoticeHours * H;
      if (isStudent) {
        b.cancelledBy = 'student';
        if (late || (b.moves || 0) >= CONFIG.movesPerLesson) b.status = 'charged'; else { b.rebookBy = deadline(s, b); b.status = 'rebook'; }
      } else if (isTeacher) { b.cancelledBy = 'teacher'; b.rebookBy = deadline(s, b); b.status = 'rebook'; if (late) addFee(s, b); }
      else { b.cancelledBy = 'school'; b.excused = true; b.status = 'rebook'; b.rebookBy = b.start + CONFIG.sickRebookDays * D; }
      save(); return b;
    },
    async moveBooking(id, start, teacherId) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === id && x.studentId === u.id); if (!b) fail('Not your lesson.');
      if (b.status === 'confirmed') {
        if (b.start - nowMs() < CONFIG.cancelNoticeHours * H) fail(`Lessons can be moved up to ${CONFIG.cancelNoticeHours} hours before they start.`);
        if ((b.moves || 0) >= CONFIG.movesPerLesson) fail('This lesson has already been moved once.');
      } else if (b.status !== 'rebook' || b.rebookBy <= nowMs()) fail('This lesson can no longer be moved.');
      const { teachers } = await this.rebookInfo(id); const t = teachers.find(x => x.id === (teacherId || b.teacherId));
      if (!t || !t.slots.includes(start)) fail('That time was just taken or is no longer open. Please pick another.');
      const n = { ...b, id: uid('b'), teacherId: t.id, start, end: start + b.minutes * 60000, status: 'confirmed', movedFrom: b.id, moves: (b.moves || 0) + (b.cancelledBy && b.cancelledBy !== 'student' ? 0 : 1),
        cancelledBy: null, rebookBy: null, excused: false, createdAt: nowMs() };
      b.status = 'moved'; s.bookings.push(n); save(); return n;
    },
    async takeLessonBack(id) {
      const s = load(); const u = need(); const b = s.bookings.find(x => x.id === id && x.studentId === u.id);
      if (!b || b.status !== 'rebook' || b.cancelledBy === 'student') fail('This lesson cannot be returned.');
      returnCredit(s, b); addFee(s, b); b.status = 'cancelled'; save();
    },
    async joinLesson(id) {
      const s = load(); const u = need(); const b = s.bookings.find(x => x.id === id); if (!b || nowMs() < b.start - 15 * 60000 || nowMs() > b.end) return;
      if (b.teacherId === u.teacherId) b.teacherJoined = b.teacherJoined || nowMs(); else if (b.studentId === u.id) b.studentJoined = b.studentJoined || nowMs();
      save();
    },
    async sickDaysLeft() { const u = need('teacher'); const s = load(); const q = quarter(dayIn(nowMs(), 'Asia/Manila')); return Math.max(0, CONFIG.sickDays - s.sickDays.filter(x => x.teacherId === u.teacherId && quarter(x.day) === q).length); },
    async takeSickDay(day) {
      const s = load(); const u = need('teacher'); const t = s.teachers.find(x => x.id === u.teacherId);
      if (![dayIn(nowMs(), t.timeZone), dayIn(nowMs() + D, t.timeZone)].includes(day)) fail('A sick day is for today or tomorrow.');
      if (s.sickDays.some(x => x.teacherId === t.id && x.day === day)) fail('That day is already a sick day.');
      if (s.sickDays.filter(x => x.teacherId === t.id && quarter(x.day) === quarter(day)).length >= CONFIG.sickDays) fail('You have used your sick days for these three months. Message the school.');
      s.sickDays.push({ teacherId: t.id, day }); let n = 0;
      for (const b of s.bookings) if (b.teacherId === t.id && b.status === 'confirmed' && b.start > nowMs() && dayIn(b.start, t.timeZone) === day) { b.status = 'rebook'; b.cancelledBy = 'teacher'; b.excused = true; b.rebookBy = b.start + CONFIG.sickRebookDays * D; n++; }
      for (const c of s.classes) if (c.teacherId === t.id && c.status === 'published') c.off = (c.off || []).concat(c.starts.filter(x => x > nowMs() && dayIn(x, t.timeZone) === day));
      const [y, m, d] = day.split('-').map(Number), e = addDays(y, m, d, 1);
      s.timeOff.push({ id: uid('off'), teacherId: t.id, start: zonedToUtc(y, m, d, 0, 0, t.timeZone).getTime(), end: zonedToUtc(e.y, e.m, e.d, 0, 0, t.timeZone).getTime(), note: 'Sick day' });
      save(); return n;
    },
    async reportIssue(id, kind, note) {
      const s = load(); const u = need(); const b = s.bookings.find(x => x.id === id); if (!b) fail('Not your lesson.');
      const side = b.studentId === u.id ? 'student' : b.teacherId === u.teacherId ? 'teacher' : fail('Not your lesson.');
      if (kind === 'teacher_missed' && nowMs() < b.start + CONFIG.lateMinutes * 60000) fail(`Wait ${CONFIG.lateMinutes} minutes after the start time, then report it.`);
      if (nowMs() > Math.max(b.end, b.rebookBy || 0) + CONFIG.issueHours * H) fail(`Reports close ${CONFIG.issueHours} hours after the lesson.`);
      if (s.issues.some(i => i.bookingId === id && i.side === side)) fail('You already sent a report about this lesson.');
      s.issues.push({ id: uid('i'), bookingId: id, openedBy: u.id, side, kind, note: String(note || '').slice(0, 1000), status: 'open', reply: '', at: nowMs() }); save();
    },
    async adminIssues() {
      need('admin'); const s = load();
      return s.issues.map(i => { const b = s.bookings.find(x => x.id === i.bookingId); const l = s.learners.find(x => x.id === b.learnerId);
        return { ...i, start: b.start, minutes: b.minutes, bookingKind: b.kind, bookingStatus: b.status, teacherName: s.teachers.find(t => t.id === b.teacherId).name, studentName: (s.users.find(x => x.id === b.studentId) || {}).name, learnerName: l ? l.firstName : null,
          teacherJoined: b.teacherJoined || null, studentJoined: b.studentJoined || null, feeCents: (s.charges.find(c => c.bookingId === b.id && !c.waived) || {}).cents || 0 }; }).sort((a, b) => (b.status === 'open') - (a.status === 'open') || b.at - a.at);
    },
    async decideIssue(id, uphold, reply) {
      need('admin'); const s = load(); const i = s.issues.find(x => x.id === id && x.status === 'open'); if (!i) fail('That report is already closed.');
      const b = s.bookings.find(x => x.id === i.bookingId);
      if (uphold && i.side === 'student') {
        const used = ['confirmed', 'completed', 'no_show', 'charged'].includes(b.status); if (used) returnCredit(s, b);
        if (i.kind === 'teacher_missed') { b.status = 'teacher_missed'; s.credits.push({ id: uid('c'), ownerId: b.studentId, teacherId: b.teacherId, productCode: tierOf(s, b.teacherId) + '_free25', minutes: 25, total: 1, remaining: 1, createdAt: nowMs() }); }
        else if (used) b.status = 'cancelled';
      } else if (uphold) { b.excused = true; s.charges.filter(c => c.bookingId === b.id).forEach(c => { c.waived = true; }); }
      i.status = uphold ? 'upheld' : 'declined'; i.reply = String(reply || '').slice(0, 1000); save();
    },
    async adminDecideChanges(teacherId, approve, videoUrl) {
      need('admin'); const s = load(); const c = s.changes[teacherId]; if (!c) fail('Nothing is waiting for this teacher.');
      const t = s.teachers.find(x => x.id === teacherId); if (approve) { Object.assign(t, c.patch); if (videoUrl) t.videoUrl = videoUrl; }
      delete s.changes[teacherId]; save();
    },
    async hasAgreed(kind) { const u = me(); return !!u && agreed(load(), u.id, kind); },
    async signAgreement(kind, name) {
      const s = load(); const u = need(); if (String(name || '').trim().length < 3) fail('Type your full name to sign.');
      if (!agreed(s, u.id, kind)) s.agreements.push({ userId: u.id, kind, version: CONFIG.agreementVersion, name: String(name).trim().slice(0, 120), at: nowMs() }); save();
    },
    async myAgreement(kind) { const u = need(); const a = load().agreements.filter(x => x.userId === u.id && x.kind === kind).pop(); return a ? { name: a.name, at: a.at, version: a.version } : null; },
    async markLesson(id, status) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === id);
      if (!b || (u.teacherId !== b.teacherId && u.role !== 'admin')) fail('Not your lesson.');
      if (!['completed', 'no_show'].includes(status)) fail('Unknown status.');
      if (!['confirmed', 'completed', 'no_show'].includes(b.status)) fail('Only confirmed lessons can be marked.');
      if (b.start > nowMs()) fail('You can mark a lesson after it starts.');
      if (status === 'no_show' && nowMs() < b.start + CONFIG.lateMinutes * 60000) fail(`Wait ${CONFIG.lateMinutes} minutes before marking a student absent.`);
      b.status = status; save(); return b;
    },

    // ---------- teacher self service
    async getMyTeacher() {
      const u = need('teacher'); const s = load();
      const t = s.teachers.find(x => x.id === u.teacherId);
      const ch = s.changes[t.id];
      return { ...t, ...(ch ? ch.patch : {}), waiting: !!ch, rules: s.rules[t.id] || [], timeOff: s.timeOff.filter(x => x.teacherId === t.id) };
    },
    async saveMyTeacher(patch) {
      const u = need('teacher'); const s = load();
      const t = s.teachers.find(x => x.id === u.teacherId);
      const allowed = ['name', 'headline', 'country', 'languages', 'about', 'specialties', 'videoUrl', 'photo', 'timeZone', 'meetLink', 'lengths'];
      // A live profile never changes in public until Alex approves it.
      if (t.status === 'published' && u.role !== 'admin') {
        const ch = {}; for (const k of CONTENT) if (k in patch && JSON.stringify(patch[k] || '') !== JSON.stringify(t[k] || '')) ch[k] = patch[k];
        if (CONTENT.some(k => k in patch)) { if (Object.keys(ch).length) s.changes[t.id] = { patch: ch, at: nowMs() }; else delete s.changes[t.id]; }
        patch = Object.fromEntries(Object.entries(patch).filter(([k]) => !CONTENT.includes(k)));
      }
      for (const k of allowed) if (k in patch) t[k] = patch[k];
      if (t.tier === 'founder') t.lengths = [50];
      t.lengths = (t.lengths || []).filter(m => [25, 50].includes(m));
      if (t.status === 'hidden') t.status = 'draft';
      save(); return t;
    },
    async submitForReview() {
      const u = need('teacher'); const s = load();
      const t = s.teachers.find(x => x.id === u.teacherId);
      const missing = [];
      if (!t.headline) missing.push('a headline'); if (!t.about || t.about.length < 120) missing.push('a write-up of at least 120 characters');
      if (!t.videoUrl) missing.push('an introduction video link'); if (!(s.rules[t.id] || []).length) missing.push('some weekly availability');
      if (!t.meetLink) missing.push('your Google Meet link');
      if (missing.length) fail('Before review, add ' + missing.join(', ') + '.');
      if (!agreed(s, u.id, 'teacher')) fail('Sign the teacher agreement first.');
      if (t.status !== 'published') t.status = 'pending';
      save(); return t;
    },
    async saveMyRules(rules) {
      const u = need('teacher'); const s = load();
      s.rules[u.teacherId] = rules.filter(r => r.dow >= 1 && r.dow <= 7 && r.start < r.end).map(r => ({ dow: r.dow, start: r.start, end: r.end }));
      save(); return s.rules[u.teacherId];
    },
    async addTimeOff({ start, end, note }) {
      const u = need('teacher'); const s = load();
      start = new Date(start).getTime(); end = new Date(end).getTime();
      if (!(end > start)) fail('The end must be after the start.');
      const row = { id: uid('off'), teacherId: u.teacherId, start, end, note: String(note || '').slice(0, 80) };
      s.timeOff.push(row); save(); return row;
    },
    async removeTimeOff(id) { const u = need('teacher'); const s = load(); s.timeOff = s.timeOff.filter(x => !(x.id === id && x.teacherId === u.teacherId)); save(); },
    async myEarnings(month) {
      const u = need('teacher'); const s = load();
      settle(s);
      const rows = s.bookings.filter(b => b.teacherId === u.teacherId && PAID.includes(b.status) && b.end < nowMs() && monthOf(b.start) === month)
        .concat(groupRowsForMonth(s, u.teacherId, month)).sort((a, b) => a.start - b.start);
      const paid = s.payouts.find(p => p.teacherId === u.teacherId && p.month === month);
      const fees = s.charges.filter(c => c.teacherId === u.teacherId && !c.waived && monthOf(c.at) === month).map(c => ({ ...c, start: s.bookings.find(b => b.id === c.bookingId).start }));
      return { rows, fees, totalCents: Math.max(0, rows.reduce((a, b) => a + (b.teacherPayCents || 0), 0) - fees.reduce((a, f) => a + f.cents, 0)), paidAt: paid ? paid.paidAt : null };
    },

    // ---------- admin
    async adminTeachers() { need('admin'); const s = load(); return s.teachers.map(t => { const u = s.users.find(x => x.teacherId === t.id); return { ...t, ruleCount: (s.rules[t.id] || []).length, changes: s.changes[t.id] ? s.changes[t.id].patch : null, signed: t.sample || (u && agreed(s, u.id, 'teacher')) }; }); },
    async adminSetStatus(teacherId, status) {
      need('admin'); const s = load();
      if (!['draft', 'pending', 'published', 'hidden'].includes(status)) fail('Unknown status.');
      const t = s.teachers.find(x => x.id === teacherId); if (!t) fail('Teacher not found.');
      t.status = status; save(); return t;
    },
    async adminInvite(email, lastName) {
      need('admin'); const s = load();
      email = String(email || '').trim().toLowerCase(); const ln = String(lastName || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 12);
      if (!/^[^@ ]+@[^@ ]+\.[^@ ]+$/.test(email) || !ln) fail("Enter the teacher's last name and email.");
      const code = ln + '-' + [...Array(6)].map(() => '0123456789ABCDEF'[Math.floor(Math.random() * 16)]).join('');
      const inv = { code, email, createdAt: nowMs(), expiresAt: nowMs() + CONFIG.inviteDays * D, usedBy: null };
      s.invites.push(inv); save(); return inv;
    },
    async adminInvites() { need('admin'); return load().invites.slice().reverse(); },
    async adminBookings() {
      need('admin'); const s = load(); settle(s);
      return s.bookings.filter(b => b.status !== 'expired' && b.status !== 'moved' && !(b.status === 'held' && b.holdUntil < nowMs())).map(b => {
        const t = s.teachers.find(x => x.id === b.teacherId) || {}; const st = s.users.find(x => x.id === b.studentId) || {}; const l = s.learners.find(x => x.id === b.learnerId);
        return { ...b, teacherName: t.name, studentName: st.name, studentEmail: st.email, learnerName: l ? l.firstName : null };
      }).sort((a, b) => a.start - b.start);
    },
    async adminPayouts(month) {
      need('admin'); const s = load(); settle(s);
      return s.teachers.filter(t => t.tier !== 'founder').map(t => {
        const rows = s.bookings.filter(b => b.teacherId === t.id && PAID.includes(b.status) && b.end < nowMs() && monthOf(b.start) === month).concat(groupRowsForMonth(s, t.id, month));
        const p = s.payouts.find(x => x.teacherId === t.id && x.month === month);
        const feesCents = s.charges.filter(c => c.teacherId === t.id && !c.waived && monthOf(c.at) === month).reduce((a, c) => a + c.cents, 0);
        return { teacherId: t.id, name: t.name, lessons: rows.length, feesCents, minutes: rows.reduce((a, b) => a + b.minutes, 0),
          amountCents: Math.max(0, rows.reduce((a, b) => a + (b.teacherPayCents || 0), 0) - feesCents), paidAt: p ? p.paidAt : null };
      }).filter(r => r.lessons > 0 || r.feesCents || r.paidAt);
    },
    // ---------- lesson reports (one-to-one lessons)
    async getReport(bookingId) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === bookingId);
      if (!b || !(b.studentId === u.id || u.teacherId === b.teacherId || u.role === 'admin')) fail('Report not found.');
      return s.reports[bookingId] || null;
    },
    async saveReport(bookingId, r) {
      const s = load(); const u = need();
      const b = s.bookings.find(x => x.id === bookingId);
      if (!b || !(u.teacherId === b.teacherId || u.role === 'admin')) fail('Not your lesson.');
      if (b.start > nowMs()) fail('Write the report after the lesson.');
      const pct = Math.max(0, Math.min(100, Math.round(Number(r.speakingPct) || 0)));
      s.reports[bookingId] = { grammar: String(r.grammar || '').slice(0, 3000), pronunciation: String(r.pronunciation || '').slice(0, 3000), speakingPct: pct,
        nextFocus: String(r.nextFocus || '').slice(0, 600), createdAt: nowMs() };
      save(); return s.reports[bookingId];
    },

    // ---------- group classes
    async listClasses() {
      const s = load(); const now = nowMs();
      return s.classes.filter(c => c.status === 'published' && c.starts[c.starts.length - 1] > now).map(c => {
        const t = s.teachers.find(x => x.id === c.teacherId) || {};
        return { ...c, teacherName: t.name, teacherSlug: t.slug, teacherColor: t.color, teacherPhoto: t.photo, seatsLeft: Math.max(0, c.capacity - seatsTaken(s, c.id)) };
      }).sort((a, b) => a.starts[0] - b.starts[0]);
    },
    async enrollClass({ classId, learnerId }) {
      const s = load(); const u = need();
      if (!agreed(s, u.id, 'student')) fail('Sign the student agreement first.');
      const c = s.classes.find(x => x.id === classId && x.status === 'published');
      if (!c) fail('That class is not open for booking.');
      if (c.starts[0] < nowMs() + CONFIG.minNoticeHours * H) fail(`Classes can be joined up to ${CONFIG.minNoticeHours} hours before the first class.`);
      if (learnerId && !s.learners.some(l => l.id === learnerId && l.ownerId === u.id)) fail('Choose one of your learners.');
      if (s.enrollments.some(e => e.classId === c.id && e.studentId === u.id && (e.learnerId || null) === (learnerId || null) && ['held', 'confirmed'].includes(e.status) && !(e.status === 'held' && e.holdUntil < nowMs())))
        fail('Already booked into this class.');
      if (seatsTaken(s, c.id) >= c.capacity) fail('This class is full.');
      const e = { id: uid('e'), classId: c.id, studentId: u.id, learnerId: learnerId || null, status: 'held', holdUntil: nowMs() + CONFIG.holdMinutes * 60000, priceCents: c.priceCents, createdAt: nowMs() };
      s.enrollments.push(e); save();
      return { enrollment: e, needsPayment: true, amountCents: c.priceCents };
    },
    async payEnrollment(id) {
      const s = load(); const u = need();
      const e = s.enrollments.find(x => x.id === id && x.studentId === u.id);
      if (!e || e.status !== 'held' || e.holdUntil < nowMs()) fail('This hold expired. Please book the class again.');
      e.status = 'confirmed'; e.holdUntil = null;
      s.orders.push({ id: uid('o'), buyerId: u.id, productCode: 'group', classId: e.classId, amount: e.priceCents, status: 'paid', createdAt: nowMs() });
      save(); return e;
    },
    async cancelEnrollment(id) {
      const s = load(); const u = need();
      const e = s.enrollments.find(x => x.id === id && x.studentId === u.id);
      if (!e) fail('Booking not found.');
      e.status = e.status === 'confirmed' ? 'charged' : 'cancelled'; save(); return e;
    },
    // Drop-in classes this student could move to: same week, same price, seats left.
    async moveClassOptions(id) {
      const s = load(); const u = need();
      const e = s.enrollments.find(x => x.id === id && x.studentId === u.id && x.status === 'confirmed'); if (!e) return [];
      const c0 = s.classes.find(x => x.id === e.classId); if (c0.kind !== 'dropin' || c0.starts[0] - nowMs() < CONFIG.cancelNoticeHours * H) return [];
      const lim = weekEnd(c0.starts[0], u.timeZone || viewerZone());
      return s.classes.filter(c => c.id !== c0.id && c.kind === 'dropin' && c.status === 'published' && c.priceCents === e.priceCents && c.starts[0] < lim && c.starts[0] - nowMs() >= CONFIG.minNoticeHours * H && seatsTaken(s, c.id) < c.capacity
        && !s.enrollments.some(x => x.classId === c.id && x.studentId === u.id && x.learnerId === e.learnerId && x.status === 'confirmed')).map(c => ({ id: c.id, title: c.title, start: c.starts[0] }));
    },
    async moveEnrollment(id, classId) {
      const s = load(); const u = need();
      if (!(await this.moveClassOptions(id)).some(c => c.id === classId)) fail('You can move to another drop-in class in the same week at the same price.');
      const e = s.enrollments.find(x => x.id === id); e.status = 'moved';
      s.enrollments.push({ ...e, id: uid('e'), classId, status: 'confirmed', createdAt: nowMs() }); save();
    },
    async myGroupSessions() {
      const s = load(); const u = need();
      const out = [];
      for (const e of s.enrollments.filter(x => x.studentId === u.id && x.status === 'confirmed')) {
        const c = s.classes.find(x => x.id === e.classId); if (!c) continue;
        const t = s.teachers.find(x => x.id === c.teacherId) || {}; const l = s.learners.find(x => x.id === e.learnerId);
        out.push({ enrollmentId: e.id, classId: c.id, title: c.title, kind: c.kind, teacherName: t.name, teacherSlug: t.slug, learnerName: l ? l.firstName : null,
          status: c.status, starts: c.starts, minutes: c.minutes, meetLink: c.status === 'published' ? (t.meetLink || null) : null, canCancel: c.starts[0] - nowMs() >= CONFIG.cancelNoticeHours * H });
      }
      return out;
    },
    async myTeachingClasses() {
      const s = load(); const u = need('teacher');
      return s.classes.filter(c => c.teacherId === u.teacherId).map(c => ({ ...c, roster: s.enrollments.filter(e => e.classId === c.id && e.status === 'confirmed').map(e => {
        const l = s.learners.find(x => x.id === e.learnerId); const st = s.users.find(x => x.id === e.studentId);
        return l ? `${l.firstName} (${l.ageGroup}, ${l.level})` : (st ? st.name : 'Sample student'); }) }));
    },
    async createClass({ kind, title, about, audience, level, firstStart, weeks }) {
      const s = load(); const u = need('teacher');
      const t = s.teachers.find(x => x.id === u.teacherId); const g = CONFIG.groups;
      if (!title || title.length < 4) fail('Give the class a title.');
      if (!(firstStart > nowMs() + 24 * H)) fail('The first class must be at least 24 hours from now.');
      const n = kind === 'course' ? Math.max(2, Math.min(16, Number(weeks) || g.courseWeeks)) : 1;
      const p0 = partsIn(new Date(firstStart), t.timeZone);
      const starts = [...Array(n)].map((_, i) => { const d = addDays(p0.y, p0.m, p0.d, i * 7); return zonedToUtc(d.y, d.m, d.d, p0.h, p0.mi, t.timeZone).getTime(); });
      const busy = busyOf(s, t.id);
      const clash = starts.find(st => busy.some(b => st < b.end && st + g.minutes * 60000 > b.start));
      if (clash) fail('One of those class times overlaps a lesson, time off or another class.');
      const c = { id: uid('g'), teacherId: t.id, kind: kind === 'course' ? 'course' : 'dropin', title: String(title).slice(0, 80), about: String(about || '').slice(0, 1200),
        audience, level, minutes: g.minutes, starts, capacity: g.maxStudents, priceCents: kind === 'course' ? g.coursePricePerClass * n : g.dropinPrice, status: 'pending', createdAt: nowMs() };
      s.classes.push(c); save(); return c;
    },
    async cancelClass(classId) {
      const s = load(); const u = need();
      const c = s.classes.find(x => x.id === classId);
      if (!c || !(u.teacherId === c.teacherId || u.role === 'admin')) fail('Not your class.');
      c.status = 'cancelled';
      s.enrollments.filter(e => e.classId === c.id && e.status === 'confirmed').forEach(e => { e.status = 'refunded'; });
      save(); return c;
    },
    async adminClasses() {
      need('admin'); const s = load();
      return s.classes.map(c => ({ ...c, teacherName: (s.teachers.find(t => t.id === c.teacherId) || {}).name, seatsTaken: seatsTaken(s, c.id) }))
        .sort((a, b) => (b.status === 'pending') - (a.status === 'pending') || a.starts[0] - b.starts[0]);
    },
    async adminSetClassStatus(classId, status) {
      need('admin'); const s = load();
      if (!['pending', 'published', 'cancelled'].includes(status)) fail('Unknown status.');
      if (status === 'cancelled') return this.cancelClass(classId);
      const c = s.classes.find(x => x.id === classId); if (!c) fail('Class not found.');
      c.status = status; save(); return c;
    },

    async adminMarkPaid(teacherId, month, amountCents) {
      need('admin'); const s = load();
      s.payouts = s.payouts.filter(p => !(p.teacherId === teacherId && p.month === month));
      s.payouts.push({ teacherId, month, amountCents, paidAt: nowMs() }); save();
    },
  };
}

export function monthOf(ms) {
  const p = partsIn(new Date(ms), 'Asia/Manila');
  return `${p.y}-${String(p.m).padStart(2, '0')}`;
}
