/* ============================================================
   EcoGuard — router.js
   Hash-based SPA routing: show/hide sections, active nav, lazy init.
   Must load AFTER data/map/charts and all module scripts.
   ============================================================ */
(function () {
  const modules = window.EG && window.EG.modules ? window.EG.modules : {};
  const inited = {};

  function currentRoute() {
    let h = (location.hash || '#/').replace(/^#\/?/, '');
    h = h.split('?')[0].trim();
    return h || 'home';
  }

  function show(route) {
    document.querySelectorAll('.app-section').forEach(s => {
      s.classList.toggle('d-none', s.dataset.route !== route);
    });
    document.querySelectorAll('.nav-link[data-route]').forEach(a => {
      a.classList.toggle('active', a.dataset.route === route);
    });
  }

  function render() {
    const route = currentRoute();
    show(route);

    const mod = modules[route];
    if (mod && mod.init && !inited[route]) {
      try { mod.init(); } catch (e) { console.error('Module init failed:', route, e); }
      inited[route] = true;
    }
    // let the section become visible, then refresh its map size
    setTimeout(() => {
      Object.values(EG.state._maps).forEach(m => { try { m.invalidateSize(); } catch (e) {} });
    }, 80);

    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }

  /* ---------- boot: load data first, then route ---------- */
  async function boot() {
    try {
      EG.state.regions = await EG.api.regions();
    } catch (e) {
      console.error('Failed to load regions:', e);
      EG.state.regions = [];
    }
    window.addEventListener('hashchange', render);
    render();

    // Home KPIs are populated by home.js init; call it if home is the route.
  }

  document.addEventListener('DOMContentLoaded', boot);
})();