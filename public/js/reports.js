/* ============================================================
   EcoGuard — reports.js  (#/reports)
   Region preview + JSON/CSV export + print
   ============================================================ */
window.EG = window.EG || {};
EG.modules = EG.modules || {};

(function () {
  function selected() {
    const sel = document.getElementById('reportRegion');
    return EG.byId(+sel.value) || EG.state.regions[0];
  }

  function render(r) {
    const box = document.getElementById('reportPreview');
    if (!r) { box.innerHTML = '<p class="text-muted mb-0">Select a region.</p>'; return; }
    const sp = (r.species || []).map(s =>
      `<li>${s.name} <span class="badge ${EG.iucnBadgeClass(s.iucn)}">${s.iucn}</span></li>`).join('');
    box.innerHTML = `
      <div class="d-flex justify-content-between align-items-start">
        <div>
          <h4 class="mb-1">${r.name}</h4>
          <span class="text-muted">${r.module === 'water' ? 'Water body shrinkage' : 'Deforestation'} · ${r.year_before}→${r.year_after}</span>
        </div>
        <span class="badge ${EG.zoneBadgeClass(r.zone)} fs-6">${r.zone} zone</span>
      </div>
      <hr />
      <div class="row text-center g-2 mb-3">
        <div class="col-4"><div class="fw-bold fs-5">${EG.fmt(r.area_before)}</div><div class="small text-muted">Area ${r.year_before} (km²)</div></div>
        <div class="col-4"><div class="fw-bold fs-5">${EG.fmt(r.area_after)}</div><div class="small text-muted">Area ${r.year_after} (km²)</div></div>
        <div class="col-4"><div class="fw-bold fs-5 ${r.change_pct < 0 ? 'text-danger' : 'text-success'}">${EG.signed(r.change_pct, 2)}%</div><div class="small text-muted">Change</div></div>
      </div>
      <div class="d-flex justify-content-between mb-1"><span class="text-muted">Risk level</span><strong>${r.risk}</strong></div>
      <div class="d-flex justify-content-between mb-1"><span class="text-muted">Composite risk score</span><strong>${EG.fmt(r.composite_risk_score, 3)}</strong></div>
      <div class="d-flex justify-content-between mb-2"><span class="text-muted">Overall rank</span><strong>#${r.overall_rank}</strong></div>
      <div class="mb-2"><span class="text-muted">Recommended action:</span> <strong>${r.recommended_action}</strong></div>
      <div><span class="text-muted">Species at risk:</span><ul class="mb-0">${sp || '<li class="text-muted">None listed</li>'}</ul></div>`;
  }

  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function exportJson(r) {
    download(`EcoGuard_${r.name.replace(/\s+/g, '_')}.json`, JSON.stringify(r, null, 2), 'application/json');
  }

  function exportCsv(r) {
    const sp = (r.species || []).map(s => s.name + ' (' + s.iucn + ')').join('; ');
    const row = [
      r.name, r.module, r.year_before, r.year_after, r.area_before, r.area_after,
      r.change_km2, r.change_pct, r.risk, r.composite_risk_score, r.overall_rank, r.zone, r.recommended_action, sp
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(',');
    const header = 'region,module,year_before,year_after,area_before_km2,area_after_km2,change_km2,change_pct,risk,composite_risk_score,overall_rank,zone,recommended_action,species';
    download(`EcoGuard_${r.name.replace(/\s+/g, '_')}.csv`, header + '\n' + row, 'text/csv');
  }

  EG.modules.reports = {
    init() {
      const sel = document.getElementById('reportRegion');
      EG.fillSelect(sel);
      const first = EG.state.regions[0];
      if (first) sel.value = String(first.id);

      sel.addEventListener('change', () => render(selected()));
      document.getElementById('exportJson').addEventListener('click', () => exportJson(selected()));
      document.getElementById('exportCsv').addEventListener('click', () => exportCsv(selected()));
      document.getElementById('printReport').addEventListener('click', () => window.print());

      render(selected());
    }
  };
})();