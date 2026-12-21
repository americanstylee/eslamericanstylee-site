import { CONFIG, money, product, isLive } from '../config.js';
import { api, errMsg } from '../data.js';
import { signSheet, esc, $, $$, mountChrome, avatar, toast, confirmSheet, videoBlock, wireVideos, store, com, sheet } from '../ui.js';
import { viewerZone, zoneList, zoneLabel, fmtDay, fmtTime, fmtLong, fmtMonth, partsIn, zonedToUtc, addDays, toHHMM, toMin } from '../tz.js';

{
  let session = await api.getSession();
  if (!session) { store('eas-return', 'account.html' + location.hash); location.href = 'login.html'; }
  else {
    // An invite code saved before email confirmation gets added on first log in.
    let pendingInvite = null; try { pendingInvite = localStorage.getItem('eas-invite'); } catch (e) { /* ignore */ }
    if (pendingInvite && !session.teacherId) {
      try { session = await api.redeemInvite({ code: pendingInvite, name: session.name }); toast('Welcome to the teacher team.'); } catch (e) { toast(errMsg(e), 'bad'); }
      try { localStorage.removeItem('eas-invite'); } catch (e) { /* ignore */ }
    }
    mountChrome(session, 'account');
    const me = session.teacherId ? await api.getMyTeacher().catch(() => null) : null;
    const tz = () => session.timeZone || viewerZone();
    const isAdmin = session.role === 'admin';

    const tabs = [];
    if (!session.teacherId) tabs.push(['lessons', 'My lessons'], ['packages', 'Packages']);
    if (!session.teacherId && session.accountType === 'parent') tabs.push(['family', 'My children']);
    if (session.teacherId) tabs.push(['teaching', 'Teaching'], ['availability', 'Availability'], ['profile', 'Profile'], ['classes', 'Group classes']);
    if (me && me.tier === 'team') tabs.push(['earnings', 'Earnings']);
    if (isAdmin) tabs.unshift(['inbox', 'Needs you']);
    if (isAdmin) tabs.push(['teachers', 'Teachers'], ['allclasses', 'Classes'], ['bookings', 'All bookings'], ['payouts', 'Payouts'], ['invites', 'Invites']);
    if (!isAdmin) tabs.push(['agreement', 'Agreement']);
    tabs.push(['settings', 'Settings']);

    $('#hello').textContent = `Hello, ${session.name.split(' ')[0] || 'there'}.`;
    $('#sub').textContent = isAdmin ? 'School admin and founder account.' : session.teacherId ? 'Teacher account.' : session.accountType === 'parent' ? 'Parent account.' : 'Student account.';
    $('#tabs').innerHTML = tabs.map(([k, l]) => `<a href="#${k}" data-k="${k}">${esc(l)}</a>`).join('');

    const P = $('#panel');
    const R = {};
    async function route() {
      const k = (location.hash || '').slice(1);
      const key = tabs.some(t => t[0] === k) ? k : tabs[0][0];
      $$('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.k === key));
      P.innerHTML = '<div class="empty">Loading...</div>';
      try { await R[key](); } catch (e) { P.innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; }
    }
    addEventListener('hashchange', route);

    const statusTag = (s) => `<span class="tag s-${esc(s)}">${esc({ confirmed: 'Booked', held: 'Waiting for payment', completed: 'Completed', no_show: 'Student absent', cancelled: 'Canceled', rebook: 'Needs a new time', charged: 'Charged', teacher_missed: 'Teacher missed' }[s] || s)}</span>`;
    const lessonName = (b) => b.kind === 'group' ? `Group class: ${b.title}` : b.kind === 'demo' ? 'Demo lesson' : /free25/.test(b.productCode || '') ? 'Free 25-minute lesson' : `${b.minutes}-minute lesson`;
    const lines = (t) => String(t || '').split('\n').map(x => x.trim()).filter(Boolean);
    async function showReport(b) {
      const r = await api.getReport(b.id);
      if (!r) return toast('No report for this lesson yet.', 'bad');
      const pct = Math.max(0, Math.min(100, r.speakingPct || 0));
      sheet(`<div class="rep"><h3>Lesson report</h3><p class="muted" style="margin:0">${esc(lessonName(b))} with ${esc(b.teacherName)}${b.learnerName ? ` for ${esc(b.learnerName)}` : ''}, ${esc(fmtDay(new Date(b.start), tz()))}${r.sample ? ' (sample report)' : ''}</p>
        <h4>Speaking time</h4><div class="bar"><i style="width:${pct}%"></i></div><p class="mini" style="margin:0">${b.learnerName ? esc(b.learnerName) : 'You'} spoke for ${pct}% of the lesson.</p>
        <h4>Grammar corrections</h4><ul>${lines(r.grammar).map(l => { const [a, c] = l.split('->').map(x => x.trim()); return c ? `<li><s>${esc(a)}</s> &rarr; <b>${esc(c)}</b></li>` : `<li>${esc(l)}</li>`; }).join('') || '<li>None this time.</li>'}</ul>
        <h4>Pronunciation</h4><ul>${lines(r.pronunciation).map(l => `<li>${esc(l)}</li>`).join('') || '<li>None this time.</li>'}</ul>
        ${r.nextFocus ? `<h4>Next lesson focus</h4><p style="margin:0">${esc(r.nextFocus)}</p>` : ''}</div>`, { wide: true });
    }
    async function editReport(b) {
      const r = (await api.getReport(b.id)) || {};
      const s = sheet(`<h3>Lesson report</h3><p class="muted" style="margin:0 0 6px">${esc(lessonName(b))}, ${esc(fmtDay(new Date(b.start), ttz()))}${b.learnerName ? `, ${esc(b.learnerName)}` : `, ${esc(b.studentName)}`}. ${b.recordOk ? 'Recording allowed.' : 'No recording consent: write from your own notes.'}</p>
        <label class="f" for="rg">Grammar corrections, one per line: what they said -> better</label><textarea id="rg" style="min-height:110px" placeholder="I goed to the zoo -> I went to the zoo">${esc(r.grammar || '')}</textarea>
        <label class="f" for="rp">Pronunciation notes, one per line</label><textarea id="rp" style="min-height:90px">${esc(r.pronunciation || '')}</textarea>
        <label class="f" for="rs">Student speaking time: <span id="rsv">${r.speakingPct || 50}</span>%</label><input id="rs" type="range" min="0" max="100" value="${r.speakingPct || 50}">
        <label class="f" for="rn">Next lesson focus</label><input id="rn" maxlength="300" value="${esc(r.nextFocus || '')}">
        <div class="row-btns"><button class="btn red" type="button" id="rsave">Save and share with the student</button></div><div class="err" id="rerr"></div>`, { wide: true });
      s.el.querySelector('#rs').addEventListener('input', (e) => { s.el.querySelector('#rsv').textContent = e.target.value; });
      s.el.querySelector('#rsave').addEventListener('click', async () => {
        try { await api.saveReport(b.id, { grammar: s.el.querySelector('#rg').value, pronunciation: s.el.querySelector('#rp').value, speakingPct: s.el.querySelector('#rs').value, nextFocus: s.el.querySelector('#rn').value });
          s.close(); toast('Report saved. The student can see it now.'); route(); }
        catch (e) { s.el.querySelector('#rerr').textContent = errMsg(e); }
      });
    }
    const gcal = (b, title) => {
      const f = (ms) => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
      return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(title) + '&dates=' + f(b.start) + '/' + f(b.end) +
        (b.meetLink ? '&location=' + encodeURIComponent(b.meetLink) : '');
    };

    const H12 = CONFIG.cancelNoticeHours * 3600000;
    const isLate = (b) => b.start - Date.now() < H12;
    const weekRule = CONFIG.rebookDays ? `within ${CONFIG.rebookDays} days of the lesson` : 'the same week';
    const until = (ms, z) => `${fmtLong(new Date(ms - 60000), z)}`;
    const act = async (fn, msg) => { try { await fn(); toast(msg); route(); } catch (e) { toast(errMsg(e), 'bad'); } };

    // Students: choose a new time, with the same teacher first and the rest of the team after.
    async function pickTime(b) {
      const s = sheet('<h3>Choose a new time</h3><p class="muted">Looking for open times...</p>', { wide: true });
      let info; try { info = await api.rebookInfo(b.id); } catch (e) { s.close(); return toast(errMsg(e), 'bad'); }
      const open = info.teachers.filter(t => t.slots.length);
      let cur = (open[0] || {}).id;
      const draw = () => {
        const t = open.find(x => x.id === cur); const days = {};
        if (t) for (const x of t.slots) (days[fmtDay(new Date(x), tz())] = days[fmtDay(new Date(x), tz())] || []).push(x);
        s.el.innerHTML = `<h3>Choose a new time</h3><p class="muted" style="margin:0 0 10px">${esc(lessonName(b))}${b.learnerName ? ` for ${esc(b.learnerName)}` : ''}. Choose a time before <b>${esc(until(info.by, tz()))}</b>. Nothing more to pay.</p>
          ${open.length > 1 ? `<label class="f" for="pt">Teacher</label><select id="pt">${open.map(x => `<option value="${esc(x.id)}" ${x.id === cur ? 'selected' : ''}>${esc(x.name)}${x.id === b.teacherId ? ' (your teacher)' : ''}</option>`).join('')}</select>` : ''}
          ${t && t.id !== b.teacherId && !open.some(x => x.id === b.teacherId) ? `<p class="mini">${esc(b.teacherName)} has no open time left, so here are teachers at the same price.</p>` : ''}
          ${t ? Object.entries(days).map(([d, xs]) => `<h4 style="margin:14px 0 6px">${esc(d)}</h4><div class="slots flow">${xs.map(x => `<button type="button" class="slot" data-t="${x}">${esc(fmtTime(new Date(x), tz()))}</button>`).join('')}</div>`).join('') : '<div class="empty">No open times right now. Message us and we will help.</div>'}
          <div class="err" role="alert" id="pe"></div>`;
        const sel = s.el.querySelector('#pt'); if (sel) sel.onchange = () => { cur = sel.value; draw(); };
        s.el.querySelectorAll('.slot').forEach(x => x.addEventListener('click', async () => {
          const st = +x.dataset.t;
          if (!(await confirmSheet('Move the lesson here?', `${fmtLong(new Date(st), tz())} with ${t.name}.${b.cancelledBy && b.cancelledBy !== 'student' ? '' : ' A lesson can be moved once, so please be sure.'}`, 'Move lesson'))) return;
          try { await api.moveBooking(b.id, st, cur); s.close(); toast('Your lesson has moved.'); route(); } catch (e) { s.el.querySelector('#pe').textContent = errMsg(e); }
        }));
      };
      draw();
    }
    async function changeOrCancel(b) {
      if (b.status === 'held') { if (await confirmSheet('Release this time?', 'You have not paid, so nothing is charged.', 'Release', true)) act(() => api.cancelBooking(b.id), 'Released.'); return; }
      if (isLate(b) || b.moves >= CONFIG.movesPerLesson) {
        const why = isLate(b) ? `It is less than ${CONFIG.cancelNoticeHours} hours before the lesson` : 'This lesson has already been moved once';
        if (await confirmSheet('This lesson will be charged', `${why}, so canceling now uses the lesson. Your teacher is still paid for holding the time.`, 'Cancel and be charged', true)) act(() => api.cancelBooking(b.id), 'Lesson canceled.');
        return;
      }
      const s = sheet(`<h3>Change your lesson</h3><p>You can move this lesson once, at no charge, to another time ${weekRule}. If you do not pick a new time, the lesson is charged.</p>
        <div class="row-btns"><button class="btn red" type="button" id="cMove">Pick a new time now</button><button class="btn line" type="button" id="cLater">Cancel and pick later</button></div>`);
      s.el.querySelector('#cMove').onclick = () => { s.close(); pickTime(b); };
      s.el.querySelector('#cLater').onclick = async () => { s.close(); try { const r = await api.cancelBooking(b.id); toast(`Canceled. Pick a new time before ${until(r.rebookBy, tz())}.`); route(); } catch (e) { toast(errMsg(e), 'bad'); } };
    }
    function report(b, kind) {
      const s = sheet(`<h3>${kind === 'teacher_missed' ? 'Your teacher did not come?' : 'Ask for a review'}</h3><p>${kind === 'teacher_missed' ? 'We are sorry. Alex checks every report. If your teacher missed the lesson, it goes back to your account and you receive a free 25-minute lesson.' : 'Tell us what happened. Alex reviews it and replies in your account.'}</p>
        <label class="f" for="rn2">What happened?</label><textarea id="rn2" maxlength="1000" style="min-height:90px"></textarea><div class="row-btns"><button class="btn red" type="button" id="rgo">Send to Alex</button></div><div class="err" id="re2"></div>`);
      s.el.querySelector('#rgo').onclick = async () => { const n = s.el.querySelector('#rn2').value.trim(); if (kind === 'dispute' && n.length < 5) { s.el.querySelector('#re2').textContent = 'Write a short explanation.'; return; }
        try { await api.reportIssue(b.id, kind, n); s.close(); toast('Sent. Alex will reply here.'); route(); } catch (e) { s.el.querySelector('#re2').textContent = errMsg(e); } };
    }
    const canReport = (b) => !b.issue && Date.now() < Math.max(b.end, b.rebookBy || 0) + CONFIG.issueHours * 3600000;
    const issueNote = (b) => b.issue ? `<p class="mini"><b>${b.issue.status === 'open' ? 'With Alex for review' : b.issue.status === 'upheld' ? 'Review: agreed' : 'Review: not changed'}</b>${b.issue.reply ? `. ${esc(b.issue.reply)}` : ''}</p>` : '';
    const wire = (all) => {
      const on = (k, fn) => P.querySelectorAll(`[data-${k}]`).forEach(x => x.addEventListener('click', () => fn(all.find(b => b.id === x.dataset[k]), x)));
      on('change', changeOrCancel); on('pick', pickTime); on('join', (b) => { api.joinLesson(b.id).catch(() => {}); });
      on('missed', (b) => report(b, 'teacher_missed')); on('dispute', (b) => report(b, 'dispute'));
      on('back', async (b) => { if (await confirmSheet('Put this lesson back in your account?', `You can book it again with ${b.teacherName} whenever it suits you.`, 'Put it back')) act(() => api.takeLessonBack(b.id), 'The lesson is back in your account.'); });
      on('tcancel', teacherCancel);
    };
    async function teacherCancel(b) {
      const fee = Math.round(b.teacherPayCents * CONFIG.feeBps / 10000);
      const txt = isLate(b) ? `It is less than ${CONFIG.cancelNoticeHours} hours before the lesson. You are not paid for it, and the Schedule Disruption Fee of ${money(fee)} applies.`
        : `The student is asked to pick a new time. If the lesson is rescheduled ${weekRule}, there is no fee. If not, the Schedule Disruption Fee of ${money(fee)} applies.`;
      if (await confirmSheet('Cancel this lesson?', (fee ? txt : 'The student is asked to pick a new time.') + ' If you are ill, use a sick day instead.', 'Cancel lesson', true)) act(() => api.cancelBooking(b.id), 'Canceled. The student has been asked to pick a new time.');
    }

    // ------------------------------------------------ student and parent
    R.lessons = async () => {
      const all = (await api.myLessons()).filter(b => b.role === 'student');
      const now = Date.now();
      const up = all.filter(b => ['confirmed', 'held'].includes(b.status) && b.end > now);
      const wait = all.filter(b => b.status === 'rebook');
      const past = all.filter(b => !up.includes(b) && !wait.includes(b)).reverse();
      const groups = await api.myGroupSessions().catch(() => []);
      const nextOf = (g) => g.starts.find(st => st + g.minutes * 60000 > now);
      P.innerHTML = `
        <div class="acct-head"><h2>Upcoming</h2><a class="btn red" href="index.html">Book a lesson</a></div>
        ${wait.length ? `<div class="cards2" style="margin-bottom:16px">${wait.map(b => `<div class="lesson alert">
            <div>${statusTag('rebook')}</div><div class="when">Pick a new time by ${esc(until(b.rebookBy, tz()))}</div>
            <div class="who">${esc(lessonName(b))} with ${esc(b.teacherName)}${b.learnerName ? ` for ${esc(b.learnerName)}` : ''}, was ${esc(fmtLong(new Date(b.start), tz()))}</div>
            <p class="mini">${b.cancelledBy === 'student' ? 'After that, the lesson is charged.' : `${esc(b.teacherName)} could not teach this lesson. We are sorry. You are never charged when a teacher cancels.`}</p>
            <div class="row-btns"><button class="btn red small" type="button" data-pick="${esc(b.id)}">Pick a new time</button>${b.cancelledBy === 'student' ? '' : `<button class="btn line small" type="button" data-back="${esc(b.id)}">Put it back in my account</button>`}</div></div>`).join('')}</div>` : ''}
        ${up.length ? `<div class="cards2">${up.map(b => `
          <div class="lesson">
            <div>${statusTag(b.status)}</div>
            <div class="when">${esc(fmtLong(new Date(b.start), tz()))}</div>
            <div class="who">${esc(lessonName(b))} with <a href="teacher.html#${esc(b.teacherSlug)}">${esc(b.teacherName)}</a>${b.learnerName ? ` for ${esc(b.learnerName)}` : ''}</div>
            ${b.status === 'held' ? `<p class="mini">Payment not finished. This time is held until ${esc(fmtTime(new Date(b.holdUntil), tz()))}.</p>` : ''}
            <div class="row-btns">
              ${b.meetLink ? `<a class="btn red small" data-join="${esc(b.id)}" href="${esc(b.meetLink)}" target="_blank" rel="noopener">Join on Google Meet</a>` : ''}
              ${b.status === 'confirmed' && b.start > now ? `<a class="btn line small" href="${gcal(b, 'English lesson with ' + b.teacherName)}" target="_blank" rel="noopener">Add to calendar</a>` : ''}
              ${b.start > now ? `<button class="btn line small" data-change="${esc(b.id)}" type="button">${b.status === 'held' ? 'Release' : 'Change or cancel'}</button>` : ''}
              ${b.status === 'confirmed' && now > b.start + CONFIG.lateMinutes * 60000 && !b.issue ? `<button class="btn line small" data-missed="${esc(b.id)}" type="button">My teacher is not here</button>` : ''}
            </div>${issueNote(b)}
          </div>`).join('')}</div>` : `<div class="empty">No upcoming lessons. <a href="index.html">Find a teacher</a>.</div>`}
        ${groups.length ? `<h2 style="margin:28px 0 12px">Group classes</h2><div class="cards2">${groups.map(g => { const nx = nextOf(g); return `<div class="lesson">
            <div><span class="tag s-confirmed">${esc(g.kind === 'course' ? 'Course' : 'Drop-in class')}</span></div>
            <div class="when">${esc(g.title)}</div>
            <div class="who">with ${esc(g.teacherName)}${g.learnerName ? ` for ${esc(g.learnerName)}` : ''}</div>
            <div class="muted">${nx ? `Next class: ${esc(fmtLong(new Date(nx), tz()))}` : 'Finished'}${g.starts.length > 1 ? ` · ${g.starts.length} classes` : ''}</div>
            <div class="row-btns">${g.meetLink && nx ? `<a class="btn red small" href="${esc(g.meetLink)}" target="_blank" rel="noopener">Join on Google Meet</a>` : ''}
              ${nx && g.kind === 'dropin' ? `<button class="btn line small" type="button" data-ecancel="${esc(g.enrollmentId)}">I can't come</button>` : ''}</div></div>`; }).join('')}</div>` : ''}
        <h2 style="margin:28px 0 12px">Past lessons</h2>
        ${past.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Teacher</th><th>Lesson</th><th>Status</th><th>Report</th></tr></thead><tbody>
          ${past.map(b => `<tr><td>${esc(fmtDay(new Date(b.start), tz()))}, ${esc(fmtTime(new Date(b.start), tz()))}</td><td>${esc(b.teacherName)}${b.learnerName ? ` (${esc(b.learnerName)})` : ''}</td><td>${esc(lessonName(b))}</td><td>${statusTag(b.status)}</td>
            <td>${b.hasReport ? `<button class="btn red small" type="button" data-report="${esc(b.id)}">View report</button>` : b.status === 'completed' ? '<span class="mini">Coming soon</span>' : ''}${issueNote(b)}${canReport(b) && ['confirmed', 'completed', 'no_show'].includes(b.status) ? `<button class="lnk2" type="button" data-missed="${esc(b.id)}">Teacher did not come?</button>` : canReport(b) && b.status === 'charged' ? `<button class="lnk2" type="button" data-dispute="${esc(b.id)}">Ask for a review</button>` : ''}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="muted">Nothing yet.</p>'}`;
      wire(all);
      P.querySelectorAll('[data-report]').forEach(x => x.addEventListener('click', () => showReport(all.find(b => b.id === x.dataset.report))));
      P.querySelectorAll('[data-ecancel]').forEach(x => x.addEventListener('click', async () => {
        const id = x.dataset.ecancel, opts = await api.moveClassOptions(id).catch(() => []);
        const s = sheet(`<h3>Can't come to this class?</h3><p>${opts.length ? 'Move your seat to another class the same week, at no charge:' : 'There is no other class at this price to move to this week.'}</p>
          ${opts.map(o => `<button class="btn line" style="display:block;width:100%;margin:0 0 8px;text-align:left" type="button" data-mv="${esc(o.id)}"><b>${esc(o.title)}</b><br>${esc(fmtLong(new Date(o.start), tz()))}</button>`).join('')}
          <p class="mini">Classes are held no matter who comes, so a seat you give up is charged.</p><div class="row-btns"><button class="btn line small" type="button" id="gv">Give up my seat</button></div>`);
        s.el.querySelectorAll('[data-mv]').forEach(m => { m.onclick = () => { s.close(); act(() => api.moveEnrollment(id, m.dataset.mv), 'Your seat has moved.'); }; });
        s.el.querySelector('#gv').onclick = async () => { s.close(); if (await confirmSheet('Give up this seat?', 'The class is charged and the seat opens for someone else.', 'Give up seat', true)) act(() => api.cancelEnrollment(id), 'Seat given up.'); };
      }));
    };

    R.packages = async () => {
      const [cr, ts] = await Promise.all([api.listCredits(), api.listTeachers()]);
      const slug = (id) => (ts.find(t => t.id === id) || {}).slug || '';
      P.innerHTML = `<h2 style="margin-bottom:12px">Packages and lesson credits</h2>
        ${cr.length ? `<div class="cards2">${cr.map(c => `<div class="lesson">
          <div class="when">${c.remaining} of ${c.total} left</div>
          <div class="who">${esc((product(c.productCode) || {}).label || 'Lesson credit')}${c.total === 1 && !/free25/.test(c.productCode) ? ' (returned lesson)' : ''} with ${esc(c.teacherName)}</div>
          <p class="mini">${c.minutes}-minute lessons. Booking with this teacher uses a credit automatically.</p>
          ${c.remaining ? `<div class="row-btns"><a class="btn red small" href="teacher.html#${esc(slug(c.teacherId))}">Book a lesson</a></div>` : ''}</div>`).join('')}</div>`
        : `<div class="empty">No packages yet. Alex's 6 and 12-lesson packages are on <a href="teacher.html#alex">his profile</a>.</div>`}`;
    };

    R.family = async () => {
      const ls = await api.listLearners();
      P.innerHTML = `<h2 style="margin-bottom:6px">My children</h2><p class="muted">We keep a first name, an age range and a level, nothing more. Children never need their own account.</p>
        ${ls.length ? `<div class="cards2">${ls.map(l => `<div class="lesson"><div class="when">${esc(l.firstName)}</div><div class="muted">${esc(l.ageGroup || '')}, ${esc(l.level || '')}</div>
          <div class="row-btns"><button class="btn line small" type="button" data-rm="${esc(l.id)}">Remove</button></div></div>`).join('')}</div>` : ''}
        <form id="addKid" class="section" novalidate><h3>Add a child</h3><div class="formgrid">
          <div><label class="f" for="kn">First name</label><input id="kn" maxlength="40" required></div>
          <div><label class="f" for="ka">Age</label><select id="ka">${CONFIG.ageGroups.filter(a => a !== 'Adult').map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
          <div><label class="f" for="kl">English level</label><select id="kl">${CONFIG.levels.map(a => `<option>${esc(a)}</option>`).join('')}</select></div></div>
          <div class="row-btns"><button class="btn red" type="submit">Add</button></div><div class="err" id="err"></div></form>`;
      $('#addKid').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await api.addLearner({ firstName: $('#kn').value.trim(), ageGroup: $('#ka').value, level: $('#kl').value }); toast('Child added.'); route(); }
        catch (x) { $('#err').textContent = errMsg(x); }
      });
      P.querySelectorAll('[data-rm]').forEach(b => b.addEventListener('click', async () => {
        if (!(await confirmSheet('Remove this child?', 'Their past lessons stay in your history.', 'Remove', true))) return;
        try { await api.removeLearner(b.dataset.rm); route(); } catch (x) { toast(errMsg(x), 'bad'); }
      }));
    };

    R.settings = async () => {
      P.innerHTML = `<form id="st" class="section" style="max-width:620px" novalidate><h3>Your details</h3>
        <label class="f" for="nm">Name</label><input id="nm" value="${esc(session.name)}" maxlength="80">
        <label class="f" for="tzs">Time zone</label><select id="tzs">${zoneList(tz()).map(z => `<option value="${esc(z)}"${z === tz() ? ' selected' : ''}>${esc(zoneLabel(z))}</option>`).join('')}</select>
        ${session.teacherId ? '' : `<label class="f">Account type</label><div class="checks"><label><input type="radio" name="at" value="self" ${session.accountType !== 'parent' ? 'checked' : ''}> Adult learner</label><label><input type="radio" name="at" value="parent" ${session.accountType === 'parent' ? 'checked' : ''}> Parent</label></div>`}
        <p class="mini">Email: ${esc(session.email)}</p>
        <div class="row-btns"><button class="btn red" type="submit">Save</button><button class="btn line" type="button" id="logout2">Log out</button></div></form>
        ${isLive() ? `<form id="pwf" class="section" style="max-width:620px" novalidate><h3>Change password</h3><label class="f" for="np">New password</label><input id="np" type="password" autocomplete="new-password" minlength="10"><div class="row-btns"><button class="btn line" type="submit">Change password</button></div><div class="err" id="pwe"></div></form>` : ''}`;
      $('#st').addEventListener('submit', async (e) => {
        e.preventDefault();
        const at = P.querySelector('input[name=at]:checked');
        try { session = await api.updateMe({ name: $('#nm').value.trim(), timeZone: $('#tzs').value, accountType: at ? at.value : undefined }); toast('Saved.'); location.reload(); }
        catch (x) { toast(errMsg(x), 'bad'); }
      });
      $('#logout2').addEventListener('click', async () => { await api.signOut(); location.href = 'index.html'; });
      const pwf = $('#pwf');
      if (pwf) pwf.addEventListener('submit', async (e) => { e.preventDefault(); try { await api.updatePassword($('#np').value); toast('Password changed.'); $('#np').value = ''; } catch (x) { $('#pwe').textContent = errMsg(x); } });
    };

    // ------------------------------------------------ teachers
    const ttz = () => (me && me.timeZone) || tz();
    R.teaching = async () => {
      const all = (await api.myLessons()).filter(b => b.role === 'teacher');
      const now = Date.now();
      const toMark = all.filter(b => b.status === 'confirmed' && b.start <= now);
      const up = all.filter(b => ['confirmed', 'held'].includes(b.status) && b.start > now);
      const wait = all.filter(b => b.status === 'rebook');
      const past = all.filter(b => ['completed', 'no_show', 'cancelled', 'charged', 'teacher_missed'].includes(b.status)).reverse().slice(0, 40);
      const sickLeft = me && me.tier === 'team' ? await api.sickDaysLeft().catch(() => 0) : null;
      const who = (b) => b.learnerName ? `${esc(b.learnerName)} <span class="muted">(${esc(b.learnerInfo || '')}, parent ${esc(b.studentName)})</span>` : esc(b.studentName);
      P.innerHTML = `
        ${me && me.status !== 'published' ? `<div class="credit-note" style="background:#FFF1D6;color:#8A5A12;margin:0 0 16px">Your profile is not public yet (${esc(me.status)}). Finish your <a href="#profile">profile</a> and <a href="#availability">availability</a>, then submit it for review.</div>` : ''}
        ${toMark.length ? `<h2 style="margin-bottom:10px">Mark these lessons</h2><div class="cards2" style="margin-bottom:24px">${toMark.map(b => `<div class="lesson">
          <div class="when">${esc(fmtLong(new Date(b.start), ttz()))}</div><div>${who(b)}</div><div class="muted">${esc(lessonName(b))}</div>
          <div class="row-btns"><button class="btn red small" data-mark="completed" data-id="${esc(b.id)}" type="button">Completed</button><button class="btn line small" data-mark="no_show" data-id="${esc(b.id)}" type="button">Student did not come</button></div></div>`).join('')}</div>` : ''}
        ${wait.length ? `<h2 style="margin-bottom:10px">Waiting for a new time</h2><div class="cards2" style="margin-bottom:24px">${wait.map(b => `<div class="lesson"><div>${statusTag('rebook')} ${b.excused ? '<span class="tag s-completed">No fee</span>' : b.feeCents ? `<span class="tag s-no_show">Fee ${money(b.feeCents)}</span>` : ''}</div>
          <div class="when">Was ${esc(fmtLong(new Date(b.start), ttz()))}</div><div>${who(b)}</div><p class="mini">${b.cancelledBy === 'student' ? 'The student canceled. If they do not rebook in time, the lesson is charged and you are paid.' : 'You canceled. ' + (b.excused || b.feeCents ? 'The student is choosing a new time.' : `No fee if the student rebooks before ${esc(until(b.rebookBy, ttz()))}.`)}</p></div>`).join('')}</div>` : ''}
        <div class="acct-head"><h2>Upcoming lessons</h2>${sickLeft === null ? '' : `<button class="btn line small" type="button" id="sick">I'm ill: use a sick day (${sickLeft} left)</button>`}</div>
        ${up.length ? `<div class="cards2">${up.map(b => `<div class="lesson">
          <div>${statusTag(b.status)} ${b.recordOk ? '<span class="tag s-completed">Recording OK</span>' : ''}</div>
          <div class="when">${esc(fmtLong(new Date(b.start), ttz()))}</div>
          <div>${who(b)}</div><div class="muted">${esc(lessonName(b))}</div>
          <div class="row-btns">${b.meetLink ? `<a class="btn red small" data-join="${esc(b.id)}" href="${esc(b.meetLink)}" target="_blank" rel="noopener">Open Google Meet</a>` : ''}
          ${b.status === 'confirmed' ? `<button class="btn line small" type="button" data-tcancel="${esc(b.id)}">Cancel</button>` : ''}</div></div>`).join('')}</div>`
          : `<div class="empty">No upcoming lessons yet. Students see your open times as soon as your profile is live.</div>`}
        <p class="mini">Times shown in your teaching time zone: ${esc(zoneLabel(ttz()))}.</p>
        <h2 style="margin:28px 0 12px">Recent lessons</h2>
        ${past.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Student</th><th>Lesson</th><th>Status</th><th>Report</th></tr></thead><tbody>${past.map(b => `<tr><td>${esc(fmtDay(new Date(b.start), ttz()))}, ${esc(fmtTime(new Date(b.start), ttz()))}</td><td>${who(b)}</td><td>${esc(lessonName(b))}</td><td>${statusTag(b.status)}${b.feeCents ? `<div class="mini" style="margin:2px 0 0">Fee ${money(b.feeCents)}</div>` : ''}${issueNote(b)}${!b.issue && b.feeCents && canReport(b) ? `<button class="lnk2" type="button" data-dispute="${esc(b.id)}">Ask for a review</button>` : ''}</td>
          <td>${b.status === 'completed' ? `<button class="btn ${b.hasReport ? 'line' : 'red'} small" type="button" data-wr="${esc(b.id)}">${b.hasReport ? 'Edit report' : 'Write report'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nothing yet.</p>'}`;
      P.querySelectorAll('[data-wr]').forEach(x => x.addEventListener('click', () => editReport(all.find(b => b.id === x.dataset.wr))));
      P.querySelectorAll('[data-mark]').forEach(b => b.addEventListener('click', async () => { try { await api.markLesson(b.dataset.id, b.dataset.mark); toast('Saved.'); route(); } catch (e) { toast(errMsg(e), 'bad'); } }));
      wire(all);
      const sk = $('#sick'); if (sk) sk.addEventListener('click', () => {
        const dk = (d) => { const p = partsIn(new Date(Date.now() + d * 86400000), ttz()); return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`; };
        const s = sheet(`<h3>Use a sick day</h3><p>We hope you feel better soon. A sick day covers all of your lessons that day. There is no fee and no free lesson to teach; the lessons are not paid. Students are asked to choose a new time.</p><p class="mini">You have ${sickLeft} of ${CONFIG.sickDays} left for these three months.</p>
          <div class="row-btns"><button class="btn red" type="button" data-d="${dk(0)}">Today</button><button class="btn line" type="button" data-d="${dk(1)}">Tomorrow</button></div><div class="err" id="se"></div>`);
        s.el.querySelectorAll('[data-d]').forEach(x => { x.onclick = async () => { try { const n = await api.takeSickDay(x.dataset.d); s.close(); toast(`Sick day saved. ${n} lesson${n === 1 ? '' : 's'} moved to a new time.`); route(); } catch (e) { s.el.querySelector('#se').textContent = errMsg(e); } }; });
      });
    };

    R.profile = async () => {
      const t = await api.getMyTeacher();
      const stText = { draft: 'Draft: only you can see it.', pending: 'Waiting for review by Alex.', published: 'Live: students can see and book you.', hidden: 'Hidden by the school. Edit and submit again.' }[t.status];
      P.innerHTML = `
        <div class="acct-head"><div><span class="tag st-${esc(t.status)}">${esc(t.status)}</span> <span class="muted">${esc(stText)}</span></div>
          <div class="row-btns" style="margin:0"><a class="btn line" href="teacher.html#${esc(t.slug)}">View my public profile</a>${t.status === 'draft' || t.status === 'hidden' ? '<button class="btn navy" type="button" id="submit">Submit for review</button>' : ''}</div></div>
        ${t.waiting ? '<div class="credit-note" style="background:#FFF1D6;color:#8A5A12;margin:0 0 16px">Your latest changes are waiting for Alex. Students still see your approved profile until then.</div>' : t.status === 'published' && !isAdmin ? '<p class="mini" style="margin:0 0 14px">Alex approves every change to your name, photo, video and text before students see it.</p>' : ''}
        <form id="pf" novalidate>
          <div class="section"><h3>Photo and basics</h3>
            <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><span id="avPrev">${avatar(t, 88)}</span><div><label class="btn line small" for="ph" style="cursor:pointer">Choose a photo</label><input id="ph" type="file" accept="image/*" class="hide"><p class="mini">A clear, friendly face photo. It is resized to 400 pixels.</p></div></div>
            <div class="formgrid">
              <div><label class="f" for="dn">Display name</label><input id="dn" value="${esc(t.name)}" maxlength="60"></div>
              <div><label class="f" for="co">Country</label><input id="co" value="${esc(t.country)}" maxlength="60"></div>
              <div class="full"><label class="f" for="hl">Headline (one line students see first)</label><input id="hl" value="${esc(t.headline)}" maxlength="90" placeholder="Patient, playful lessons for young learners"></div>
              <div class="full"><label class="f" for="lg">Languages you speak, separated by commas</label><input id="lg" value="${esc(t.languages.join(', '))}"></div>
            </div></div>
          <div class="section"><h3>Introduction video</h3>
            <p class="mini" style="margin-top:0">One to two minutes, camera on, speaking naturally. Paste a YouTube, Vimeo, Loom or Google Drive link. Once approved, the school posts it on our own channel.</p>
            <label class="f" for="vu">Video link</label><input id="vu" type="url" value="${esc(t.videoUrl)}" placeholder="https://">
            <div id="vprev" style="margin-top:12px;max-width:560px">${videoBlock(t)}</div></div>
          <div class="section"><h3>Your write-up</h3>
            <label class="f" for="ab">Who you are, how you teach, what a first lesson looks like</label><textarea id="ab" maxlength="4000">${esc(t.about)}</textarea>
            <p class="mini"><span id="abc">${t.about.length}</span> characters. At least 120 before review.</p></div>
          <div class="section"><h3>What you teach</h3>
            <div class="checks">${CONFIG.specialties.map(s => `<label><input type="checkbox" name="sp" value="${esc(s)}" ${t.specialties.includes(s) ? 'checked' : ''}> ${esc(s)}</label>`).join('')}</div>
            ${t.tier === 'founder' ? '<p class="mini">Founder lessons are 50 minutes, with a 60-minute demo.</p>' : `<label class="f">Lesson lengths you offer</label><div class="checks">${[25, 50].map(m => `<label><input type="checkbox" name="ln" value="${m}" ${t.lengths.includes(m) ? 'checked' : ''}> ${m} minutes</label>`).join('')}</div>`}</div>
          <div class="section"><h3>Private details</h3>
            <label class="f" for="ml">Your Google Meet link (only booked students see it)</label><input id="ml" type="url" value="${esc(t.meetLink || '')}" placeholder="https://meet.google.com/...">
            <p class="mini">In Google Meet, choose New meeting, then Create a meeting for later, and paste that link. Use the same link for every lesson.</p></div>
          <div class="bar-actions"><button class="btn red" type="submit">Save profile</button><span class="mini" id="saved"></span></div>
        </form>`;
      let photo = t.photo || null;
      $('#ab').addEventListener('input', () => { $('#abc').textContent = $('#ab').value.length; });
      $('#vu').addEventListener('change', () => { $('#vprev').innerHTML = videoBlock({ name: t.name, videoUrl: $('#vu').value.trim() }); wireVideos($('#vprev')); });
      wireVideos(P);
      $('#ph').addEventListener('change', async () => {
        const f = $('#ph').files[0]; if (!f) return;
        try {
          const blob = await resizeImage(f, 400);
          photo = await api.uploadPhoto(blob);
          $('#avPrev').innerHTML = avatar({ ...t, photo }, 88);
          toast('Photo ready. Save your profile to keep it.');
        } catch (e) { toast(errMsg(e), 'bad'); }
      });
      async function save() {
        const patch = {
          name: $('#dn').value.trim(), country: $('#co').value.trim(), headline: $('#hl').value.trim(),
          languages: $('#lg').value.split(',').map(s => s.trim()).filter(Boolean), videoUrl: $('#vu').value.trim(), about: $('#ab').value.trim(),
          specialties: $$('input[name=sp]:checked', P).map(i => i.value), meetLink: $('#ml').value.trim(), photo,
        };
        if (t.tier !== 'founder') patch.lengths = $$('input[name=ln]:checked', P).map(i => +i.value);
        if (patch.meetLink && !/^https:\/\/meet\.google\.com\//.test(patch.meetLink)) throw new Error('The Meet link should start with https://meet.google.com/');
        await api.saveMyTeacher(patch);
        $('#saved').textContent = 'Saved.';
      }
      $('#pf').addEventListener('submit', async (e) => {
        e.preventDefault();
        try { await save(); const t2 = await api.getMyTeacher(); toast(t2.waiting ? 'Sent to Alex for approval.' : 'Profile saved.'); if (t2.waiting !== t.waiting) route(); } catch (x) { toast(errMsg(x), 'bad'); }
      });
      const sub = $('#submit');
      if (sub) sub.addEventListener('click', async () => {
        try { await save(); if (!(await signSheet(api, 'teacher', session.name))) return; await api.submitForReview(); toast('Sent for review. Alex will check it soon.'); route(); }
        catch (x) { toast(errMsg(x), 'bad'); }
      });
    };

    R.availability = async () => {
      const t = await api.getMyTeacher();
      let zone = t.timeZone;
      const on = new Set();
      for (const r of t.rules) for (let m = toMin(r.start); m < toMin(r.end); m += 30) on.add(`${r.dow}-${m / 30}`);
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
      const label = (i) => i % 2 ? '' : new Intl.DateTimeFormat('en-US', { hour: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(2020, 0, 1, i / 2)));
      P.innerHTML = `
        <div class="acct-head"><div><h2>Weekly open hours</h2><p class="muted" style="margin:4px 0 0">Tap or drag to mark when students can book you. Students see these times in their own time zone.</p></div></div>
        <div class="av-tools">
          <label for="az" class="mini" style="margin:0">Your time zone</label>
          <select id="az" style="width:auto">${zoneList(zone).map(z => `<option value="${esc(z)}"${z === zone ? ' selected' : ''}>${esc(zoneLabel(z))}</option>`).join('')}</select>
          <button class="btn line small" type="button" id="copyMon">Copy Monday to Tue to Fri</button>
          <button class="btn line small" type="button" id="clear">Clear all</button>
          <span class="legend"><span><i></i>Open</span><span id="hrs"></span></span>
        </div>
        <div class="grid-wrap" id="gw"><div class="agrid" id="ag">
          <div class="hd"></div>${days.map(d => `<div class="hd">${d}</div>`).join('')}
          ${[...Array(48)].map((_, i) => `<div class="tm">${label(i)}</div>${days.map((d, di) => `<div class="c ${i % 2 ? '' : 'hour'} ${on.has(`${di + 1}-${i}`) ? 'on' : ''}" data-k="${di + 1}-${i}" role="button" aria-label="${d} ${toHHMM(i * 30)}"></div>`).join('')}`).join('')}
        </div></div>
        <div class="bar-actions"><button class="btn red" type="button" id="saveAv">Save open hours</button><span class="mini">Lessons already booked are not affected.</span></div>
        <div class="section" style="margin-top:26px"><h3>Time off</h3><p class="mini" style="margin-top:0">Holidays and days away. Students cannot book these days.</p>
          <div id="offList"></div>
          <div class="formgrid" style="margin-top:6px"><div><label class="f" for="o1">First day away</label><input id="o1" type="date"></div><div><label class="f" for="o2">Last day away</label><input id="o2" type="date"></div>
          <div class="full"><label class="f" for="on">Note (only you see it)</label><input id="on" maxlength="80"></div></div>
          <div class="row-btns"><button class="btn line" type="button" id="addOff">Add time off</button></div></div>`;
      const gw = $('#gw'); gw.scrollTop = 22 * 12; // start the view near 6 AM
      const hrs = () => { $('#hrs').textContent = `${on.size / 2} hours a week`; }; hrs();
      let painting = null;
      const setCell = (c, val) => { const k = c.dataset.k; if (val) on.add(k); else on.delete(k); c.classList.toggle('on', val); };
      $('#ag').addEventListener('pointerdown', (e) => {
        const c = e.target.closest('.c'); if (!c) return;
        painting = !c.classList.contains('on'); setCell(c, painting); hrs();
        if (e.pointerType === 'mouse') e.preventDefault(); else painting = null;
      });
      $('#ag').addEventListener('pointerover', (e) => { if (painting === null) return; const c = e.target.closest('.c'); if (c) { setCell(c, painting); hrs(); } });
      addEventListener('pointerup', () => { painting = null; });
      $('#copyMon').addEventListener('click', () => {
        for (let d = 2; d <= 5; d++) for (let i = 0; i < 48; i++) { const v = on.has(`1-${i}`); const c = P.querySelector(`[data-k="${d}-${i}"]`); setCell(c, v); }
        hrs();
      });
      $('#clear').addEventListener('click', () => { P.querySelectorAll('.c.on').forEach(c => setCell(c, false)); hrs(); });
      $('#az').addEventListener('change', () => { zone = $('#az').value; });
      $('#saveAv').addEventListener('click', async () => {
        const rules = [];
        for (let d = 1; d <= 7; d++) {
          let i = 0;
          while (i < 48) {
            if (!on.has(`${d}-${i}`)) { i++; continue; }
            let j = i; while (j < 48 && on.has(`${d}-${j}`)) j++;
            rules.push({ dow: d, start: toHHMM(i * 30), end: j === 48 ? '24:00' : toHHMM(j * 30) });
            i = j;
          }
        }
        try { await api.saveMyRules(rules); if (zone !== t.timeZone) await api.saveMyTeacher({ timeZone: zone }); toast('Open hours saved.'); }
        catch (e) { toast(errMsg(e), 'bad'); }
      });
      const renderOff = (list) => {
        $('#offList').innerHTML = list.length ? `<div class="scroll"><table class="tbl"><tbody>${list.map(o => `<tr><td>${esc(fmtDay(new Date(o.start), zone))} to ${esc(fmtDay(new Date(o.end - 1), zone))}</td><td>${esc(o.note || '')}</td><td class="num"><button class="btn line small" type="button" data-off="${esc(o.id)}">Remove</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No time off planned.</p>';
        P.querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', async () => { await api.removeTimeOff(b.dataset.off); const t2 = await api.getMyTeacher(); renderOff(t2.timeOff); }));
      };
      renderOff(t.timeOff.filter(o => o.end > Date.now()));
      $('#addOff').addEventListener('click', async () => {
        const a = $('#o1').value, b = $('#o2').value || $('#o1').value;
        if (!a) return toast('Choose the first day away.', 'bad');
        const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
        const end = addDays(y2, m2, d2, 1);
        try {
          await api.addTimeOff({ start: zonedToUtc(y1, m1, d1, 0, 0, zone).getTime(), end: zonedToUtc(end.y, end.m, end.d, 0, 0, zone).getTime(), note: $('#on').value.trim() });
          const t2 = await api.getMyTeacher(); renderOff(t2.timeOff.filter(o => o.end > Date.now())); toast('Time off added.');
        } catch (e) { toast(errMsg(e), 'bad'); }
      });
    };

    const months = () => {
      const p = partsIn(new Date(), 'Asia/Manila');
      return [...Array(6)].map((_, i) => { let m = p.m - i, y = p.y; while (m < 1) { m += 12; y--; } return { v: `${y}-${String(m).padStart(2, '0')}`, l: fmtMonth(y, m) }; });
    };

    R.earnings = async () => {
      const ms = months();
      P.innerHTML = `<div class="acct-head"><h2>Earnings</h2><select id="mo" style="width:auto">${ms.map(m => `<option value="${m.v}">${esc(m.l)}</option>`).join('')}</select></div><div id="earn"></div>`;
      const draw = async () => {
        const r = await api.myEarnings($('#mo').value);
        $('#earn').innerHTML = `<div class="stat"><div><b>${r.rows.length}</b><span>Lessons paid</span></div><div><b>${money(r.totalCents)}</b><span>${r.fees.length ? `Earned, after ${money(r.fees.reduce((a, f) => a + f.cents, 0))} in fees` : 'Earned this month'}</span></div>
          <div><b>${r.paidAt ? 'Paid' : 'Not paid yet'}</b><span>${r.paidAt ? esc(fmtDay(new Date(r.paidAt), ttz())) : 'Paid monthly, after the month ends'}</span></div></div>
          ${r.rows.length || r.fees.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Date</th><th>Lesson</th><th class="num">Pay</th></tr></thead><tbody>${r.rows.map(b => `<tr><td>${esc(fmtDay(new Date(b.start), ttz()))}, ${esc(fmtTime(new Date(b.start), ttz()))}</td><td>${esc(lessonName(b))}${b.status === 'no_show' ? ' (student absent)' : b.status === 'charged' ? ' (student canceled late)' : ''}</td><td class="num">${money(b.teacherPayCents)}</td></tr>`).join('')}${r.fees.map(f => `<tr><td>${esc(fmtDay(new Date(f.start), ttz()))}</td><td>Schedule Disruption Fee</td><td class="num">-${money(f.cents)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No completed lessons this month. Mark lessons as completed under Teaching.</p>'}`;
      };
      $('#mo').addEventListener('change', draw); await draw();
    };

    // ------------------------------------------------ admin
    R.teachers = async () => {
      const ts = (await api.adminTeachers()).sort((a, b) => (b.status === 'pending') - (a.status === 'pending'));
      P.innerHTML = `<div class="acct-head"><div><h2>Teachers</h2><p class="muted" style="margin:4px 0 0">Profiles waiting for review are at the top. Watch the video and read the write-up before publishing.</p></div><a class="btn line" href="#invites">Invite a teacher</a></div>
        <div class="scroll"><table class="tbl"><thead><tr><th>Teacher</th><th>Status</th><th>Lessons</th><th>Open hours</th><th>Actions</th></tr></thead><tbody>
        ${ts.map(t => `<tr><td><div style="display:flex;gap:10px;align-items:center">${avatar(t, 40)}<div><b>${esc(t.name || '(no name yet)')}</b><div class="mini" style="margin:0">${esc(t.tier)}${t.sample ? ', sample' : ''}${t.videoUrl ? ', has video' : ', no video'}${t.tier === 'team' ? (t.signed ? ', agreement signed' : ', agreement not signed') : ''}</div></div></div></td>
          <td><span class="tag st-${esc(t.status)}">${esc(t.status)}</span>${t.changes ? ' <a href="#inbox" class="mini">changes waiting</a>' : ''}</td><td>${esc(t.lengths.join(' and '))} min</td><td>${t.ruleCount ? 'Set' : 'None'}</td>
          <td><div class="row-btns" style="margin:0"><a class="btn line small" href="teacher.html#${esc(t.slug)}">View</a>
            ${t.status !== 'published' ? `<button class="btn red small" type="button" data-st="published" data-id="${esc(t.id)}">Publish</button>` : `<button class="btn line small" type="button" data-st="hidden" data-id="${esc(t.id)}">Hide</button>`}
            ${t.status === 'pending' ? `<button class="btn line small" type="button" data-st="draft" data-id="${esc(t.id)}">Send back</button>` : ''}</div></td></tr>`).join('')}
        </tbody></table></div>`;
      P.querySelectorAll('[data-st]').forEach(b => b.addEventListener('click', async () => { try { await api.adminSetStatus(b.dataset.id, b.dataset.st); toast('Updated.'); route(); } catch (e) { toast(errMsg(e), 'bad'); } }));
    };

    R.classes = async () => {
      const list = await api.myTeachingClasses();
      const G = CONFIG.groups;
      const d0 = new Date(Date.now() + 3 * 86400000); const p0 = partsIn(d0, ttz());
      const dateVal = `${p0.y}-${String(p0.m).padStart(2, '0')}-${String(p0.d).padStart(2, '0')}`;
      P.innerHTML = `<h2 style="margin-bottom:6px">Group classes</h2>
        <p class="muted">Up to ${G.maxStudents} students, ${G.minutes} minutes. New classes go to Alex for approval before students can book. Pay: ${money(G.teacherPayPerClass)} a class plus ${money(G.teacherPayPerStudent)} for each student${G.proposed ? ' (proposed)' : ''}.</p>
        <form id="cf" class="section" novalidate><h3>Create a class</h3><div class="formgrid">
          <div><label class="f" for="ck">Type</label><select id="ck"><option value="dropin">Drop-in class (one class)</option><option value="course">Course (same time every week)</option></select></div>
          <div><label class="f" for="cw">Weeks (courses)</label><input id="cw" type="number" min="2" max="16" value="${G.courseWeeks}"></div>
          <div class="full"><label class="f" for="ct">Title</label><input id="ct" maxlength="80" placeholder="Speaking Club: Animals and Adventures"></div>
          <div class="full"><label class="f" for="ca">What students will do</label><textarea id="ca" maxlength="1200" style="min-height:90px"></textarea></div>
          <div><label class="f" for="cu">Who it is for</label><select id="cu">${G.audiences.map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
          <div><label class="f" for="cl">Level</label><select id="cl">${CONFIG.levels.filter(l => l !== 'Not sure').map(a => `<option>${esc(a)}</option>`).join('')}</select></div>
          <div><label class="f" for="cd">First class date</label><input id="cd" type="date" value="${dateVal}"></div>
          <div><label class="f" for="ch">Start time (${esc(ttz().replace(/_/g, ' '))})</label><input id="ch" type="time" value="16:00" step="1800"></div>
        </div><div class="row-btns"><button class="btn red" type="submit">Send to Alex for approval</button></div><div class="err" id="cerr"></div></form>
        <h3 style="margin:24px 0 10px">My classes</h3>
        ${list.length ? `<div class="cards2">${list.map(c => `<div class="lesson">
          <div><span class="tag st-${c.status === 'published' ? 'published' : c.status === 'pending' ? 'pending' : 'hidden'}">${esc(c.status)}</span> <span class="chip">${esc(c.kind === 'course' ? 'Course' : 'Drop-in')}</span></div>
          <div class="when">${esc(c.title)}</div>
          <div class="muted">${esc(c.audience)} · ${esc(c.level)} · ${c.starts.length} class${c.starts.length === 1 ? '' : 'es'}, first ${esc(fmtLong(new Date(c.starts[0]), ttz()))}</div>
          <div><b>${c.roster.length} of ${c.capacity} booked</b>${c.roster.length ? `: ${esc(c.roster.join(', '))}` : ''}</div>
          ${c.status !== 'cancelled' ? `<div class="row-btns"><button class="btn line small" type="button" data-cc="${esc(c.id)}">Cancel class</button></div>` : ''}</div>`).join('')}</div>` : '<p class="muted">No classes yet.</p>'}`;
      $('#cf').addEventListener('submit', async (e) => {
        e.preventDefault(); $('#cerr').textContent = '';
        const [y, m, d] = ($('#cd').value || '').split('-').map(Number); const [hh, mm] = ($('#ch').value || '').split(':').map(Number);
        if (!y || isNaN(hh)) { $('#cerr').textContent = 'Choose the date and start time.'; return; }
        try {
          await api.createClass({ kind: $('#ck').value, title: $('#ct').value.trim(), about: $('#ca').value.trim(), audience: $('#cu').value, level: $('#cl').value,
            firstStart: zonedToUtc(y, m, d, hh, mm || 0, ttz()).getTime(), weeks: $('#cw').value });
          toast('Sent to Alex for approval.'); route();
        } catch (x) { $('#cerr').textContent = errMsg(x); }
      });
      P.querySelectorAll('[data-cc]').forEach(b => b.addEventListener('click', async () => {
        if (!(await confirmSheet('Cancel this class?', 'Classes are held no matter how many students come, so cancel only if you truly cannot teach it. Every student who booked is refunded.', 'Cancel class', true))) return;
        try { await api.cancelClass(b.dataset.cc); toast('Class canceled.'); route(); } catch (e) { toast(errMsg(e), 'bad'); }
      }));
    };

    R.allclasses = async () => {
      const list = await api.adminClasses();
      P.innerHTML = `<h2 style="margin-bottom:6px">Group classes</h2><p class="muted">Classes waiting for approval are at the top. Classes are held no matter how many students book.</p>
        ${list.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Class</th><th>Teacher</th><th>First class</th><th>Booked</th><th>Status</th><th>Actions</th></tr></thead><tbody>
        ${list.map(c => `<tr><td><b>${esc(c.title)}</b><div class="mini" style="margin:0">${esc(c.kind === 'course' ? `Course, ${c.starts.length} classes` : 'Drop-in')} · ${esc(c.audience)} · ${money(c.priceCents)}</div></td>
          <td>${esc(c.teacherName)}</td><td>${c.starts.length ? esc(fmtDay(new Date(c.starts[0]), tz())) + ', ' + esc(fmtTime(new Date(c.starts[0]), tz())) : ''}</td>
          <td>${c.seatsTaken} of ${c.capacity}</td><td><span class="tag st-${c.status === 'published' ? 'published' : c.status === 'pending' ? 'pending' : 'hidden'}">${esc(c.status)}</span></td>
          <td><div class="row-btns" style="margin:0">${c.status === 'pending' ? `<button class="btn red small" type="button" data-cs="published" data-id="${esc(c.id)}">Publish</button>` : ''}
            ${c.status !== 'cancelled' ? `<button class="btn line small" type="button" data-cs="cancelled" data-id="${esc(c.id)}">Cancel</button>` : ''}</div></td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">No classes yet.</p>'}`;
      P.querySelectorAll('[data-cs]').forEach(b => b.addEventListener('click', async () => {
        if (b.dataset.cs === 'cancelled' && !(await confirmSheet('Cancel this class?', 'Every student who booked is refunded.', 'Cancel class', true))) return;
        try { await api.adminSetClassStatus(b.dataset.id, b.dataset.cs); toast('Updated.'); route(); } catch (e) { toast(errMsg(e), 'bad'); }
      }));
    };

    R.bookings = async () => {
      const rows = await api.adminBookings();
      const now = Date.now();
      const up = rows.filter(b => b.end > now && b.status !== 'cancelled');
      const table = (list) => `<div class="scroll"><table class="tbl"><thead><tr><th>When (${esc(tz().replace(/_/g, ' '))})</th><th>Teacher</th><th>Student</th><th>Lesson</th><th>Status</th><th class="num">Price</th></tr></thead><tbody>
        ${list.map(b => `<tr><td>${esc(fmtDay(new Date(b.start), tz()))}, ${esc(fmtTime(new Date(b.start), tz()))}</td><td>${esc(b.teacherName)}</td><td>${esc(b.studentName)}${b.learnerName ? ` for ${esc(b.learnerName)}` : ''}<div class="mini" style="margin:0">${esc(b.studentEmail || '')}</div></td><td>${esc(lessonName(b))}</td><td>${statusTag(b.status)}</td><td class="num">${b.paidBy === 'credit' ? 'Package' : money(b.priceCents)}</td></tr>`).join('')}</tbody></table></div>`;
      P.innerHTML = `<h2 style="margin-bottom:10px">Upcoming (${up.length})</h2>${up.length ? table(up) : '<p class="muted">None.</p>'}
        <h2 style="margin:26px 0 10px">Last 31 days</h2>${table(rows.filter(b => !up.includes(b)).reverse())}`;
    };

    R.payouts = async () => {
      const ms = months();
      P.innerHTML = `<div class="acct-head"><div><h2>Teacher payouts</h2><p class="muted" style="margin:4px 0 0">Lessons taught, student absences and late cancellations, less any fees. Months follow Philippine time. Pay: 25 minutes ${money(product('team_25').teacherPay)}, 50 minutes ${money(product('team_50').teacherPay)}.</p></div>
        <select id="mo" style="width:auto">${ms.map((m, i) => `<option value="${m.v}" ${i === 0 ? 'selected' : ''}>${esc(m.l)}</option>`).join('')}</select></div><div id="pay"></div>`;
      const draw = async () => {
        const month = $('#mo').value;
        const rows = await api.adminPayouts(month);
        const total = rows.reduce((a, r) => a + r.amountCents, 0);
        const csv = 'Teacher,Lessons,Minutes,Fees USD,Amount USD,Paid\n' + rows.map(r => [r.name, r.lessons, r.minutes, ((r.feesCents || 0) / 100).toFixed(2), (r.amountCents / 100).toFixed(2), r.paidAt ? new Date(r.paidAt).toISOString().slice(0, 10) : ''].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        $('#pay').innerHTML = `<div class="stat"><div><b>${rows.length}</b><span>Teachers to pay</span></div><div><b>${money(total)}</b><span>Total for the month</span></div><div><b>${rows.filter(r => r.paidAt).length} of ${rows.length}</b><span>Marked paid</span></div></div>
          ${rows.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Teacher</th><th class="num">Lessons</th><th class="num">Minutes</th><th class="num">Fees</th><th class="num">Amount</th><th>Paid</th></tr></thead><tbody>
          ${rows.map(r => `<tr><td>${esc(r.name)}</td><td class="num">${r.lessons}</td><td class="num">${r.minutes}</td><td class="num">${r.feesCents ? '-' + money(r.feesCents) : ''}</td><td class="num">${money(r.amountCents)}</td><td>${r.paidAt ? esc(fmtDay(new Date(r.paidAt), tz())) : `<button class="btn red small" type="button" data-paid="${esc(r.teacherId)}" data-amt="${r.amountCents}">Mark paid</button>`}</td></tr>`).join('')}
          </tbody></table></div><div class="row-btns"><button class="btn line small" type="button" id="csv">Copy as spreadsheet rows</button></div><textarea id="csvBox" class="hide" readonly style="min-height:120px;margin-top:10px">${esc(csv)}</textarea>` : '<p class="muted">No completed team lessons this month.</p>'}`;
        P.querySelectorAll('[data-paid]').forEach(b => b.addEventListener('click', async () => {
          if (!(await confirmSheet('Mark as paid?', 'Do this after you send the money by Wise or PayPal.', 'Mark paid'))) return;
          await api.adminMarkPaid(b.dataset.paid, month, +b.dataset.amt); toast('Marked paid.'); draw();
        }));
        const c = $('#csv');
        if (c) c.addEventListener('click', async () => { try { await navigator.clipboard.writeText(csv); toast('Copied. Paste into Google Sheets.'); } catch (e) { $('#csvBox').classList.remove('hide'); $('#csvBox').select(); } });
      };
      $('#mo').addEventListener('change', draw); await draw();
    };

    // ------------------------------------------------ everything waiting for Alex, in one place
    R.inbox = async () => {
      const [ts, issues, cls] = await Promise.all([api.adminTeachers(), api.adminIssues(), api.adminClasses()]);
      const ch = ts.filter(t => t.changes), nw = ts.filter(t => t.status === 'pending'), op = issues.filter(i => i.status === 'open'), pc = cls.filter(c => c.status === 'pending');
      const F = { name: 'Name', headline: 'Headline', country: 'Country', languages: 'Languages', about: 'Write-up', specialties: 'Teaches', videoUrl: 'Video', photo: 'Photo' };
      const val = (k, v) => k === 'photo' ? (v ? `<img src="${esc(v)}" alt="" width="72" height="72" class="av">` : 'None') : k === 'videoUrl' ? (v ? `<a href="${esc(/^https:/.test(v) ? v : '#')}" target="_blank" rel="noopener">${esc(v)}</a>` : 'None') : esc(Array.isArray(v) ? v.join(', ') : v || 'None');
      const at = (ms) => ms ? esc(fmtTime(new Date(ms), tz())) : 'never joined';
      P.innerHTML = `<h2 style="margin-bottom:4px">Needs you</h2><p class="muted">Nothing a teacher writes or records is public until you approve it here.</p>
        ${ch.length + nw.length + op.length + pc.length ? '' : '<div class="empty">All clear. Nothing is waiting.</div>'}
        ${op.map(i => `<div class="section"><h3>${i.kind === 'teacher_missed' ? 'A student says the teacher did not come' : i.side === 'teacher' ? 'A teacher asks for a review' : 'A student asks for a review'}</h3>
          <p style="margin:0">${esc(i.teacherName)} and ${esc(i.learnerName ? `${i.learnerName} (parent ${i.studentName})` : i.studentName)}, ${esc(fmtLong(new Date(i.start), tz()))}, ${i.minutes} minutes. ${statusTag(i.bookingStatus)}</p>
          ${i.note ? `<p class="quote">${esc(i.note)}</p>` : ''}<p class="mini">Pressed Join: teacher <b>${at(i.teacherJoined)}</b>, student <b>${at(i.studentJoined)}</b>.${i.feeCents ? ` Fee on this lesson: ${money(i.feeCents)}.` : ''}</p>
          <label class="f" for="rp-${esc(i.id)}">Your reply (they see this)</label><input id="rp-${esc(i.id)}" maxlength="400">
          <div class="row-btns"><button class="btn red small" type="button" data-iss="${esc(i.id)}" data-v="1">${i.kind === 'teacher_missed' ? 'Teacher missed it: return the lesson and add a free 25 minutes' : i.side === 'teacher' ? 'Waive the fee' : 'Return the lesson'}</button><button class="btn line small" type="button" data-iss="${esc(i.id)}" data-v="">No change</button></div></div>`).join('')}
        ${ch.map(t => `<div class="section"><h3>${esc(t.name)} changed a live profile</h3>${Object.entries(t.changes).map(([k, v]) => `<div class="diff"><b>${esc(F[k] || k)}</b><div><span class="mini">Now</span><p>${val(k, t[k])}</p></div><div class="new"><span class="mini">New</span><p>${val(k, v)}</p></div></div>`).join('')}
          ${'videoUrl' in t.changes ? `<label class="f" for="sv-${esc(t.id)}">School video link (post the video on our channel, then paste that link)</label><input id="sv-${esc(t.id)}" type="url" placeholder="https://youtu.be/...">` : ''}
          <div class="row-btns"><button class="btn red small" type="button" data-chg="${esc(t.id)}" data-v="1">Approve</button><button class="btn line small" type="button" data-chg="${esc(t.id)}" data-v="">Decline</button></div></div>`).join('')}
        ${nw.map(t => `<div class="section"><h3>New teacher: ${esc(t.name)}</h3><p style="margin:0">${esc(t.headline)}. ${t.videoUrl ? 'Video added' : 'No video'}, ${t.ruleCount ? 'open hours set' : 'no open hours'}, ${t.signed ? 'agreement signed' : 'agreement not signed'}.</p>
          <div class="row-btns"><a class="btn line small" href="teacher.html#${esc(t.slug)}">Read the profile</a><button class="btn red small" type="button" data-pub="${esc(t.id)}" data-v="published">Publish</button><button class="btn line small" type="button" data-pub="${esc(t.id)}" data-v="draft">Send back</button></div></div>`).join('')}
        ${pc.map(c => `<div class="section"><h3>New group class: ${esc(c.title)}</h3><p style="margin:0">${esc(c.teacherName)}, ${esc(c.audience)}, ${c.starts.length ? esc(fmtLong(new Date(c.starts[0]), tz())) : ''}, ${money(c.priceCents)}.</p>
          <div class="row-btns"><button class="btn red small" type="button" data-cls="${esc(c.id)}" data-v="published">Publish</button><button class="btn line small" type="button" data-cls="${esc(c.id)}" data-v="cancelled">Decline</button></div></div>`).join('')}`;
      const on = (k, fn) => P.querySelectorAll(`[data-${k}]`).forEach(x => x.addEventListener('click', () => act(() => fn(x.dataset[k], x.dataset.v), 'Done.')));
      on('iss', (id, v) => api.decideIssue(id, !!v, document.getElementById('rp-' + id).value.trim()));
      on('chg', (id, v) => { const f = document.getElementById('sv-' + id); return api.adminDecideChanges(id, !!v, f && f.value.trim()); });
      on('pub', (id, v) => api.adminSetStatus(id, v)); on('cls', (id, v) => api.adminSetClassStatus(id, v));
    };

    R.agreement = async () => {
      const kind = session.teacherId ? 'teacher' : 'student'; const { AGREEMENTS } = await import('../agreements.js');
      const [a, ok] = await Promise.all([api.myAgreement(kind), api.hasAgreed(kind)]);
      P.innerHTML = `<div class="acct-head"><h2>${esc(AGREEMENTS[kind].title)}</h2>${ok ? '' : '<button class="btn red" type="button" id="sg">Sign</button>'}</div>
        <p class="${ok ? 'okmsg' : 'muted'}">${ok ? `Signed by ${esc(a.name)} on ${esc(fmtDay(new Date(a.at), tz()))}.` : a ? 'The rules have been updated. Please read and sign the new version.' : 'Not signed yet. You sign once, before your first booking' + (kind === 'teacher' ? ' or profile review' : '') + '.'}</p><div class="section agree open">${AGREEMENTS[kind].html()}</div>`;
      const b = $('#sg'); if (b) b.onclick = async () => { if (await signSheet(api, kind, session.name)) route(); };
    };

    R.invites = async () => {
      const list = await api.adminInvites();
      const base = /eslamericanstylee/.test(location.hostname) ? CONFIG.netUrl : location.href.replace(/account\.html.*$/, '');
      P.innerHTML = `<h2 style="margin-bottom:6px">Invite a teacher</h2><p class="muted">Send this only after the interview, demo lesson and training. The invite creates a draft profile that you review before it goes live.</p>
        <form id="iv" class="section" style="max-width:620px" novalidate><div class="formgrid"><div><label class="f" for="iln">Teacher's last name</label><input id="iln" maxlength="60"></div><div><label class="f" for="ie">Teacher's email</label><input id="ie" type="email"></div></div>
          <p class="mini">The code works once, only with this email, for ${CONFIG.inviteDays} days.</p>
          <div class="row-btns"><button class="btn red" type="submit">Create access code</button></div><div id="iout"></div></form>
        <h3 style="margin:24px 0 10px">Invites</h3>
        ${list.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>Code</th><th>Email</th><th>Created</th><th>Used</th></tr></thead><tbody>${list.map(i => `<tr><td><b>${esc(i.code)}</b></td><td>${esc(i.email)}</td><td>${esc(fmtDay(new Date(i.createdAt), tz()))}</td><td>${i.usedBy ? 'Yes' : i.expiresAt < Date.now() ? 'Expired' : 'Not yet'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No invites yet.</p>'}`;
      $('#iv').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const i = await api.adminInvite($('#ie').value.trim(), $('#iln').value.trim());
          const link = base + 'login.html#invite-' + i.code;
          const msg = `Hello,\n\nCongratulations on completing your training. We are pleased to welcome you to the ESL American Stylee teacher team.\n\nPlease create your teacher account here:\n${link}\n\nYour one-time access code is ${i.code}. It works only with this email address (${i.email}) and expires in ${CONFIG.inviteDays} days.\n\nOnce you are in, complete your profile, set your open hours and sign the teacher agreement. I will review your profile before it goes live.\n\nAlex Heitzman\nESL American Stylee`;
          $('#iout').innerHTML = `<p class="okmsg">Access code <b>${esc(i.code)}</b>. Copy this message and send it to the teacher:</p><textarea readonly id="il" style="min-height:230px">${esc(msg)}</textarea><div class="row-btns"><button class="btn red small" type="button" id="cp">Copy message</button><a class="btn line small" href="#invites" id="again">Done</a></div>`;
          $('#cp').addEventListener('click', async () => { try { await navigator.clipboard.writeText(msg); toast('Copied.'); } catch (x) { $('#il').select(); } });
          $('#again').addEventListener('click', (ev) => { ev.preventDefault(); route(); });
        } catch (x) { toast(errMsg(x), 'bad'); }
      });
    };

    route();
  }
}

function resizeImage(file, size) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => {
      const s = Math.min(img.width, img.height);
      const c = document.createElement('canvas'); c.width = size; c.height = size;
      c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size);
      c.toBlob(b => (b ? res(b) : rej(new Error('Could not read the photo.'))), 'image/jpeg', 0.85);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => rej(new Error('That file is not a photo we can read.'));
    img.src = URL.createObjectURL(file);
  });
}
