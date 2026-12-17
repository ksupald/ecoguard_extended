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

  // Demo: auth forms
  ['loginForm', 'signupForm'].forEach(id => {
    const f = document.getElementById(id);
    if (f) f.addEventListener('submit', e => {
      e.preventDefault();
      alert(id === 'loginForm' ? 'Logged in (demo).' : 'Account created (demo).');
      f.reset();
    });
  });
})();