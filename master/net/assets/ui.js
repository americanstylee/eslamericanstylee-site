// Shared page chrome and small helpers for every platform page.
import { CONFIG, isLive } from './config.js';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const BRAND = 'ESL American Styl<span class="ee">ee</span>';

// Links to the main site. On the real domains they are absolute; in a preview they point at the bundled copy one folder up.
export function com(path = '') {
  const real = /eslamericanstylee|netlify\.app$/.test(location.hostname || '');
  return (real ? CONFIG.comUrl : '../') + (path || (real ? '' : 'index.html'));
}

export function logo(cls = 'logo-wide', id = 'logoWide') {
  return `<svg class="${cls}" aria-hidden="true"><use href="assets/logos.svg#${id}"/></svg>`;
}

export function initials(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}

export function avatar(t, size = 72) {
  if (t.photo) return `<img class="av" src="${esc(t.photo)}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px">`;
  return `<span class="av av-i" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 2.6)}px;background:${esc(t.color || '#14294B')}">${esc(initials(t.name))}</span>`;
}

export function header(session, active = '') {
  const acct = session
    ? `<a href="account.html" class="${active === 'account' ? 'active' : ''}">My account</a><button class="lnk hide-sm" id="signOut" type="button">Log out</button>`
    : `<a href="login.html" class="${active === 'login' ? 'active' : ''}">Log in</a>`;
  return `
  ${isLive() ? '' : `<div class="demo-bar" role="note">Preview with sample data. Bookings and payments here are pretend and stay in this browser only. <a href="login.html#demo">Try it as a student, parent, teacher or admin</a>.</div>`}
  <header class="top"><div class="bar">
    <a class="brand" href="${com()}" aria-label="${CONFIG.brand} home">${logo()}</a>
    <nav class="nav" aria-label="Main">
      <a href="index.html" class="${active === 'find' ? 'active' : ''}">Find a teacher</a>
      <a href="classes.html" class="hide-sm ${active === 'groups' ? 'active' : ''}">Group classes</a>
      <a href="${com('prices.html')}" class="hide-sm">Prices</a>
      <a href="${com('about.html')}" class="hide-sm">About us</a>
      ${acct}
    </nav>
  </div></header>`;
}

export function footer() {
  return `<footer class="foot"><div class="wrap">
    <a href="${com()}" aria-label="${CONFIG.brand} home" class="foot-home"><svg class="foot-logo" aria-hidden="true"><use href="assets/logos.svg#logo0"/></svg></a>
    <p>&copy; ${new Date().getFullYear()} ${BRAND}. ${esc(CONFIG.motto)}</p>
    <p class="fl"><a href="${com()}">eslamericanstylee.com</a><a href="${com('school.html')}">Our teacher standard</a><a href="${com('policies.html')}">Lesson policy</a><a href="${com('policies.html#privacy')}">Privacy</a><a href="${com('teachers.html')}">Teach with us</a><a href="${com('contact.html')}">Contact</a></p>
  </div></footer>`;
}

export function mountChrome(session, active) {
  const h = document.getElementById('chrome-top');
  const f = document.getElementById('chrome-foot');
  if (h) h.innerHTML = header(session, active);
  if (f) f.innerHTML = footer();
  const so = document.getElementById('signOut');
  if (so) so.addEventListener('click', async () => {
    const { api } = await import('./data.js');
    await api.signOut();
    location.href = 'index.html';
  });
  registerSW();
  previewFontPicker();
  labelTables();
}

// On phones each table row becomes a card; every cell is labeled with its column heading.
function labelTables() {
  const run = () => document.querySelectorAll('table.tbl').forEach(t => {
    const heads = [...t.querySelectorAll('thead th')].map(th => th.textContent.trim());
    if (!heads.length) return;
    t.querySelectorAll('tbody tr').forEach(tr => [...tr.children].forEach((td, i) => { if (!td.hasAttribute('data-l')) td.setAttribute('data-l', heads[i] || ''); }));
  });
  run();
  const mo = new MutationObserver(run);
  mo.observe(document.body, { childList: true, subtree: true });
}

// Preview only: lets Alex compare three type pairings. Never shown on the real domains.
const FONTS = { a: '', b: 'family=Fraunces:opsz,wght@9..144,600;9..144,700&family=DM+Sans:wght@400;500;700', c: 'family=Archivo:wght@600;800&family=Inter:wght@400;500;700' };
function previewFontPicker() {
  if (/eslamericanstylee|netlify\.app$/.test(location.hostname || '') || document.getElementById('fontpick')) return;
  const set = (k) => {
    if (!(k in FONTS)) k = 'a';
    if (FONTS[k] && !document.getElementById('pf-' + k)) {
      const l = document.createElement('link'); l.id = 'pf-' + k; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?' + FONTS[k] + '&display=swap'; document.head.appendChild(l);
    }
    if (k === 'a') document.documentElement.removeAttribute('data-font'); else document.documentElement.setAttribute('data-font', k);
    try { localStorage.setItem('eas-font', k); } catch (e) { /* ignore */ }
    w.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === k)));
  };
  const w = document.createElement('div');
  w.id = 'fontpick';
  w.innerHTML = '<button type="button" data-t="1" aria-label="Try fonts">Aa</button><span class="fp-more" hidden>' + ['a', 'b', 'c'].map(k => `<button type="button" data-f="${k}">${k.toUpperCase()}</button>`).join('') + '</span>';
  w.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.t) { const m = w.querySelector('.fp-more'); m.hidden = !m.hidden; return; } set(b.dataset.f); });
  document.body.appendChild(w);
  let k0 = 'a'; try { k0 = localStorage.getItem('eas-font') || 'a'; } catch (e) { /* ignore */ }
  set(k0);
}

export function toast(msg, kind = 'ok') {
  let box = document.getElementById('toasts');
  if (!box) { box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  const t = document.createElement('div');
  t.className = 'toast ' + kind; t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 3800);
}

// A dialog built into the page (browser alert and confirm are not used anywhere).
export function sheet(html, { wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><button class="x" type="button" aria-label="Close">&times;</button><div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(wrap);
  document.body.classList.add('locked');
  const close = () => { wrap.remove(); document.body.classList.remove('locked'); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  wrap.querySelector('.x').addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  const first = wrap.querySelector('button:not(.x), a, input, select');
  if (first) setTimeout(() => first.focus(), 30);
  return { el: wrap.querySelector('.sheet-body'), close };
}

// Read and sign one of the two agreements. Resolves true once it is signed.
export async function signSheet(api, kind, name = '') {
  if (await api.hasAgreed(kind)) return true;
  const { AGREEMENTS } = await import('./agreements.js'); const A = AGREEMENTS[kind];
  return new Promise((resolve) => {
    let done = false;
    const s = sheet(`<h3>${esc(A.title)}</h3><p class="muted" style="margin:0 0 8px">Please read this and sign it once. It keeps the schedule fair for everyone.</p><div class="agree" tabindex="0">${A.html()}</div>
      <label class="consent"><input type="checkbox" id="agOk"> <span>I have read and understood this agreement, and I agree to follow it.${kind === 'student' ? ' If the student is under 18, I am the parent or guardian.' : ' I authorize the school to take the Schedule Disruption Fee, as described, from my next payment.'}</span></label>
      <label class="f" for="agName">Sign by typing your full name</label><input id="agName" maxlength="120" autocomplete="name" placeholder="${esc(name)}">
      <div class="row-btns"><button class="btn red" type="button" id="agGo">Sign</button><button class="btn line" type="button" id="agNo">Not now</button></div><div class="err" id="agErr" role="alert"></div>`, { wide: true });
    const q = (x) => s.el.querySelector(x);
    q('#agNo').onclick = () => { s.close(); resolve(false); };
    q('#agGo').onclick = async () => {
      if (!q('#agOk').checked) { q('#agErr').textContent = 'Tick the box to agree.'; return; }
      try { await api.signAgreement(kind, q('#agName').value.trim()); done = true; s.close(); toast('Signed. A copy is in your account.'); resolve(true); } catch (e) { q('#agErr').textContent = e.userMessage || 'Please try again.'; }
    };
    new MutationObserver((_, o) => { if (!document.body.contains(s.el)) { o.disconnect(); if (!done) resolve(false); } }).observe(document.body, { childList: true });
  });
}

export function confirmSheet(title, text, okLabel = 'Yes', danger = false) {
  return new Promise((resolve) => {
    const s = sheet(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="row-btns"><button class="btn ${danger ? 'red' : 'navy'}" data-ok type="button">${esc(okLabel)}</button><button class="btn line" data-no type="button">Go back</button></div>`);
    s.el.querySelector('[data-ok]').onclick = () => { s.close(); resolve(true); };
    s.el.querySelector('[data-no]').onclick = () => { s.close(); resolve(false); };
  });
}

// Intro videos: YouTube, Vimeo, Loom or Google Drive links become a click-to-play player.
export function videoEmbedUrl(url) {
  if (!url) return null;
  let u; try { u = new URL(url); } catch (e) { return null; }
  const h = u.hostname.replace(/^www\./, '');
  if (h === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}?autoplay=1&rel=0`;
  if (h.endsWith('youtube.com')) {
    const id = u.searchParams.get('v') || (u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/) || [])[2];
    return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0` : null;
  }
  if (h === 'vimeo.com') { const id = u.pathname.split('/').filter(Boolean)[0]; return id ? `https://player.vimeo.com/video/${encodeURIComponent(id)}?autoplay=1` : null; }
  if (h === 'loom.com') { const id = u.pathname.split('/').pop(); return id ? `https://www.loom.com/embed/${encodeURIComponent(id)}` : null; }
  if (h === 'drive.google.com') { const id = (u.pathname.match(/\/d\/([^/]+)/) || [])[1]; return id ? `https://drive.google.com/file/d/${encodeURIComponent(id)}/preview` : null; }
  return null;
}

export function videoBlock(t) {
  const embed = videoEmbedUrl(t.videoUrl);
  if (!embed) {
    return `<div class="video empty"><div><strong>Introduction video</strong><br>${t.videoUrl ? 'This link type cannot play here.' : 'Coming soon.'}</div></div>`;
  }
  return `<div class="video" data-embed="${esc(embed)}"><button type="button" class="play" aria-label="Play ${esc(t.name)}'s introduction video"><span class="tri"></span><span>Play introduction video</span></button></div>
    <a class="vlink" href="${esc(t.videoUrl)}" target="_blank" rel="noopener">Open the video in a new tab</a>`;
}

export function wireVideos(root = document) {
  $$('.video[data-embed] .play', root).forEach(btn => btn.addEventListener('click', () => {
    const box = btn.closest('.video');
    box.innerHTML = `<iframe src="${esc(box.dataset.embed)}" title="Introduction video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen loading="lazy"></iframe>`;
  }));
}

function registerSW() {
  try {
    if ('serviceWorker' in navigator && isLive()) navigator.serviceWorker.register('sw.js').catch(() => {});
  } catch (e) { /* not available in previews */ }
}

export function store(key, val) {
  try {
    if (val === undefined) return JSON.parse(sessionStorage.getItem(key) || 'null');
    if (val === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(val));
  } catch (e) { return null; }
}
