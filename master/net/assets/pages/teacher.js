import { CONFIG, money, productsFor, product } from '../config.js';
import { api, errMsg } from '../data.js';
import { signSheet, esc, $, mountChrome, avatar, videoBlock, wireVideos, sheet, toast, store, com } from '../ui.js';
import { openSlots, viewerZone, zoneList, zoneLabel, fmtDay, fmtTime, fmtLong, startOfDay, partsIn, zonedToUtc, addDays } from '../tz.js';

{
  const session = await api.getSession();
  mountChrome(session, 'find');
  const page = $('#page');
  addEventListener('hashchange', () => location.reload());
  const rawSlug = decodeURIComponent((location.hash || '').slice(1));
  const wantDemo = rawSlug.startsWith('demo-');
  const slug = wantDemo ? rawSlug.slice(5) : rawSlug;
  const t = slug ? await api.getTeacher(slug).catch(() => null) : null;

  if (!t) {
    page.innerHTML = `<div class="empty" style="margin-top:30px">We couldn't find that teacher. <a href="index.html">See all teachers</a>.</div>`;
  } else {
    document.title = `${t.name} | ESL American Stylee`;
    let tz = (session && session.timeZone) || viewerZone();
    let busy = await api.getBusy(t.id, Date.now(), Date.now() + (CONFIG.bookingWindowDays + 2) * 86400000);
    let demoUsed = session ? await api.demoUsed() : false;
    let credits = session ? (await api.listCredits().catch(() => [])).filter(c => c.teacherId === t.id && c.remaining > 0) : [];
    let learners = session ? await api.listLearners().catch(() => []) : [];

    const options = () => {
      const has = (k) => credits.some(c => (product(c.productCode) || {}).kind === k);
      const ps = productsFor(t.tier).filter(p => p.kind !== 'package' && (p.kind === 'demo' || (p.kind === 'makeup' ? has('makeup') : t.lengths.includes(p.minutes))));
      return ps.map(p => ({ p, off: p.kind === 'demo' && demoUsed && !has('demo') }));
    };
    let choice = ((wantDemo && options().find(o => !o.off && o.p.kind === 'demo')) || options().find(o => !o.off && o.p.kind !== 'demo') || options().find(o => !o.off) || {}).p || null;
    let weekStart = startOfDay(new Date(), tz).getTime();
    let dayIdx = 0;

    page.innerHTML = `
      <div class="prof">
        <div>
          <div class="prof-head">${avatar(t, 96)}<div>
            <h1 style="font-size:clamp(30px,4vw,44px)">${esc(t.name)}</h1>
            <div>${t.tier === 'founder' ? '<span class="tag founder">Founder and head coach</span> ' : ''}${t.sample ? '<span class="tag sample">Sample profile</span> ' : ''}${t.status !== 'published' ? `<span class="tag st-${esc(t.status)}">Not public: ${esc(t.status)}</span>` : ''}</div>
            <p class="hl">${esc(t.headline)}</p>
            <div class="muted" style="font-size:14.5px">${esc(t.country)}${t.languages.length ? ' · Speaks ' + esc(t.languages.join(', ')) : ''}</div>
          </div></div>
          <a class="btn red mbook" href="#book" id="jump">See open times and book</a>
          ${t.videoUrl || (session && (session.teacherId === t.id || session.role === 'admin')) ? videoBlock(t) : ''}
          <div class="section"><h3>About ${esc(t.name.split(' ')[0])}</h3><div class="about">${esc(t.about || 'This teacher has not written their introduction yet.')}</div></div>
          <div class="section"><h3>Teaches</h3>
            <div>${t.specialties.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
            <p class="mini">Lessons on Google Meet, one-to-one, all in English. ${t.tier === 'team' ? 'Parents are welcome to watch.' : ''} Teaches from ${esc(zoneLabel(t.timeZone))}.</p>
          </div>
          ${t.tier === 'team' ? `<div class="section" style="background:var(--tealsoft);border-color:#CFE7EC"><h3>Our teacher standard</h3><p style="margin:0">C1 English or higher, assessed in person by our founder, trained in our method and certified by ESL American Styl<span class="ee">ee</span>. <a href="${com('school.html')}">How we choose teachers</a>.</p></div>` : ''}
        </div>
        <aside class="panel" aria-label="Book a lesson" id="book">
          <h2 style="font-size:24px">Book a lesson</h2>
          <div class="opts" id="opts" role="radiogroup" aria-label="Lesson type"></div>
          <div id="credit"></div>
          ${t.tier === 'founder' ? `<div class="pk" id="packs">${productsFor('founder').filter(p => p.kind === 'package').map(p => `<button type="button" data-p="${esc(p.code)}"><b>${esc(p.label)}</b><span>${money(p.price)} · ${esc(p.note || '')}</span></button>`).join('')}</div>` : ''}
          <div class="wk"><button type="button" id="prev" aria-label="Previous week">&lsaquo;</button><b id="rng"></b><button type="button" id="next" aria-label="Next week">&rsaquo;</button></div>
          <div class="strip" id="strip" role="group" aria-label="Day"></div>
          <div class="slots" id="slots"></div>
          <div class="cal-tz" style="margin-top:12px"><label for="tz">Times shown in</label><select id="tz">${zoneList(tz).map(z => `<option value="${esc(z)}"${z === tz ? ' selected' : ''}>${esc(zoneLabel(z))}</option>`).join('')}</select></div>
          <p class="mini">Book at least ${CONFIG.minNoticeHours} hours ahead. Plans changed? Move it once, up to ${CONFIG.cancelNoticeHours} hours before, to another time the same week. <a href="${com('policies.html')}" target="_blank" rel="noopener">How it works</a>.</p>
          <p class="mini">After every one-to-one lesson you get a written report: grammar corrections, pronunciation notes and your speaking time.</p>
        </aside>
      </div>`;
    wireVideos(page);
    $('#jump').addEventListener('click', (e) => { e.preventDefault(); $('#book').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

    const creditFor = (p) => credits.find(x => { const k = (product(x.productCode) || {}).kind; return x.minutes === p.minutes && (p.kind === 'lesson' ? ['lesson', 'package'].includes(k) : k === p.kind); });
    function renderOpts() {
      $('#opts').innerHTML = options().map(({ p, off }) => `
        <label class="opt ${off ? 'off' : ''}"><span><input type="radio" name="opt" value="${esc(p.code)}" ${choice && choice.code === p.code ? 'checked' : ''} ${off ? 'disabled' : ''}>
          ${esc(p.kind === 'demo' ? 'Demo lesson' : p.kind === 'makeup' ? 'Free lesson' : p.minutes + '-minute lesson')}<span class="s">${p.minutes} minutes${p.kind === 'demo' ? (off ? ', already used' : ', one per student') : p.kind === 'makeup' ? ', our apology' : ''}</span></span>
          <span class="p">${money(p.price)}</span></label>`).join('');
      const c = choice && creditFor(choice);
      $('#credit').innerHTML = c ? `<div class="credit-note">You have ${c.remaining} ${choice.kind === 'demo' ? 'returned demo' : choice.kind === 'makeup' ? 'free lesson' : `paid lesson${c.remaining === 1 ? '' : 's'}`} with ${esc(t.name.split(' ')[0])}. This booking uses one; nothing to pay.</div>` : '';
    }

    function slotsFor() {
      if (!choice) return [];
      const from = Math.max(weekStart, Date.now());
      return openSlots({ rules: t.rules, tz: t.timeZone, minutes: choice.minutes, fromMs: from, toMs: weekStart + 7 * 86400000 + 3600000, busy,
        minNoticeHours: CONFIG.minNoticeHours, stepMinutes: CONFIG.slotStepMinutes });
    }

    function renderCal() {
      const p0 = partsIn(new Date(weekStart), tz);
      const days = [...Array(7)].map((_, i) => { const d = addDays(p0.y, p0.m, p0.d, i); return zonedToUtc(d.y, d.m, d.d, 0, 0, tz).getTime(); });
      const all = slotsFor();
      const byDay = days.map((d, i) => all.filter(s => s.getTime() >= d && s.getTime() < (days[i + 1] || d + 86400000)));
      if (!renderCal.userPicked && !byDay[dayIdx].length) { const first = byDay.findIndex(x => x.length); if (first >= 0) dayIdx = first; }
      $('#rng').textContent = `${fmtDay(new Date(days[0]), tz)} to ${fmtDay(new Date(days[6]), tz)}`;
      $('#prev').disabled = weekStart <= startOfDay(new Date(), tz).getTime();
      $('#next').disabled = weekStart + 7 * 86400000 > Date.now() + CONFIG.bookingWindowDays * 86400000;
      $('#strip').innerHTML = days.map((d, i) => {
        const dt = new Date(d);
        const [wd, rest] = fmtDay(dt, tz).split(', ');
        return `<button type="button" data-i="${i}" aria-pressed="${i === dayIdx}" class="${byDay[i].length ? '' : 'zero'}"><b>${esc(wd)}</b><span>${esc(rest)}</span><i aria-label="${byDay[i].length} open times">${byDay[i].length ? byDay[i].length : '0'}</i></button>`;
      }).join('');
      const list = byDay[dayIdx];
      $('#slots').innerHTML = !choice ? '<p class="mini" style="grid-column:1/-1">Choose a lesson type first.</p>'
        : list.length ? list.map(s => `<button type="button" class="slot" data-t="${s.getTime()}">${esc(fmtTime(s, tz))}</button>`).join('')
        : `<p class="mini" style="grid-column:1/-1">No open times on this day. ${byDay.some(x => x.length) ? 'Try another day.' : 'Try next week.'}</p>`;
    }

    $('#opts').addEventListener('change', (e) => { choice = product(e.target.value); renderOpts(); renderCal(); });
    $('#strip').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (!b) return; dayIdx = +b.dataset.i; renderCal.userPicked = true; renderCal(); });
    $('#prev').addEventListener('click', () => { weekStart -= 7 * 86400000; dayIdx = 0; renderCal.userPicked = false; renderCal(); });
    $('#next').addEventListener('click', () => { weekStart += 7 * 86400000; dayIdx = 0; renderCal.userPicked = false; renderCal(); });
    $('#tz').addEventListener('change', () => { tz = $('#tz').value; weekStart = startOfDay(new Date(), tz).getTime(); dayIdx = 0; renderCal.userPicked = false; renderCal(); });
    $('#slots').addEventListener('click', (e) => { const b = e.target.closest('.slot'); if (b) openBooking(+b.dataset.t); });
    const packs = $('#packs');
    if (packs) packs.addEventListener('click', (e) => { const b = e.target.closest('button[data-p]'); if (b) openPackage(b.dataset.p); });

    renderOpts(); renderCal();

    function needLogin(pending) {
      store('eas-pending', pending);
      store('eas-return', 'teacher.html' + location.hash);
      const s = sheet(`<h3>Log in to book</h3><p>Create a free account or log in. Booking for a child? Choose a parent account; your child never needs one.</p>
        <div class="row-btns"><a class="btn red" href="login.html#signup">Create an account</a><a class="btn line" href="login.html">Log in</a></div>`);
      return s;
    }

    function summary(start, p, useCredit) {
      const end = new Date(start + p.minutes * 60000);
      return `<div class="sum">
        <div><span>Teacher</span><span>${esc(t.name)}</span></div>
        <div><span>Lesson</span><span>${esc(p.kind === 'demo' ? 'Demo lesson' : p.minutes + '-minute lesson')}</span></div>
        <div><span>Your time</span><span>${esc(fmtLong(new Date(start), tz))} to ${esc(fmtTime(end, tz))}</span></div>
        ${t.timeZone !== tz ? `<div><span>${esc(t.name.split(' ')[0])}'s time</span><span>${esc(fmtDay(new Date(start), t.timeZone))}, ${esc(fmtTime(new Date(start), t.timeZone))}</span></div>` : ''}
        <div><span>Price</span><span>${useCredit ? 'Already paid' : money(p.price)}</span></div>
      </div>`;
    }

    function learnerPicker() {
      if (!session || session.accountType !== 'parent') return '';
      return `<label class="f" for="who">Who is the lesson for?</label>
        <select id="who">${learners.map(l => `<option value="${esc(l.id)}">${esc(l.firstName)} (${esc(l.ageGroup || '')})</option>`).join('')}<option value="new">Add a child</option></select>
        <div id="newKid" class="${learners.length ? 'hide' : ''}">
          <div class="formgrid"><div><label class="f" for="kName">Child's first name</label><input id="kName" maxlength="40" autocomplete="off"></div>
          <div><label class="f" for="kAge">Age</label><select id="kAge">${CONFIG.ageGroups.filter(a => a !== 'Adult').map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
          <div class="full"><label class="f" for="kLvl">English level</label><select id="kLvl">${CONFIG.levels.map(a => `<option>${esc(a)}</option>`).join('')}</select></div></div>
        </div>`;
    }

    async function openBooking(start) {
      if (!session) return needLogin({ slug: t.slug, start, code: choice.code });
      const p = choice;
      if (!(await signSheet(api, 'student', session.name))) return;
      const useCredit = !!creditFor(p);
      const s = sheet(`<h3>Confirm your lesson</h3>${summary(start, p, useCredit)}${learnerPicker()}
        <label class="consent"><input type="checkbox" id="rec"> <span>${session.accountType === 'parent' ? "I'm the parent or guardian and I agree that this lesson may be recorded" : 'I agree that this lesson may be recorded'} so ESL American Styl<span class="ee">ee</span> can send a written feedback report. <a href="${com('policies.html#privacy')}" target="_blank" rel="noopener">How recordings are used</a>. Optional.</span></label>
        <div class="row-btns"><button class="btn red" id="go" type="button">${useCredit ? 'Book this lesson' : `Hold this time and pay ${money(p.price)}`}</button></div>
        <div id="pay"></div><div class="err" id="err" role="alert"></div>`);
      const who = s.el.querySelector('#who');
      if (who) {
        if (!learners.length) who.value = 'new';
        who.addEventListener('change', () => s.el.querySelector('#newKid').classList.toggle('hide', who.value !== 'new'));
      }
      s.el.querySelector('#go').addEventListener('click', async (ev) => {
        const btn = ev.currentTarget; btn.disabled = true; s.el.querySelector('#err').textContent = '';
        try {
          let learnerId = null;
          if (who) {
            if (who.value === 'new') {
              const l = await api.addLearner({ firstName: s.el.querySelector('#kName').value.trim(), ageGroup: s.el.querySelector('#kAge').value, level: s.el.querySelector('#kLvl').value });
              learners.push(l); learnerId = l.id;
            } else learnerId = who.value;
          }
          const r = await api.createBooking({ teacherId: t.id, start, productCode: p.code, learnerId, recordOk: s.el.querySelector('#rec').checked });
          if (!r.needsPayment) { await refresh(); return done(s, r.booking); }
          btn.classList.add('hide');
          const box = s.el.querySelector('#pay');
          box.innerHTML = `<p class="okmsg">We are holding this time for ${CONFIG.holdMinutes} minutes while you pay.</p><div id="ppbox"></div>`;
          await api.renderPayment(box.querySelector('#ppbox'), { bookingId: r.booking.id }, async () => { await refresh(); done(s, r.booking); },
            (m) => { s.el.querySelector('#err').textContent = m; });
        } catch (e) { btn.disabled = false; s.el.querySelector('#err').textContent = errMsg(e); }
      });
    }

    function gcal(b) {
      const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(`English lesson with ${t.name}`) +
        '&dates=' + f(b.start) + '/' + f(b.end) + '&details=' + encodeURIComponent('Join link: see My account on your booking site');
    }
    function done(s, b) {
      s.el.innerHTML = `<div class="done"><div class="big">&#10003;</div><h3 style="margin:8px 0">You're booked.</h3>
        <p>${esc(fmtLong(new Date(b.start), tz))} with ${esc(t.name)}. The Google Meet link is in your account, and your written report will appear there after the lesson.</p>
        <div class="row-btns" style="justify-content:center"><a class="btn red" href="account.html#lessons">See my lessons</a><a class="btn line" href="${gcal(b)}" target="_blank" rel="noopener">Add to Google Calendar</a></div></div>`;
      toast('Lesson booked.');
    }

    function openPackage(code) {
      const p = product(code);
      if (!session) return needLogin({ slug: t.slug, pack: code });
      const s = sheet(`<h3>${esc(p.label)} with ${esc(t.name.split(' ')[0])}</h3>
        <div class="sum"><div><span>Lessons</span><span>${p.lessons} x ${p.minutes} minutes</span></div><div><span>Per lesson</span><span>${money(p.price / p.lessons)}</span></div><div><span>Total</span><span>${money(p.price)}</span></div></div>
        <p class="mini">Pay once, then book each lesson from this page whenever it suits you. Unused lessons can be refunded on request.</p>
        <div id="ppbox" style="margin-top:12px"></div><div class="err" id="err" role="alert"></div>`);
      api.renderPayment(s.el.querySelector('#ppbox'), { teacherId: t.id, productCode: code }, async () => {
        await refresh();
        s.el.innerHTML = `<div class="done"><div class="big">&#10003;</div><h3 style="margin:8px 0">${p.lessons} lessons added.</h3><p>Pick a time for your first lesson; it will use one package lesson automatically.</p><div class="row-btns" style="justify-content:center"><button class="btn red" type="button" id="pick">Pick a time</button></div></div>`;
        s.el.querySelector('#pick').onclick = () => { s.close(); choice = product('founder_single'); renderOpts(); renderCal(); $('#strip').scrollIntoView({ behavior: 'smooth', block: 'center' }); };
        toast('Package added.');
      }, (m) => { s.el.querySelector('#err').textContent = m; }).catch(e => { s.el.querySelector('#err').textContent = errMsg(e); });
    }

    async function refresh() {
      busy = await api.getBusy(t.id, Date.now(), Date.now() + (CONFIG.bookingWindowDays + 2) * 86400000);
      demoUsed = await api.demoUsed();
      credits = (await api.listCredits().catch(() => [])).filter(c => c.teacherId === t.id && c.remaining > 0);
      if (choice && choice.kind === 'demo' && demoUsed) choice = product(t.tier === 'founder' ? 'founder_single' : 'team_50');
      renderOpts(); renderCal();
    }

    // Coming back from log in with a booking in progress
    const pending = store('eas-pending');
    if (session && pending && pending.slug === t.slug) {
      store('eas-pending', null);
      if (pending.pack) openPackage(pending.pack);
      else if (pending.start && pending.start > Date.now()) { choice = product(pending.code) || choice; renderOpts(); renderCal(); openBooking(pending.start); }
    }
  }
}
