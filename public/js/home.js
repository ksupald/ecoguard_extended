/* ============================================================
   EcoGuard — home.js  (#/)
   Dashboard: animated KPIs, GIS overview map (search + widgets),
   risk distribution doughnut.
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

function countUp(el, end, opts = {}) {
  if (!el) return;
  const { decimals = 0, suffix = '', signed = false, duration = 800 } = opts;
  const t0 = performance.now();
  function frame(t) {
    const p = Math.min(1, (t - t0) / duration);
    const eased = 1 - Math.pow(1 - p, 3);
    const val = end * eased;
    el.textContent = (signed && val > 0 ? '+' : '') + val.toFixed(decimals) + suffix;
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

EG.modules.home = {
  init() {
    const R = EG.state.regions;
    if (!R.length) return;

    const high = R.filter(r => r.risk === 'High').length;
    const decline = Math.min(...R.map(r => r.change_pct));
    const threatened = R.reduce((s, r) => s + EG.threatenedSpecies(r).length, 0);

    // Animated KPIs
    countUp(document.getElementById('kpiRegions'), R.length);
    countUp(document.getElementById('kpiHigh'), high);
    countUp(document.getElementById('kpiDecline'), decline, { decimals: 1, suffix: '%', signed: true });
    countUp(document.getElementById('kpiSpecies'), threatened);

    const updated = document.getElementById('homeUpdated');
    if (updated) updated.textContent = `Period ${R[0].year_before}–${R[0].year_after}`;

    // Overview map with GIS dashboard widgets
    const map = EG.map.create('home', 'homeMap', { center: [22.5, 82], zoom: 5, dashboard: true });
    map.eachLayer(l => { if (l instanceof L.CircleMarker) map.removeLayer(l); });
    const maxScore = Math.max(0.001, ...R.map(r => r.composite_risk_score));
    const markers = {};
    R.forEach(r => {
      const color = EG.map.color(r, 'zone');
      const c = L.circleMarker([r.lat, r.lon], {
        radius: EG.map.markerRadius(r.composite_risk_score, maxScore, 8, 14),
        color: '#fff', weight: 2, fillColor: color, fillOpacity: .95
      }).addTo(map);
      c.bindPopup(
        `<b>${r.name}</b> <span class="badge ${EG.zoneBadgeClass(r.zone)}">${r.zone}</span><br>` +
        `${r.module} · ${r.year_before}→${r.year_after}<br>` +
        `Change: <strong>${EG.signed(r.change_pct, 2)}%</strong> · risk score ${r.composite_risk_score}`
      );
      markers[r.id] = c;
    });
    EG.map.fit(map, R);

    // Region search → fly + popup
    const search = document.getElementById('homeSearch');
    if (search) {
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        if (!q) return;
        const hit = R.find(r => r.name.toLowerCase().includes(q));
        if (hit) {
          map.flyTo([hit.lat, hit.lon], 8, { duration: 0.8 });
          if (markers[hit.id]) markers[hit.id].openPopup();
        }
      });
    }

    // Risk distribution doughnut
    const zones = ['Red', 'Orange', 'Green'];
    const counts = zones.map(z => R.filter(r => r.zone === z).length);
    EG.charts.doughnut('homeZones', 'homeZoneChart', zones, counts, ['#e2564d', '#f0a531', '#35b06a']);

    // About: regions list
    const ul = document.getElementById('aboutRegions');
    if (ul) ul.innerHTML = R.map(r => `<li>${r.name} <span class="text-muted">(${r.module})</span></li>`).join('');
  }
};