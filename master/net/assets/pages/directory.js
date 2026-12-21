import { CONFIG, money, productsFor } from '../config.js';
import { api, errMsg } from '../data.js';
import { esc, $, mountChrome, avatar } from '../ui.js';
import { openSlots, viewerZone, zoneList, zoneLabel, fmtDay, fmtTime, partsIn } from '../tz.js';

{
  const session = await api.getSession();
  mountChrome(session, 'find');

  const FILTERS = [
    { key: '', label: 'All teachers' },
    { key: 'Young learners', label: 'Young learners' },
    { key: 'Business English', label: 'Business and presentations', any: ['Business English', 'Presentations'] },
    { key: 'Pronunciation', label: 'Pronunciation' },
    { key: 'Test prep', label: 'Test prep', any: ['Test prep', 'IELTS', 'KET and PET'] },
    { key: 'Conversation', label: 'Conversation' },
  ];
  let filter = '';
  const demoMode = (location.hash || '') === '#demo';
  addEventListener('hashchange', () => location.reload());
  if (demoMode) {
    document.title = 'Book a demo | ESL American Stylee';
    $('#len').closest('div').classList.add('hide');
    $('h1').textContent = 'Book your one-hour demo.';
    $('.find-head .lead').textContent = `Choose a teacher first, then pick an open time in your own time zone, then pay ${money(500)}. Every demo is a full 60-minute lesson built around one real task of yours, and you get a written report afterwards. One demo per student.`;
  } else {
    $('.find-head .lead').insertAdjacentHTML('afterend', `<div class="row-btns"><a class="btn red" href="#demo">Start with a ${money(500)} one-hour demo</a><a class="btn line" href="classes.html">Group classes</a></div>`);
  }
  let tz = (session && session.timeZone) || viewerZone();
  const tzSel = $('#tz');
  tzSel.innerHTML = zoneList(tz).map(z => `<option value="${esc(z)}"${z === tz ? ' selected' : ''}>${esc(zoneLabel(z))}</option>`).join('');

  const chips = $('#chips');
  chips.innerHTML = FILTERS.map(f => `<button type="button" data-k="${esc(f.key)}" aria-pressed="${f.key === filter}">${esc(f.label)}</button>`).join('');

  let teachers = [], loadErr = false;
  try {
    teachers = await api.listTeachers();
    const now = Date.now();
    await Promise.all(teachers.map(async t => { t.busy = await api.getBusy(t.id, now, now + 15 * 86400000); }));
  } catch (e) {
    loadErr = true;
    $('#list').innerHTML = `<div class="empty">${esc(errMsg(e))}</div>`;
  }

  function priceLine(t) {
    if (demoMode) return `<div class="price">${money(500)} <small>one-hour demo</small></div><div class="meta">Then from ${t.tier === 'founder' ? money(2500) + ' a lesson in a package' : money(800) + ' a lesson'}.</div>`;
    if (t.tier === 'founder') return `<div class="price">${money(3800)} <small>per lesson</small></div><div class="meta">From ${money(2500)} a lesson in the 12-lesson package. ${money(500)} one-hour demo.</div>`;
    const ps = productsFor('team').filter(p => t.lengths.includes(p.minutes));
    if (!ps.length) return '';
    const low = ps.reduce((a, b) => (a.price < b.price ? a : b));
    return `<div class="price">${money(low.price)} <small>per ${low.minutes}-minute lesson</small></div>` + (ps.length > 1 ? `<div class="meta">${ps.filter(p => p !== low).map(p => `${money(p.price)} for ${p.minutes} minutes`).join(', ')}</div>` : '');
  }

  function matchesTime(date) {
    const v = $('#tod').value; if (!v) return true;
    const h = partsIn(date, tz).h;
    return v === 'am' ? h >= 5 && h < 12 : v === 'pm' ? h >= 12 && h < 17 : h >= 17 || h < 2;
  }

  function render() {
    const len = Number($('#len').value) || 0;
    const f = FILTERS.find(x => x.key === filter) || FILTERS[0];
    const now = Date.now();
    const rows = teachers.filter(t => {
      if (f.key && !(f.any || [f.key]).some(k => t.specialties.includes(k))) return false;
      if (len && !(t.tier === 'founder' ? len === 50 : t.lengths.includes(len))) return false;
      return true;
    }).map(t => {
      const minutes = demoMode ? 60 : len || (t.tier === 'founder' ? 50 : Math.min(...t.lengths));
      const slots = openSlots({ rules: t.rules, tz: t.timeZone, minutes, fromMs: now, toMs: now + 14 * 86400000, busy: t.busy || [], minNoticeHours: CONFIG.minNoticeHours, stepMinutes: CONFIG.slotStepMinutes })
        .filter(matchesTime);
      return { t, next: slots[0] || null, count: slots.length };
    }).filter(r => !$('#tod').value || r.next)
      .sort((a, b) => (b.t.tier === 'founder') - (a.t.tier === 'founder') || (a.next ? a.next.getTime() : 9e15) - (b.next ? b.next.getTime() : 9e15));

    $('#list').innerHTML = rows.length ? rows.map(({ t, next }) => `
      <article class="tcard ${t.tier === 'founder' ? 'founder' : ''}">
        <div class="top">${avatar(t, 64)}<div>
          <h3><a href="teacher.html#${esc(t.slug)}">${esc(t.name)}</a> ${t.tier === 'founder' ? '<span class="tag founder">Founder</span>' : ''} ${t.sample ? '<span class="tag sample">Sample profile</span>' : ''}</h3>
          <div class="meta">${esc(t.country)}${t.languages.length ? ' · ' + esc(t.languages.join(', ')) : ''}</div>
        </div></div>
        <p class="hl">${esc(t.headline)}</p>
        <div>${t.specialties.slice(0, 4).map(s => `<span class="chip">${esc(s)}</span>`).join('')}</div>
        <div class="next">${next ? `Next open${demoMode ? ' for a demo' : ''}: ${esc(fmtDay(next, tz))}, ${esc(fmtTime(next, tz))}` : 'No open times in the next two weeks'}</div>
        <div class="foot2"><div>${priceLine(t)}</div><a class="btn red" href="teacher.html#${demoMode ? 'demo-' : ''}${esc(t.slug)}">${demoMode ? 'See demo times' : 'View and book'}</a></div>
      </article>`).join('')
      : `<div class="empty">No teachers match those filters yet. Try another time of day or lesson length.</div>`;
  }

  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    filter = b.dataset.k;
    chips.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });
  $('#len').addEventListener('change', render);
  $('#tod').addEventListener('change', render);
  tzSel.addEventListener('change', () => { tz = tzSel.value; render(); });
  if (!loadErr) render();
}
