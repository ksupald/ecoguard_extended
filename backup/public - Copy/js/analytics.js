/* ============================================================
   EcoGuard — analytics.js  (#/analytics)
   Linked charts with module filter (all / forest / water).
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  function render(mod) {
    const R = mod === 'all' ? EG.state.regions : EG.byModule(mod);
    if (!R.length) return;
    const labels = R.map(r => r.name);
    const change = R.map(r => r.change_pct);
    const risk = R.map(r => r.composite_risk_score);
    const before = R.map(r => r.area_before);
    const after = R.map(r => r.area_after);

    const changeColors = R.map(r => EG.RISK_COLORS[r.risk] || '#0f766e');
    const riskColors = R.map(r => EG.ZONE_COLORS[r.zone] || '#35b06a');

    EG.charts.bar('change', 'chartChange', labels, change, changeColors, { label: 'Change %' });
    EG.charts.bar('risk', 'chartRisk', labels, risk, riskColors, { label: 'Risk score' });
    EG.charts.grouped('area', 'chartArea', labels, before, after);

    // Risk zone doughnut
    const zones = ['Red', 'Orange', 'Green'];
    const counts = zones.map(z => R.filter(r => r.zone === z).length);
    EG.charts.doughnut('zones', 'chartZones', zones, counts, ['#e2564d', '#f0a531', '#35b06a']);
  }

  EG.modules.analytics = {
    init() {
      document.querySelectorAll('#analyticsToggle .btn').forEach(b =>
        b.addEventListener('click', () => {
          document.querySelectorAll('#analyticsToggle .btn').forEach(x => x.classList.remove('active'));
          b.classList.add('active');
          render(b.dataset.module);
        }));
      render('all');
    }
  };
})();