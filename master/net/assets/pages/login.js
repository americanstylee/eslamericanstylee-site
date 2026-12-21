import { CONFIG, isLive } from '../config.js';
import { api, errMsg } from '../data.js';
import { esc, $, $$, mountChrome, store, com } from '../ui.js';

{
  const rawHash = location.hash; // read before the backend consumes any sign-in tokens in the address
  const session = await api.getSession();
  mountChrome(session, 'login');
  const live = isLive();
  if (live) $('#demoTab').remove();

  // ---- bot check: Cloudflare Turnstile in live mode, a placeholder in sample mode
  let tsReady = null;
  function loadTurnstile() {
    if (!live || !CONFIG.turnstileSiteKey) return Promise.resolve(null);
    if (!tsReady) tsReady = new Promise((res) => {
      window.onTurnstileLoad = () => res(window.turnstile);
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileLoad';
      s.async = true; document.head.appendChild(s);
    });
    return tsReady;
  }
  let widget = null, token = '';
  async function mountCaptcha() {
    const box = $('#captcha'); if (!box) return;
    token = '';
    if (!live || !CONFIG.turnstileSiteKey) { box.textContent = 'Bot check (Cloudflare Turnstile) appears here on the live site.'; return; }
    box.classList.add('live');
    const ts = await loadTurnstile();
    widget = ts.render(box, { sitekey: CONFIG.turnstileSiteKey, callback: (t) => { token = t; }, 'expired-callback': () => { token = ''; } });
  }
  function resetCaptcha() { try { if (widget !== null && window.turnstile) window.turnstile.reset(widget); } catch (e) { /* ignore */ } token = ''; }
  function captchaOk() { return !live || !CONFIG.turnstileSiteKey || !!token; }

  const honeypot = '<div class="hp" aria-hidden="true"><label>Company <input name="company" tabindex="-1" autocomplete="off"></label></div>';
  const views = {
    login: () => `<form id="f" novalidate>
        <label class="f" for="em">Email</label><input id="em" type="email" autocomplete="email" required>
        <label class="f" for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required>
        ${honeypot}<div class="captcha" id="captcha"></div>
        <div class="row-btns"><button class="btn red" type="submit">Log in</button><button class="btn line" type="button" id="forgot">Forgot password</button></div>
        <div class="err" id="err" role="alert"></div></form>`,
    signup: () => `<form id="f" novalidate>
        <label class="f">This account is for</label>
        <div class="checks"><label><input type="radio" name="at" value="self" checked> Me, an adult learner</label><label><input type="radio" name="at" value="parent"> My child (I'm the parent)</label></div>
        <label class="f" for="nm">Your full name</label><input id="nm" autocomplete="name" maxlength="80" required>
        <label class="f" for="em">Email</label><input id="em" type="email" autocomplete="email" required>
        <label class="f" for="pw">Password</label><input id="pw" type="password" autocomplete="new-password" minlength="10" required>
        <p class="mini">At least 10 characters. Account holders must be 18 or older; children are added to a parent account.</p>
        <label style="display:flex;gap:8px;align-items:flex-start;margin-top:12px;font-size:14.5px"><input type="checkbox" id="ok" style="margin-top:4px"> <span>I agree to the <a href="${com('policies.html')}" target="_blank" rel="noopener">lesson policy and privacy policy</a>.</span></label>
        ${honeypot}<div class="captcha" id="captcha"></div>
        <div class="row-btns"><button class="btn red" type="submit">Create account</button></div>
        <div class="err" id="err" role="alert"></div></form>`,
    teacher: () => `<form id="f" novalidate>
        <p style="margin:0 0 6px">Teacher accounts are by invitation after training. Enter the one-time access code from your invitation, and use the same email address it was sent to.</p>
        <label class="f" for="code">Access code</label><input id="code" autocomplete="off" style="text-transform:uppercase" required>
        ${session ? `<p class="mini">You're logged in as ${esc(session.email)}. The code will be added to this account.</p>` : `
        <label class="f" for="nm">Your full name</label><input id="nm" autocomplete="name" maxlength="80" required>
        <label class="f" for="em">Email</label><input id="em" type="email" autocomplete="email" required>
        <label class="f" for="pw">Password</label><input id="pw" type="password" autocomplete="new-password" minlength="10" required>`}
        ${honeypot}<div class="captcha" id="captcha"></div>
        <div class="row-btns"><button class="btn red" type="submit">Join the team</button></div>
        <div class="err" id="err" role="alert"></div></form>`,
    reset: () => `<form id="f" novalidate>
        <p style="margin:0">Choose a new password.</p>
        <label class="f" for="pw">New password</label><input id="pw" type="password" autocomplete="new-password" minlength="10" required>
        <div class="row-btns"><button class="btn red" type="submit">Save password</button></div><div class="err" id="err" role="alert"></div></form>`,
    demo: () => `<p style="margin:0">This preview runs on sample data saved only in your browser. Pick a view:</p>
        <div class="demo-grid">
          <button type="button" data-u="u-student"><b>Adult student</b><span>Has a 12-lesson package with Alex</span></button>
          <button type="button" data-u="u-parent"><b>Parent</b><span>Two children, lessons with the team</span></button>
          <button type="button" data-u="u-joy"><b>Team teacher</b><span>Profile, availability, earnings</span></button>
          <button type="button" data-u="u-alex"><b>Alex, admin</b><span>Approve teachers, invites, payouts</span></button>
        </div>
        <div class="row-btns"><button class="btn line small" type="button" id="resetDemo">Reset the sample data</button></div>
        <div class="err" id="err" role="alert"></div>`,
  };
  const titles = { login: 'Welcome back.', signup: 'Create your account.', teacher: 'Join the teacher team.', reset: 'New password.', demo: 'Try the platform.' };

  function after() {
    const back = store('eas-return'); store('eas-return', null);
    location.href = back || 'account.html';
  }

  function show(v) {
    if (!views[v] || (v === 'demo' && live)) v = 'login';
    $('#title').textContent = titles[v];
    $$('#tabs [role=tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.v === v)));
    $('#card').innerHTML = views[v]();
    mountCaptcha();
    const err = (m) => { $('#err').textContent = m; resetCaptcha(); };
    const f = $('#f');
    if (v === 'demo') {
      $('#card .demo-grid').addEventListener('click', async (e) => {
        const b = e.target.closest('button[data-u]');
        if (b) { await api.demoLogin(b.dataset.u); after(); }
      });
      $('#resetDemo').addEventListener('click', async () => { await api.resetDemo(); $('#err').textContent = ''; $('#err').className = 'okmsg'; $('#err').textContent = 'Sample data reset.'; });
      return;
    }
    if (v === 'login') $('#forgot').addEventListener('click', async () => {
      const em = $('#em').value.trim();
      if (!em) return err('Type your email above first.');
      if (!captchaOk()) return err('Please complete the bot check.');
      try { await api.resetPassword(em, token); $('#err').className = 'okmsg'; $('#err').textContent = 'If that email has an account, a reset link is on its way.'; }
      catch (e) { err(errMsg(e)); }
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      $('#err').className = 'err'; $('#err').textContent = '';
      if (f.querySelector('[name=company]').value) return; // bots fill hidden fields
      const val = (id) => { const el = f.querySelector('#' + id); return el ? el.value.trim() : ''; };
      const btn = f.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        if (v !== 'reset' && !captchaOk()) throw new Error('Please complete the bot check.');
        if (v === 'login') { await api.signIn({ email: val('em'), password: f.querySelector('#pw').value, captchaToken: token }); return after(); }
        if (v === 'signup') {
          if (!f.querySelector('#ok').checked) throw new Error('Please agree to the policies to continue.');
          const r = await api.signUp({ name: val('nm'), email: val('em'), password: f.querySelector('#pw').value, accountType: f.querySelector('input[name=at]:checked').value, captchaToken: token });
          if (r && r.needsConfirm) { $('#card').innerHTML = `<h3>Check your email.</h3><p>We sent a confirmation link to ${esc(val('em'))}. Open it, then log in.</p>`; return; }
          return after();
        }
        if (v === 'teacher') {
          const code = val('code').toUpperCase();
          if (!code) throw new Error('Enter your access code.');
          if (!session) {
            if (api.mode === 'demo') { await api.redeemInvite({ code, name: val('nm'), email: val('em'), password: f.querySelector('#pw').value }); location.href = 'account.html#profile'; return; }
            const r = await api.signUp({ name: val('nm'), email: val('em'), password: f.querySelector('#pw').value, accountType: 'self', captchaToken: token });
            if (r && r.needsConfirm) {
              try { localStorage.setItem('eas-invite', code); } catch (x) { /* ignore */ }
              $('#card').innerHTML = `<h3>Check your email.</h3><p>Confirm your email, then log in. Your access code is saved and will be added when you log in on this device. On another device, enter it here again after logging in.</p>`;
              return;
            }
          }
          await api.redeemInvite({ code, name: val('nm') || (session && session.name) || '' });
          location.href = 'account.html#profile'; return;
        }
        if (v === 'reset') { await api.updatePassword(f.querySelector('#pw').value); location.href = 'account.html'; }
      } catch (ex) { err(errMsg(ex)); } finally { btn.disabled = false; }
    });
  }

  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[role=tab]'); if (b) { history.replaceState(null, '', '#' + b.dataset.v); show(b.dataset.v); } });
  const h = /type=recovery/.test(rawHash) ? 'reset' : (rawHash || '#login').slice(1);
  if (h.startsWith('invite-')) { show('teacher'); $('#code').value = h.slice(7).toUpperCase(); }
  else show(h);
  if (session && h === 'login') { $('#card').insertAdjacentHTML('afterbegin', `<p class="okmsg" style="margin:0 0 6px">You're already logged in as ${esc(session.email)}. <a href="account.html">Go to my account</a>.</p>`); }
}
