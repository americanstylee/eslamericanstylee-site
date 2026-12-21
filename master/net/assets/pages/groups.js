import { CONFIG, money } from '../config.js';
import { api, errMsg } from '../data.js';
import { signSheet, esc, $, mountChrome, avatar, sheet, toast, store } from '../ui.js';
import { viewerZone, zoneList, zoneLabel, fmtDay, fmtTime, fmtLong } from '../tz.js';

{
  const session = await api.getSession();
  mountChrome(session, 'groups');
  const G = CONFIG.groups;
  let tz = (session && session.timeZone) || viewerZone();
  let who = '';
  const WHO = [['', 'Everyone'], ['Kids', 'Kids'], ['Teens', 'Teens'], ['Adults', 'Adults']];

  $('#tz').innerHTML = zoneList(tz).map(z => `<option value="${esc(z)}"${z === tz ? ' selected' : ''}>${esc(zoneLabel(z))}</option>`).join('');
  $('#chips').innerHTML = WHO.map(([k, l]) => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === who}">${esc(l)}</button>`).join('');
  $('#how').innerHTML = `
    <div><strong>Up to ${G.maxStudents} students</strong>Every student speaks in every activity. Classes are held no matter how many students book.</div>
    <div><strong>${G.minutes} minutes on Google Meet</strong>All in English, CELTA based lesson stages, taught by teachers trained and certified by our founder.</div>
    <div><strong>Courses or drop-in</strong>A course keeps the same group and teacher every week. A drop-in class is one class, booked on its own.</div>`;

  const proposedTag = G.proposed ? ' <span class="tag sample">Proposed price</span>' : '';
  const priceLine = (c) => c.kind === 'course'
    ? `<div class="price">${money(c.priceCents)} <small>for ${c.starts.length} classes</small></div><div class="meta">${money(c.priceCents / c.starts.length)} a class${proposedTag}</div>`
    : `<div class="price">${money(c.priceCents)} <small>per class</small></div><div class="meta">One ${c.minutes}-minute class${proposedTag}</div>`;
  const when = (c) => {
    const first = new Date(c.starts[0]);
    if (c.kind === 'course') {
      const wd = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'long' }).format(first);
      return `${wd}s at ${fmtTime(first, tz)}, ${c.starts.length} weeks from ${fmtDay(first, tz)}`;
    }
    return `${fmtDay(first, tz)}, ${fmtTime(first, tz)}`;
  };

  let classes = [], loadErr = false;
  try { classes = await api.listClasses(); } catch (e) { loadErr = true; $('#list').innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`; }

  function render() {
    const type = $('#type').value;
    const rows = classes.filter(c => (!type || c.kind === type) && (!who || (c.audience || '').startsWith(who)));
    $('#list').innerHTML = rows.length ? rows.map(c => `
      <article class="tcard">
        <div><span class="chip">${esc(c.kind === 'course' ? 'Course' : 'Drop-in class')}</span><span class="chip">${esc(c.audience)}</span>${c.sample ? '<span class="tag sample">Sample class</span>' : ''}</div>
        <h3>${esc(c.title)}</h3>
        <div class="top">${avatar({ name: c.teacherName, color: c.teacherColor, photo: c.teacherPhoto }, 40)}<div class="meta">with <a href="teacher.html#${esc(c.teacherSlug)}">${esc(c.teacherName)}</a> · ${esc(c.level)}</div></div>
        <p class="meta" style="margin:0">${esc(c.about)}</p>
        <div class="next">${esc(when(c))}</div>
        <div class="meta">${c.seatsLeft ? `${c.seatsLeft} of ${c.capacity} seats left` : 'Full'}</div>
        <div class="foot2"><div>${priceLine(c)}</div>${c.seatsLeft ? `<button class="btn red" type="button" data-c="${esc(c.id)}">Book a seat</button>` : '<span class="mini">Full</span>'}</div>
      </article>`).join('')
      : `<div class="empty">No ${type === 'course' ? 'courses' : type === 'dropin' ? 'drop-in classes' : 'classes'} for this group on the schedule yet. Try another filter, or <a href="index.html">book a one-to-one teacher</a>.</div>`;
  }

  async function book(c) {
    if (!session) {
      store('eas-return', 'classes.html');
      const s = sheet(`<h3>Log in to book a seat</h3><p>Create a free account or log in. Booking for a child? Choose a parent account; your child never needs one.</p>
        <div class="row-btns"><a class="btn red" href="login.html#signup">Create an account</a><a class="btn line" href="login.html">Log in</a></div>`);
      return s;
    }
    if (!(await signSheet(api, 'student', session.name))) return;
    const learners = session.accountType === 'parent' ? await api.listLearners().catch(() => []) : [];
    const s = sheet(`<h3>${esc(c.title)}</h3>
      <div class="sum"><div><span>Teacher</span><span>${esc(c.teacherName)}</span></div><div><span>Type</span><span>${c.kind === 'course' ? `Course, ${c.starts.length} classes` : 'Drop-in class'}</span></div>
        <div><span>Price</span><span>${money(c.priceCents)}</span></div></div>
      <p class="mini" style="margin-top:0">Dates in ${esc(zoneLabel(tz))}:</p>
      <ul class="mini" style="margin:4px 0 10px;padding-left:18px">${c.starts.map(st => `<li>${esc(fmtLong(new Date(st), tz))}</li>`).join('')}</ul>
      ${session.accountType === 'parent' ? `<label class="f" for="who">Who is the class for?</label><select id="who">${learners.map(l => `<option value="${esc(l.id)}">${esc(l.firstName)} (${esc(l.ageGroup || '')})</option>`).join('')}</select>
        ${learners.length ? '' : '<p class="mini">Add your child under My account, My children first.</p>'}` : ''}
      <div class="row-btns"><button class="btn red" id="go" type="button" ${session.accountType === 'parent' && !learners.length ? 'disabled' : ''}>Hold a seat and pay ${money(c.priceCents)}</button></div>
      <div id="pay"></div><div class="err" id="err" role="alert"></div>`);
    s.el.querySelector('#go').addEventListener('click', async (ev) => {
      const btn = ev.currentTarget; btn.disabled = true; s.el.querySelector('#err').textContent = '';
      try {
        const w = s.el.querySelector('#who');
        const r = await api.enrollClass({ classId: c.id, learnerId: w ? w.value : null });
        btn.classList.add('hide');
        const box = s.el.querySelector('#pay');
        box.innerHTML = `<p class="okmsg">Your seat is held for ${CONFIG.holdMinutes} minutes while you pay.</p><div id="ppbox"></div>`;
        await api.renderPayment(box.querySelector('#ppbox'), { enrollmentId: r.enrollment.id }, async () => {
          classes = await api.listClasses(); render();
          s.el.innerHTML = `<div class="done"><div class="big">&#10003;</div><h3 style="margin:8px 0">Your seat is booked.</h3><p>The Google Meet link and every class date are in your account.</p>
            <div class="row-btns" style="justify-content:center"><a class="btn red" href="account.html#lessons">See my classes</a></div></div>`;
          toast('Seat booked.');
        }, (m) => { s.el.querySelector('#err').textContent = m; });
      } catch (e) { btn.disabled = false; s.el.querySelector('#err').textContent = errMsg(e); }
    });
  }

  $('#chips').addEventListener('click', (e) => { const b = e.target.closest('button[data-k]'); if (!b) return; who = b.dataset.k; $('#chips').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); render(); });
  $('#type').addEventListener('change', render);
  $('#tz').addEventListener('change', () => { tz = $('#tz').value; render(); });
  $('#list').addEventListener('click', (e) => { const b = e.target.closest('button[data-c]'); if (b) book(classes.find(c => c.id === b.dataset.c)); });
  if (!loadErr) render();
}
