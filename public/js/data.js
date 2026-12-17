/* ============================================================
   EcoGuard — data.js
   Shared state, API helpers, formatting utilities.
   Exposes window.EG
   ============================================================ */
window.EG = window.EG || {};

EG.state = {
  regions: [],       // full dataset
  module: 'forest',  // current change/analytics module filter
  year: 2019,        // current year on the time slider
  selectedId: null,  // selected region id
  _maps: {},         // registered Leaflet maps by key
  _charts: {}        // registered Chart.js instances by key
};

EG.RISK_COLORS = { High: '#e2564d', Medium: '#f0a531', Low: '#35b06a' };
EG.ZONE_COLORS = { Red: '#e2564d', Orange: '#f0a531', Green: '#35b06a' };

/* ---------- API ---------- */
EG.api = {
  regions: () => fetch('/api/regions').then(r => r.json()),
  gbif: (lat, lng, radius) =>
    fetch(`/api/gbif/species?lat=${lat}&lng=${lng}&radius=${radius || 25}`).then(r => r.json()),
  insight: (area, stats) =>
    fetch('/api/ai/insight', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ area, stats })
    }).then(r => r.json()),
  chat: (question, summary) =>
    fetch('/api/ai/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, summary })
    }).then(r => r.json())
};

/* ---------- helpers ---------- */
EG.byId = id => EG.state.regions.find(r => r.id === id);
EG.byName = name => EG.state.regions.find(r => r.name === name);
EG.byModule = m => EG.state.regions.filter(r => r.module === m);

EG.fmt = (n, d = 2) =>
  (n === null || n === undefined || isNaN(n)) ? '—' : Number(n).toFixed(d);

EG.signed = (n, d = 2) => (n > 0 ? '+' : '') + EG.fmt(n, d);

EG.zoneBadgeClass = zone => 'zone-' + zone;
EG.iucnBadgeClass = code => 'iucn-' + code;

EG.threatenedSpecies = r => (r.species || []).filter(s => s.weight >= 3);

EG.summaryText = () => EG.state.regions.map(r =>
  `${r.name} (${r.module}, ${r.year_before}-${r.year_after}): area ${r.area_before}→${r.area_after} km², ` +
  `change ${r.change_pct}%, risk ${r.risk}, score ${r.composite_risk_score}, zone ${r.zone}, ` +
  `species ${(r.species || []).map(s => `${s.name}(${s.iucn})`).join(', ')}`
).join('\n');

/* ---------- option fillers ---------- */
EG.fillSelect = (sel, { all = false, allLabel = 'All regions' } = {}) => {
  if (!sel) return;
  const opts = [];
  if (all) opts.push(`<option value="all">${allLabel}</option>`);
  EG.state.regions.forEach(r =>
    opts.push(`<option value="${r.id}">${r.name} · ${r.module}</option>`));
  sel.innerHTML = opts.join('');
};