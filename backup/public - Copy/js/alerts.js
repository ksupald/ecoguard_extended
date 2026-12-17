/* ============================================================
   EcoGuard — alerts.js  (#/alerts)
   Ranked priority list + risk hotspot map
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  function renderList(map) {
    const list = [...EG.state.regions].sort((a, b) => a.overall_rank - b.overall_rank);
    const box = document.getElementById('alertList');
    box.innerHTML = list.map(r => `
      <button class="list-group-item list-group-item-action d-flex justify-content-between align-items-center" data-id="${r.id}">
        <span>
          <span class="badge text-bg-dark me-1">#${r.overall_rank}</span>
          <strong>${r.name}</strong>
          <span class="text-muted small">(${r.module})</span><br />
          <span class="badge ${EG.zoneBadgeClass(r.zone)}">${r.zone}</span>
          <span class="small text-muted ms-1">score ${EG.fmt(r.composite_risk_score, 3)} · change ${EG.signed(r.change_pct, 2)}%</span>
        </span>
        <span class="small text-muted">${EG.threatenedSpecies(r).length} threatened</span>
      </button>`).join('');

    box.querySelectorAll('.list-group-item').forEach(btn =>
      btn.addEventListener('click', () => {
        const r = EG.byId(+btn.dataset.id);
        if (map && r) {
          map.flyTo([r.lat, r.lon], 7, { duration: .8 });
          map.eachLayer(l => { if (l._r && l._r.id === r.id && l.openPopup) l.openPopup(); });
        }
      }));
  }

  function renderMap() {
    const map = EG.map.create('alerts', 'alertsMap', { center: [22.5, 82], zoom: 5 });
    map.eachLayer(l => { if (l instanceof L.CircleMarker) map.removeLayer(l); });

    const maxScore = Math.max(0.001, ...EG.state.regions.map(r => r.composite_risk_score));
    EG.state.regions.forEach(r => {
      const color = EG.ZONE_COLORS[r.zone] || '#35b06a';
      const m = L.circleMarker([r.lat, r.lon], {
        radius: EG.map.markerRadius(r.composite_risk_score, maxScore, 10, 26),
        color: '#fff', weight: 2, fillColor: color, fillOpacity: .85
      }).addTo(map);
      m._r = r;
      m.bindPopup(
        `<b>${r.name}</b> <span class="badge ${EG.zoneBadgeClass(r.zone)}">${r.zone}</span><br>` +
        `Score: <strong>${EG.fmt(r.composite_risk_score, 3)}</strong> · change ${EG.signed(r.change_pct, 2)}%<br>` +
        `Action: ${r.recommended_action}`
      );
    });
    EG.map.fit(map, EG.state.regions);
    return map;
  }

  EG.modules.alerts = {
    init() {
      const map = renderMap();
      renderList(map);
    }
  };
})();