// Real backend: Supabase (accounts, database, file storage) plus the PayPal server function.
// Same functions as store-demo.js, so pages never need to know which one is running.
import { CONFIG, product } from './config.js';
import { viewerZone, zonedToUtc, openSlots, partsIn, addDays } from './tz.js';

let sb = null;
async function client() {
  if (sb) return sb;
  const { createClient } = await import(CONFIG.supabaseJs);
  sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return sb;
}
function fail(msg) { const e = new Error(msg); e.userMessage = msg; throw e; }
function check({ data, error }) {
  if (error) fail(error.message && !/JWT|permission|violates|relation|column/i.test(error.message) ? error.message : 'Something went wrong. Please try again.');
  return data;
}
async function uid() { const c = await client(); const { data } = await c.auth.getUser(); return data.user ? data.user.id : null; }

const TEACHER_COLS = 'id,slug,display_name,headline,country,languages,about,specialties,video_url,photo_url,time_zone,tier,lesson_lengths,status,color,updated_at';
const mapTeacher = (t) => t && ({
  id: t.id, slug: t.slug, name: t.display_name, headline: t.headline, country: t.country, languages: t.languages || [], about: t.about,
  specialties: t.specialties || [], videoUrl: t.video_url, photo: t.photo_url || null, timeZone: t.time_zone, tier: t.tier,
  lengths: t.lesson_lengths || [], status: t.status, color: t.color, founder: t.tier === 'founder', updatedAt: t.updated_at,
});
const mapClass = (r) => ({ id: r.id, teacherId: r.teacher_id, teacherName: r.teacher_name, teacherSlug: r.teacher_slug, teacherColor: r.teacher_color, teacherPhoto: r.teacher_photo || null,
  kind: r.kind, title: r.title, about: r.about, audience: r.audience, level: r.level, minutes: r.minutes, capacity: r.capacity, priceCents: r.price_cents,
  starts: (r.starts || []).map(v => new Date(v).getTime()), seatsLeft: r.seats_left });
const mapRule = (r) => ({ dow: r.dow, start: String(r.start_time).slice(0, 5), end: String(r.end_time).slice(0, 5) === '24:00' ? '24:00' : String(r.end_time).slice(0, 5) });
const ms = (v) => (v ? new Date(v).getTime() : null);
const mapBooking = (b) => ({
  id: b.id, teacherId: b.teacher_id, studentId: b.student_id, learnerId: b.learner_id, start: ms(b.starts_at), end: ms(b.ends_at), minutes: b.minutes,
  kind: b.kind, productCode: b.product_code, status: b.status, holdUntil: ms(b.hold_until), priceCents: b.price_cents, teacherPayCents: b.teacher_pay_cents, paidBy: b.paid_by,
  cancelledBy: b.cancelled_by || null, rebookBy: ms(b.rebook_by), excused: !!b.excused, moves: b.moves || 0,
});

function monthRange(month) {
  const [y, m] = month.split('-').map(Number);
  const tz = 'Asia/Manila';
  const from = zonedToUtc(y, m, 1, 0, 0, tz);
  const to = m === 12 ? zonedToUtc(y + 1, 1, 1, 0, 0, tz) : zonedToUtc(y, m + 1, 1, 0, 0, tz);
  return [from.toISOString(), to.toISOString()];
}

let paypalLoading = null;
function loadPayPal() {
  if (window.paypal) return Promise.resolve(window.paypal);
  if (!paypalLoading) paypalLoading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(CONFIG.paypalClientId)}&currency=USD&intent=capture`;
    s.onload = () => res(window.paypal); s.onerror = () => rej(new Error('PayPal could not load.'));
    document.head.appendChild(s);
  });
  return paypalLoading;
}

export function createLive() {
  return {
    mode: 'live',
    async getSession() {
      const c = await client();
      const { data } = await c.auth.getSession();
      const u = data.session && data.session.user;
      if (!u) return null;
      const { data: p } = await c.from('profiles').select('*').eq('id', u.id).maybeSingle();
      const { data: t } = await c.from('teachers').select('id').eq('id', u.id).maybeSingle();
      return { id: u.id, email: u.email, name: p ? p.full_name : '', role: p ? p.role : 'student', accountType: p ? p.account_type : 'self',
        timeZone: p ? p.time_zone : viewerZone(), teacherId: t ? t.id : null };
    },
    async signUp({ name, email, password, accountType, captchaToken }) {
      const c = await client();
      if (!password || password.length < 10) fail('Use a password of at least 10 characters.');
      const { data, error } = await c.auth.signUp({ email, password, options: {
        captchaToken, emailRedirectTo: CONFIG.netUrl + 'account.html',
        data: { full_name: name, account_type: accountType === 'parent' ? 'parent' : 'self', time_zone: viewerZone() } } });
      if (error) fail(error.message);
      if (!data.session) return { needsConfirm: true };
      return this.getSession();
    },
    async signIn({ email, password, captchaToken }) {
      const c = await client();
      const { error } = await c.auth.signInWithPassword({ email, password, options: { captchaToken } });
      if (error) fail(/confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox.' : 'That email and password do not match.');
      return this.getSession();
    },
    async signOut() { const c = await client(); await c.auth.signOut(); },
    async resetPassword(email, captchaToken) {
      const c = await client();
      const { error } = await c.auth.resetPasswordForEmail(email, { redirectTo: CONFIG.netUrl + 'login.html', captchaToken });
      if (error) fail(error.message);
      return true;
    },
    async updatePassword(password) {
      const c = await client();
      if (!password || password.length < 10) fail('Use a password of at least 10 characters.');
      const { error } = await c.auth.updateUser({ password }); if (error) fail(error.message);
    },
    async updateMe(patch) {
      const c = await client(); const id = await uid();
      const row = {};
      if (patch.name) row.full_name = String(patch.name).slice(0, 80);
      if (patch.timeZone) row.time_zone = patch.timeZone;
      if (patch.accountType) row.account_type = patch.accountType === 'parent' ? 'parent' : 'self';
      check(await c.from('profiles').update(row).eq('id', id));
      return this.getSession();
    },
    async redeemInvite({ code, name }) {
      const c = await client();
      check(await c.rpc('redeem_invite', { p_code: code, p_name: name || '' }));
      return this.getSession();
    },

    async listTeachers() {
      const c = await client();
      const ts = (check(await c.from('teachers').select(TEACHER_COLS).eq('status', 'published').order('tier').order('display_name')) || []).map(mapTeacher);
      if (!ts.length) return ts;
      const rules = check(await c.from('availability_rules').select('teacher_id,dow,start_time,end_time').in('teacher_id', ts.map(t => t.id))) || [];
      return ts.map(t => ({ ...t, rules: rules.filter(r => r.teacher_id === t.id).map(mapRule) }));
    },
    async getTeacher(slug) {
      const c = await client();
      const t = check(await c.from('teachers').select(TEACHER_COLS).eq('slug', slug).maybeSingle());
      if (!t) return null;
      const rules = check(await c.from('availability_rules').select('dow,start_time,end_time').eq('teacher_id', t.id)) || [];
      return { ...mapTeacher(t), rules: rules.map(mapRule) };
    },
    async getBusy(teacherId, fromMs = Date.now(), toMs = Date.now() + 35 * 86400000) {
      const c = await client();
      const rows = check(await c.rpc('get_busy', { p_teacher: teacherId, p_from: new Date(fromMs).toISOString(), p_to: new Date(toMs).toISOString() })) || [];
      return rows.map(r => ({ start: ms(r.starts_at), end: ms(r.ends_at) }));
    },
    async demoUsed() { const c = await client(); const id = await uid(); if (!id) return false; return !!check(await c.rpc('demo_used', { p_student: id })); },

    async listLearners() {
      const c = await client();
      return (check(await c.from('learners').select('*').order('created_at')) || []).map(l => ({ id: l.id, firstName: l.first_name, ageGroup: l.age_group, level: l.level }));
    },
    async addLearner({ firstName, ageGroup, level }) {
      const c = await client(); const id = await uid();
      if (!firstName) fail('Add a first name.');
      const l = check(await c.from('learners').insert({ owner_id: id, first_name: firstName, age_group: ageGroup, level }).select().single());
      return { id: l.id, firstName: l.first_name, ageGroup: l.age_group, level: l.level };
    },
    async removeLearner(lid) { const c = await client(); check(await c.from('learners').delete().eq('id', lid)); },

    async listCredits() {
      const c = await client();
      return (check(await c.from('credits').select('*, teachers(display_name)').order('created_at')) || []).map(x => ({
        id: x.id, teacherId: x.teacher_id, productCode: x.product_code, minutes: x.minutes, total: x.total, remaining: x.remaining, teacherName: x.teachers ? x.teachers.display_name : '' }));
    },
    async createBooking({ teacherId, start, productCode, learnerId, recordOk }) {
      const c = await client();
      const b = check(await c.rpc('book_lesson', { p_teacher: teacherId, p_start: new Date(start).toISOString(), p_product: productCode, p_learner: learnerId || null, p_record_ok: !!recordOk }));
      const booking = mapBooking(b);
      return { booking, needsPayment: booking.status === 'held', amountCents: booking.status === 'held' ? booking.priceCents : 0 };
    },
    // Renders real PayPal buttons. payload is {bookingId} for a lesson or {teacherId, productCode} for a package.
    async renderPayment(container, payload, onDone, onError) {
      const c = await client();
      if (!CONFIG.paypalClientId) fail('Payments are not switched on yet.');
      const paypal = await loadPayPal();
      container.innerHTML = '';
      await paypal.Buttons({
        style: { layout: 'vertical', color: 'gold', shape: 'rect', label: 'pay' },
        createOrder: async () => {
          const { data, error } = await c.functions.invoke('paypal', { body: { action: 'create', ...payload } });
          if (error || !data || !data.paypalOrderId) throw new Error((data && data.error) || 'Could not start the payment.');
          return data.paypalOrderId;
        },
        onApprove: async (d) => {
          const { data, error } = await c.functions.invoke('paypal', { body: { action: 'capture', paypalOrderId: d.orderID } });
          if (error || !data || data.error) { onError && onError((data && data.error) || 'The payment did not complete.'); return; }
          onDone(data.result);
        },
        onError: () => onError && onError('PayPal had a problem. You have not been charged.'),
      }).render(container);
    },
    async myLessons() {
      const c = await client();
      return (check(await c.rpc('my_lessons')) || []).map(r => ({ ...mapBooking(r), teacherName: r.teacher_name, teacherSlug: r.teacher_slug, teacherZone: r.teacher_zone,
        studentName: r.student_name, learnerName: r.learner_name, learnerInfo: r.learner_info, role: r.my_role, meetLink: r.meet_link, recordOk: r.record_ok, hasReport: r.has_report,
        feeCents: r.fee_cents || 0, issue: r.issue_status ? { status: r.issue_status, reply: r.issue_reply } : null }));
    },
    async cancelBooking(id) { const c = await client(); return mapBooking(check(await c.rpc('cancel_booking', { p_booking: id }))); },
    async rebookInfo(id) {
      const c = await client(); const me = await uid();
      const by = ms(check(await c.rpc('rebook_deadline', { p_booking: id })));
      const b = (await this.myLessons()).find(x => x.id === id); if (!b) fail('Not your lesson.');
      const all = await this.listTeachers(); const tier = (all.find(t => t.id === b.teacherId) || await this.getTeacher(b.teacherSlug) || {}).tier;
      const ts = all.filter(t => t.tier === tier && t.id !== me && (b.kind === 'demo' || t.tier === 'founder' || t.lengths.includes(b.minutes)));
      const teachers = await Promise.all(ts.map(async t => ({ id: t.id, name: t.name, slots: by <= Date.now() ? [] : openSlots({ rules: t.rules, tz: t.timeZone, minutes: b.minutes, fromMs: Date.now(), toMs: by,
        busy: await this.getBusy(t.id, Date.now(), by), minNoticeHours: CONFIG.minNoticeHours, stepMinutes: CONFIG.slotStepMinutes }).map(x => x.getTime()) })));
      return { by, teachers: teachers.sort((a, x) => (x.id === b.teacherId) - (a.id === b.teacherId)) };
    },
    async moveBooking(id, start, teacherId) { const c = await client(); return mapBooking(check(await c.rpc('move_booking', { p_booking: id, p_start: new Date(start).toISOString(), p_teacher: teacherId || null }))); },
    async takeLessonBack(id) { const c = await client(); check(await c.rpc('take_lesson_back', { p_booking: id })); },
    async joinLesson(id) { const c = await client(); check(await c.rpc('join_lesson', { p_booking: id })); },
    async sickDaysLeft() { const c = await client(); return check(await c.rpc('sick_days_left')); },
    async takeSickDay(day) { const c = await client(); return check(await c.rpc('take_sick_day', { p_day: day })); },
    async reportIssue(id, kind, note) { const c = await client(); check(await c.rpc('report_issue', { p_booking: id, p_kind: kind, p_note: note || '' })); },
    async adminIssues() {
      const c = await client();
      const rows = check(await c.from('issues').select('*, bookings(*, teachers(display_name), student:profiles!bookings_student_id_fkey(full_name), learners(first_name), teacher_charges(cents, waived_at))').order('created_at', { ascending: false })) || [];
      return rows.map(i => { const b = i.bookings, f = [].concat(b.teacher_charges || []).find(x => !x.waived_at); return { id: i.id, side: i.side, kind: i.kind, note: i.note, status: i.status, reply: i.reply, at: ms(i.created_at), start: ms(b.starts_at), minutes: b.minutes, bookingKind: b.kind,
        bookingStatus: b.status, teacherName: b.teachers && b.teachers.display_name, studentName: b.student && b.student.full_name, learnerName: b.learners && b.learners.first_name, teacherJoined: ms(b.teacher_joined_at), studentJoined: ms(b.student_joined_at), feeCents: f ? f.cents : 0 }; })
        .sort((a, b) => (b.status === 'open') - (a.status === 'open'));
    },
    async decideIssue(id, uphold, reply) { const c = await client(); check(await c.rpc('decide_issue', { p_issue: id, p_uphold: !!uphold, p_reply: reply || '' })); },
    async adminDecideChanges(teacherId, approve, videoUrl) { const c = await client(); check(await c.rpc('decide_changes', { p_teacher: teacherId, p_approve: !!approve, p_video: videoUrl || null })); },
    async hasAgreed(kind) { const c = await client(); const id = await uid(); return !!id && !!check(await c.rpc('has_agreed', { p_user: id, p_kind: kind })); },
    async signAgreement(kind, name) { const c = await client(); check(await c.rpc('sign_agreement', { p_kind: kind, p_name: name || '' })); },
    async myAgreement(kind) {
      const c = await client(); const id = await uid();
      const a = (check(await c.from('agreements').select('*').eq('user_id', id).eq('kind', kind).order('signed_at', { ascending: false }).limit(1)) || [])[0];
      return a ? { name: a.signed_name, at: ms(a.signed_at), version: a.version } : null;
    },
    async markLesson(id, status) { const c = await client(); return mapBooking(check(await c.rpc('mark_lesson', { p_booking: id, p_status: status }))); },

    async getMyTeacher() {
      const c = await client(); const id = await uid();
      const t = check(await c.from('teachers').select(TEACHER_COLS).eq('id', id).single());
      const rules = check(await c.from('availability_rules').select('dow,start_time,end_time').eq('teacher_id', id)) || [];
      const off = check(await c.from('time_off').select('*').eq('teacher_id', id).order('starts_at')) || [];
      const priv = check(await c.from('teacher_private').select('meet_link').eq('teacher_id', id).maybeSingle());
      const ch = check(await c.from('teacher_changes').select('changes').eq('teacher_id', id).maybeSingle());
      return { ...mapTeacher(ch ? { ...t, ...ch.changes } : t), waiting: !!ch, rules: rules.map(mapRule), timeOff: off.map(o => ({ id: o.id, start: ms(o.starts_at), end: ms(o.ends_at), note: o.note })), meetLink: priv ? priv.meet_link : '' };
    },
    async saveMyTeacher(p) {
      const c = await client(); const id = await uid();
      const row = {};
      const map = { name: 'display_name', headline: 'headline', country: 'country', languages: 'languages', about: 'about', specialties: 'specialties',
        videoUrl: 'video_url', photo: 'photo_url', timeZone: 'time_zone', lengths: 'lesson_lengths' };
      for (const k in map) if (k in p) row[map[k]] = p[k] ?? '';
      if (Object.keys(row).length) check(await c.from('teachers').update(row).eq('id', id));
      if ('meetLink' in p) check(await c.from('teacher_private').upsert({ teacher_id: id, meet_link: p.meetLink || '' }));
      return this.getMyTeacher();
    },
    async uploadPhoto(blob) {
      const c = await client(); const id = await uid();
      const path = `${id}/photo-${Date.now()}.jpg`;
      const { error } = await c.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: false });
      if (error) fail('The photo could not be uploaded.');
      return c.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    },
    async submitForReview() {
      const t = await this.getMyTeacher();
      const missing = [];
      if (!t.headline) missing.push('a headline'); if (!t.about || t.about.length < 120) missing.push('a write-up of at least 120 characters');
      if (!t.videoUrl) missing.push('an introduction video link'); if (!t.rules.length) missing.push('some weekly availability');
      if (!t.meetLink) missing.push('your Google Meet link');
      if (missing.length) fail('Before review, add ' + missing.join(', ') + '.');
      const c = await client();
      if (t.status !== 'published') check(await c.from('teachers').update({ status: 'pending' }).eq('id', t.id));
      return this.getMyTeacher();
    },
    async saveMyRules(rules) {
      const c = await client(); const id = await uid();
      check(await c.from('availability_rules').delete().eq('teacher_id', id));
      if (rules.length) check(await c.from('availability_rules').insert(rules.map(r => ({ teacher_id: id, dow: r.dow, start_time: r.start, end_time: r.end }))));
      return rules;
    },
    async addTimeOff({ start, end, note }) {
      const c = await client(); const id = await uid();
      const o = check(await c.from('time_off').insert({ teacher_id: id, starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), note: note || '' }).select().single());
      return { id: o.id, start: ms(o.starts_at), end: ms(o.ends_at), note: o.note };
    },
    async removeTimeOff(oid) { const c = await client(); check(await c.from('time_off').delete().eq('id', oid)); },
    async myEarnings(month) {
      const c = await client(); const id = await uid(); const [from, to] = monthRange(month);
      const lessons = (check(await c.from('bookings').select('*').eq('teacher_id', id).in('status', ['completed', 'no_show', 'charged']).lt('ends_at', new Date().toISOString()).gte('starts_at', from).lt('starts_at', to).order('starts_at')) || []).map(mapBooking);
      const cfg = check(await c.from('settings').select('*').maybeSingle()) || {};
      const groups = (await this.myTeachingClasses()).filter(g => g.status === 'published').flatMap(g => g.starts
        .filter(st => st >= Date.parse(from) && st < Date.parse(to) && st + g.minutes * 60000 < Date.now())
        .map(st => ({ id: g.id + '-' + st, kind: 'group', title: g.title, start: st, minutes: g.minutes,
          teacherPayCents: (cfg.group_teacher_class_cents || 0) + (cfg.group_teacher_student_cents || 0) * g.roster.length })));
      const fees = (check(await c.from('teacher_charges').select('*, bookings(starts_at)').eq('teacher_id', id).is('waived_at', null).gte('created_at', from).lt('created_at', to)) || []).map(f => ({ id: f.id, cents: f.cents, at: ms(f.created_at), start: ms(f.bookings.starts_at) }));
      const rows = lessons.concat(groups).sort((a, b) => a.start - b.start);
      const p = check(await c.from('payouts').select('*').eq('teacher_id', id).eq('month', month).maybeSingle());
      return { rows, fees, totalCents: ((await this.adminPayouts(month)).find(r => r.teacherId === id) || {}).amountCents || 0, paidAt: p ? ms(p.paid_at) : null };
    },

    async adminTeachers() {
      const c = await client();
      const ts = (check(await c.from('teachers').select(TEACHER_COLS).order('updated_at', { ascending: false })) || []).map(mapTeacher);
      const rules = check(await c.from('availability_rules').select('teacher_id')) || [];
      const ch = check(await c.from('teacher_changes').select('*')) || [];
      const ag = check(await c.from('agreements').select('user_id').eq('kind', 'teacher').eq('version', CONFIG.agreementVersion)) || [];
      const plain = (o) => { const m = mapTeacher(o); return Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== undefined && ['name', 'headline', 'country', 'languages', 'about', 'specialties', 'videoUrl', 'photo'].includes(k) && ({ name: 'display_name', videoUrl: 'video_url', photo: 'photo_url' }[k] || k) in o)); };
      return ts.map(t => { const x = ch.find(r => r.teacher_id === t.id); return { ...t, ruleCount: rules.filter(r => r.teacher_id === t.id).length, changes: x ? plain(x.changes) : null, signed: ag.some(a => a.user_id === t.id) }; });
    },
    async adminSetStatus(teacherId, status) { const c = await client(); check(await c.from('teachers').update({ status }).eq('id', teacherId)); },
    async adminInvite(email, lastName) { const c = await client(); const i = check(await c.rpc('create_invite', { p_email: email || '', p_last_name: lastName || '' })); return { code: i.code, email: i.email, createdAt: ms(i.created_at), expiresAt: ms(i.expires_at) }; },
    async adminInvites() {
      const c = await client();
      return (check(await c.from('invites').select('*').order('created_at', { ascending: false })) || []).map(i => ({ code: i.code, email: i.email, createdAt: ms(i.created_at), expiresAt: ms(i.expires_at), usedBy: i.used_by }));
    },
    async adminBookings() {
      const c = await client();
      const rows = check(await c.from('bookings').select('*, teachers(display_name), student:profiles!bookings_student_id_fkey(full_name,email), learners(first_name)')
        .not('status', 'in', '(expired,moved)').gte('starts_at', new Date(Date.now() - 31 * 86400000).toISOString()).order('starts_at')) || [];
      return rows.filter(r => !(r.status === 'held' && ms(r.hold_until) < Date.now())).map(r => ({ ...mapBooking(r), teacherName: r.teachers && r.teachers.display_name,
        studentName: r.student && r.student.full_name, studentEmail: r.student && r.student.email, learnerName: r.learners && r.learners.first_name }));
    },
    async adminPayouts(month) {
      const c = await client();
      return (check(await c.rpc('payout_report', { p_month: month })) || []).map(r => ({ teacherId: r.teacher_id, name: r.name, lessons: Number(r.lessons), minutes: Number(r.minutes), amountCents: Number(r.amount_cents), feesCents: Number(r.fees_cents), paidAt: ms(r.paid_at) }));
    },
    // ---------- lesson reports
    async getReport(bookingId) {
      const c = await client();
      const r = check(await c.from('lesson_reports').select('*').eq('booking_id', bookingId).maybeSingle());
      return r ? { grammar: r.grammar, pronunciation: r.pronunciation, speakingPct: r.speaking_pct, nextFocus: r.next_focus, createdAt: ms(r.updated_at) } : null;
    },
    async saveReport(bookingId, r) {
      const c = await client();
      check(await c.rpc('save_lesson_report', { p_booking: bookingId, p_grammar: r.grammar || '', p_pronunciation: r.pronunciation || '', p_speaking_pct: Number(r.speakingPct) || 0, p_next_focus: r.nextFocus || '' }));
      return this.getReport(bookingId);
    },

    // ---------- group classes
    async listClasses() {
      const c = await client();
      return (check(await c.rpc('list_classes')) || []).map(mapClass);
    },
    async enrollClass({ classId, learnerId }) {
      const c = await client();
      const e = check(await c.rpc('enroll_class', { p_class: classId, p_learner: learnerId || null }));
      return { enrollment: { id: e.id, status: e.status, priceCents: e.price_cents }, needsPayment: true, amountCents: e.price_cents };
    },
    async cancelEnrollment(id) { const c = await client(); return check(await c.rpc('cancel_enrollment', { p_enrollment: id })); },
    async moveClassOptions(id) {
      const g = (await this.myGroupSessions()).find(x => x.enrollmentId === id); if (!g || g.kind !== 'dropin' || !g.canCancel) return [];
      const all = await this.listClasses(); const c0 = all.find(x => x.id === g.classId); const z = (await this.getSession()).timeZone;
      const p = partsIn(new Date(g.starts[0]), z), e = addDays(p.y, p.m, p.d, 8 - addDays(p.y, p.m, p.d, 0).dow);
      const lim = CONFIG.rebookDays ? g.starts[0] + CONFIG.rebookDays * 86400000 : zonedToUtc(e.y, e.m, e.d, 0, 0, z).getTime();
      return all.filter(x => c0 && x.id !== c0.id && x.kind === 'dropin' && x.priceCents === c0.priceCents && x.seatsLeft && x.starts[0] < lim && x.starts[0] - Date.now() >= CONFIG.minNoticeHours * 3600000).map(x => ({ id: x.id, title: x.title, start: x.starts[0] }));
    },
    async moveEnrollment(id, classId) { const c = await client(); check(await c.rpc('move_enrollment', { p_enrollment: id, p_class: classId })); },
    async myGroupSessions() {
      const c = await client();
      return (check(await c.rpc('my_group_sessions')) || []).map(r => ({ enrollmentId: r.enrollment_id, classId: r.class_id, title: r.title, kind: r.kind, teacherName: r.teacher_name,
        teacherSlug: r.teacher_slug, learnerName: r.learner_name, status: r.class_status, starts: (r.starts || []).map(ms), minutes: r.minutes, meetLink: r.meet_link, canCancel: r.can_cancel }));
    },
    async myTeachingClasses() {
      const c = await client();
      return (check(await c.rpc('my_teaching_classes')) || []).map(r => ({ id: r.id, kind: r.kind, title: r.title, about: r.about, audience: r.audience, level: r.level,
        minutes: r.minutes, capacity: r.capacity, priceCents: r.price_cents, status: r.status, starts: (r.starts || []).map(ms), roster: r.roster || [] }));
    },
    async createClass({ kind, title, about, audience, level, firstStart, weeks }) {
      const c = await client();
      return check(await c.rpc('create_group_class', { p_kind: kind, p_title: title, p_about: about || '', p_audience: audience || '', p_level: level || '', p_first: new Date(firstStart).toISOString(), p_weeks: Number(weeks) || 8 }));
    },
    async cancelClass(id) { const c = await client(); return check(await c.rpc('cancel_class', { p_class: id })); },
    async adminClasses() {
      const c = await client();
      const rows = check(await c.from('group_classes').select('*, teachers(display_name), group_sessions(starts_at), enrollments(status, hold_until)').order('created_at', { ascending: false })) || [];
      return rows.map(r => ({ id: r.id, kind: r.kind, title: r.title, audience: r.audience, level: r.level, minutes: r.minutes, capacity: r.capacity, priceCents: r.price_cents, status: r.status,
        teacherName: r.teachers && r.teachers.display_name, starts: (r.group_sessions || []).map(x => ms(x.starts_at)).sort((a, b) => a - b),
        seatsTaken: (r.enrollments || []).filter(e => e.status === 'confirmed' || (e.status === 'held' && ms(e.hold_until) > Date.now())).length }))
        .sort((a, b) => (b.status === 'pending') - (a.status === 'pending'));
    },
    async adminSetClassStatus(id, status) {
      if (status === 'cancelled') return this.cancelClass(id);
      const c = await client(); check(await c.from('group_classes').update({ status }).eq('id', id));
    },

    async adminMarkPaid(teacherId, month, amountCents) {
      const c = await client();
      check(await c.from('payouts').upsert({ teacher_id: teacherId, month, amount_cents: amountCents, paid_at: new Date().toISOString() }));
    },
  };
}

export { product };
