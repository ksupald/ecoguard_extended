/* ============================================================
   EcoGuard — species.js  (#/species)
   Species list + composite risk score + GBIF live check
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  function render(r) {
    // species table
    const tbody = document.getElementById('spTable');
    const rows = (r.species || []).slice().sort((a, b) => b.weight - a.weight).map(s => `
      <tr>
        <td>${s.name}</td>
        <td><span class="badge ${EG.iucnBadgeClass(s.iucn)}">${s.iucn}</span></td>
        <td><span class="fw-semibold">${s.weight}</span> / 5</td>
      </tr>`).join('');
    tbody.innerHTML = rows || '<tr><td colspan="3" class="text-muted">No species data.</td></tr>';
    document.getElementById('spCount').textContent = (r.species || []).length;

    // score + gauge
    const score = r.composite_risk_score;
    document.getElementById('spScore').textContent = EG.fmt(score, 3);
    const gauge = document.getElementById('spGauge');
    gauge.style.width = Math.round(score * 100) + '%';
    gauge.className = 'progress-bar ' + ('zone-' + r.zone);

    const zone = document.getElementById('spZone');
    zone.textContent = r.zone;
    zone.className = 'badge ' + EG.zoneBadgeClass(r.zone);
    document.getElementById('spRank').textContent = '#' + r.overall_rank;
    document.getElementById('spAction').textContent = r.recommended_action;

    // reset GBIF results panel for the new region
    document.getElementById('gbifResults').innerHTML =
      'Click “Live GBIF species check” to query wild occurrences near ' + r.name + '.';
  }

  async function runGbif(r) {
    const box = document.getElementById('gbifResults');
    const btn = document.getElementById('gbifBtn');
    box.innerHTML = '<span class="text-muted">Querying GBIF…</span>';
    btn.disabled = true;
    try {
      const data = await EG.api.gbif(r.lat, r.lon, Math.max(5, r.buffer_km));
      if (!data.ok) { box.innerHTML = `<span class="text-danger">GBIF: ${data.error || 'error'}</span>`; return; }
      const top = (data.species || []).slice(0, 12).map(s =>
        `<tr><td>${s.name}</td><td><span class="badge ${EG.iucnBadgeClass(s.category)}">${s.category}</span></td><td>${s.count}</td></tr>`
      ).join('');
      const threatCount = (data.threatened || []).length;
      box.innerHTML =
        `<div class="mb-2"><span class="badge text-bg-dark">${data.unique}</span> species observed · ` +
        `<span class="badge text-bg-danger">${threatCount}</span> threatened records (radius ${Math.max(5, r.buffer_km)} km)</div>` +
        (top
          ? `<div class="table-responsive"><table class="table table-sm mb-0"><thead><tr><th>Species</th><th>IUCN</th><th>Records</th></tr></thead><tbody>${top}</tbody></table></div>`
          : '<span class="text-muted">No georeferenced occurrences returned for this radius.</span>');
    } catch (e) {
      box.innerHTML = `<span class="text-danger">GBIF query failed: ${e.message}</span>`;
    } finally {
      btn.disabled = false;
    }
  }

  EG.modules.species = {
    init() {
      const sel = document.getElementById('speciesRegion');
      EG.fillSelect(sel);
      const first = EG.state.regions[0];
      if (first) sel.value = String(first.id);

      const show = id => render(EG.byId(+id) || EG.state.regions[0]);
      sel.addEventListener('change', () => show(sel.value));
      document.getElementById('gbifBtn').addEventListener('click', () => {
        const r = EG.byId(+sel.value) || EG.state.regions[0];
        if (r) runGbif(r);
      });

      show(sel.value);
    }
  };
})();