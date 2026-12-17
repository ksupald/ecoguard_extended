/* ============================================================
   EcoGuard — nav.js
   Sidebar toggle (collapse on desktop, off-canvas drawer on mobile)
   + modal form demo handlers.
   ============================================================ */
(function () {
  const shell = document.getElementById('appShell');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebarBackdrop');
  const toggle = document.getElementById('sidebarToggle');
  const mq = window.matchMedia('(max-width: 991.98px)');
  const isMobile = () => mq.matches;

  // Theme chooser (Dark / Light), persisted in localStorage
  const themeBtn = document.getElementById('themeToggle');
  const themeOpts = Array.from(document.querySelectorAll('.theme-opt'));
  function applyTheme(t) {
    const light = t === 'light';
    document.body.classList.toggle('light', light);
    if (themeBtn) themeBtn.textContent = light ? 'Light' : 'Dark';
    themeOpts.forEach(o => o.classList.toggle('theme-active', o.dataset.theme === t));
    try { localStorage.setItem('ecoguard-theme', t); } catch (e) {}
    Object.values(EG.state._maps || {}).forEach(m => { try { m.invalidateSize(); } catch (e) {} });
  }
  let saved = 'dark';
  try { saved = localStorage.getItem('ecoguard-theme') || 'dark'; } catch (e) {}
  applyTheme(saved);
  themeOpts.forEach(o => o.addEventListener('click', () => applyTheme(o.dataset.theme)));

  function closeDrawer() {
    sidebar.classList.remove('open');
    backdrop.classList.remove('show');
  }

  function onToggle() {
    if (isMobile()) {
      const open = sidebar.classList.toggle('open');
      backdrop.classList.toggle('show', open);
    } else {
      shell.classList.toggle('collapsed');
    }
  }

  if (toggle) toggle.addEventListener('click', onToggle);
  if (backdrop) backdrop.addEventListener('click', closeDrawer);

  // Close the mobile drawer after navigating
  sidebar.querySelectorAll('a.nav-link').forEach(a =>
    a.addEventListener('click', () => { if (isMobile()) closeDrawer(); }));

  // Reset transient state when switching between mobile / desktop
  const onChange = () => { if (!isMobile()) closeDrawer(); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);

  // Demo: contact form
  const contact = document.getElementById('contactForm');
  if (contact) contact.addEventListener('submit', e => {
    e.preventDefault();
    alert('Thanks! Your message has been recorded (demo).');
    contact.reset();
  });

  // Real auth: talks to /api/auth (SQLite users, hashed passwords, signed token)
  const TOKEN_KEY = 'ecoguard_token';
  const store = {
    get: () => { try { return localStorage.getItem(TOKEN_KEY); } catch (e) { return null; } },
    set: v => { try { localStorage.setItem(TOKEN_KEY, v); } catch (e) { /* ignore */ } },
    del: () => { try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ } }
  };
  const authBtns = () => document.querySelectorAll('.topbar-actions [data-bs-target="#authModal"]');

  function showUser(user) {
    setTimeout(() => { markLocks(); guard(); }, 0);
    const bar = document.querySelector('.topbar-actions');
    if (!bar) return;
    bar.querySelectorAll('.eg-user').forEach(el => el.remove());
    authBtns().forEach(b => { b.style.display = user ? 'none' : ''; });
    if (!user) return;
    const wrap = document.createElement('span');
    wrap.className = 'eg-user d-inline-flex align-items-center gap-2';
    const hi = document.createElement('span');
    hi.className = 'small text-light';
    hi.textContent = 'Hi, ' + user.name.split(' ')[0];
    const out = document.createElement('button');
    out.className = 'btn btn-sm btn-outline-light';
    out.type = 'button';
    out.textContent = 'Log out';
    out.addEventListener('click', () => { store.del(); showUser(null); });
    wrap.append(hi, out);
    bar.appendChild(wrap);
  }

  function setMsg(form, text, ok) {
    let m = form.querySelector('[data-auth-msg]');
    if (!m) {
      m = document.createElement('div');
      m.setAttribute('data-auth-msg', '');
      m.className = 'small mt-2';
      form.appendChild(m);
    }
    m.className = 'small mt-2 ' + (ok ? 'text-success' : 'text-danger');
    m.textContent = text || '';
  }

  async function submitAuth(form, path, body) {
    setMsg(form, 'Please wait...', true);
    try {
      const r = await fetch('/api/auth/' + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) return setMsg(form, d.error || 'Something went wrong', false);
      store.set(d.token);
      showUser(d.user);
      form.reset();
      setMsg(form, '', true);
      const el = document.getElementById('authModal');
      if (el && window.bootstrap) {
        const inst = window.bootstrap.Modal.getInstance(el);
        if (inst) inst.hide();
      }
    } catch (e) {
      setMsg(form, 'Cannot reach the server. Is it running?', false);
    }
  }

  const loginForm = document.getElementById('loginForm');
  if (loginForm) loginForm.addEventListener('submit', e => {
    e.preventDefault();
    const [email, password] = loginForm.querySelectorAll('input');
    submitAuth(loginForm, 'login', { email: email.value, password: password.value });
  });

  const signupForm = document.getElementById('signupForm');
  if (signupForm) signupForm.addEventListener('submit', e => {
    e.preventDefault();
    const [name, email, password] = signupForm.querySelectorAll('input');
    submitAuth(signupForm, 'signup', { name: name.value, email: email.value, password: password.value });
  });

  // Restore session on page load
  const savedToken = store.get();
  if (savedToken) {
    fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + savedToken } })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(d => showUser(d.user))
      .catch(() => { store.del(); markLocks(); guard(); });
  }
  // Reports and AI Assistant need a login
  const PROTECTED = ['#/reports', '#/ai'];
  const isLoggedIn = () => !!store.get();

  function markLocks() {
    document.querySelectorAll(
      '.nav-link[data-route="reports"] .lbl, .nav-link[data-route="ai"] .lbl'
    ).forEach(l => {
      l.textContent = l.textContent.replace(/\s*\u{1F512}$/u, '') + (isLoggedIn() ? '' : ' \u{1F512}');
    });
  }

  function openLogin(message) {
    const el = document.getElementById('authModal');
    if (el && window.bootstrap) window.bootstrap.Modal.getOrCreateInstance(el).show();
    if (loginForm && message) setMsg(loginForm, message, false);
  }

  function guard() {
    const h = location.hash || '#/';
    if (!isLoggedIn() && PROTECTED.some(p => h === p || h.indexOf(p + '/') === 0)) {
      location.hash = '#/';
      openLogin('Please log in to open Reports and the AI Assistant.');
    }
  }
  window.addEventListener('hashchange', guard);
  markLocks();
  guard();
})();