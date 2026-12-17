/* ============================================================
   EcoGuard — server.js (phase 2 web app)
   Express API: regions dataset, GBIF species proxy, Gemini AI, static SPA
   ============================================================ */
const express = require('express');
const fs = require('fs');
const http = require('http');
const path = require('path');
const app = express();

/* ---------- tiny .env loader (no dependency needed) ---------- */
(function loadEnv() {
  try {
    const p = path.join(__dirname, '.env');
    if (!fs.existsSync(p)) return;
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch (e) { /* ignore */ }
})();

const { db } = require('./db');
const auth = require('./auth');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- auth (signup / login / me) ---------- */
app.use('/api/auth', auth.router);

/* ---------- regions data (from SQLite) ---------- */
const REGION_SQL = `
  SELECT r.id, r.module, r.name, r.lat, r.lon, r.buffer_km, r.image,
         c.year_before, c.year_after, c.area_before, c.area_after, c.change_km2,
         c.change_pct, c.risk, c.rf_before, c.rf_after, c.rf_change_pct,
         k.priority_rank, k.species_priority_rank, k.composite_risk_score,
         k.overall_rank, k.zone, k.recommended_action
  FROM regions r
  LEFT JOIN change_results c ON c.region_id = r.id
  LEFT JOIN risk_scores   k ON k.region_id = r.id`;

function loadRegions(module) {
  const rows = module
    ? db.prepare(REGION_SQL + ' WHERE r.module = ? ORDER BY r.id').all(module)
    : db.prepare(REGION_SQL + ' ORDER BY r.id').all();
  const spStmt = db.prepare(
    `SELECT s.name, s.weight, s.iucn FROM region_species rs
     JOIN species s ON s.id = rs.species_id
     WHERE rs.region_id = ? ORDER BY s.weight DESC, s.name`);
  return rows.map(r => {
    const o = { ...r, species: spStmt.all(r.id).map(s => ({ ...s })) };
    // keep the response identical to the old regions.json (rf_* only when present)
    for (const k of ['rf_before', 'rf_after', 'rf_change_pct']) if (o[k] == null) delete o[k];
    return o;
  });
}

app.get('/api/regions', (req, res) => {
  try {
    res.json(loadRegions(req.query.module));
  } catch (e) {
    res.status(500).json({ error: 'Failed to load regions', detail: e.message });
  }
});

app.get('/api/regions/:id', (req, res) => {
  const r = loadRegions().find(x => x.id === Number(req.params.id));
  if (!r) return res.status(404).json({ error: 'Region not found' });
  res.json(r);
});

app.get('/api/metrics', (req, res) => {
  const row = db.prepare(
    "SELECT * FROM model_metrics WHERE model = 'Random Forest' ORDER BY id DESC LIMIT 1").get();
  if (!row) return res.json({ available: false });
  const { details, ...rest } = row;
  res.json({ available: true, ...rest, details: JSON.parse(details || '{}') });
});

app.get('/api/activity', auth.requireAdmin, (req, res) => {
  res.json(db.prepare(
    `SELECT a.id, a.action, a.detail, a.created_at, u.email FROM activity_log a
     LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 100`).all());
});

/* ---------- GBIF species proxy (server-side, avoids CORS) ---------- */
const THREAT_WEIGHT = { EX: 5, EW: 5, CR: 4, EN: 3, VU: 2, NT: 1, LC: 0, DD: 0, NE: 0 };

app.get('/api/gbif/species', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat);
    const lng = parseFloat(req.query.lng);
    const radius = Math.min(500, Math.max(1, parseFloat(req.query.radius || '25'))); // km
    if (isNaN(lat) || isNaN(lng)) return res.status(400).json({ error: 'lat and lng are required' });

    // WKT bounding-box polygon around the centre (robust, documented GBIF param)
    const dLat = radius / 111;
    const dLng = radius / (111 * Math.max(0.1, Math.cos(lat * Math.PI / 180)));
    const ring = [
      [lng - dLng, lat - dLat], [lng + dLng, lat - dLat],
      [lng + dLng, lat + dLat], [lng - dLng, lat + dLat], [lng - dLng, lat - dLat]
    ].map(p => p.join(' ')).join(', ');
    const geometry = `POLYGON((${ring}))`;

    const params = new URLSearchParams({ geometry, limit: '300', occurrenceStatus: 'PRESENT', hasCoordinate: 'true' });
    const url = 'https://api.gbif.org/v1/occurrence/search?' + params.toString();

    if (typeof fetch !== 'function') return res.status(500).json({ error: 'Node fetch unavailable (need Node 18+)' });

    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: 'GBIF error ' + r.status });
    const data = await r.json();

    const map = new Map();
    const threatened = [];
    (data.results || []).forEach(o => {
      const name = o.scientificName || o.species || 'Unknown';
      const cat = o.iucnRedListCategory || 'NE';
      const w = THREAT_WEIGHT[cat] ?? 0;
      const prev = map.get(name) || { name, count: 0, weight: 0, category: 'NE' };
      prev.count++;
      if (w > (THREAT_WEIGHT[prev.category] ?? 0)) prev.category = cat;
      map.set(name, prev);
      if (w >= 2 && o.decimalLatitude != null && o.decimalLongitude != null) {
        threatened.push({ name, category: cat, lat: o.decimalLatitude, lng: o.decimalLongitude });
      }
    });

    const species = [...map.values()].sort((a, b) => b.count - a.count);
    res.json({ ok: true, total: data.count || species.length, unique: species.length, species, threatened });
  } catch (e) {
    res.status(500).json({ error: 'GBIF proxy failed', detail: e.message });
  }
});

/* ---------- Gemini AI ---------- */
async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY not set');
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`;
  const r = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
  });
  if (!r.ok) throw new Error('Gemini error ' + r.status + ': ' + (await r.text()).slice(0, 200));
  const d = await r.json();
  return (d.candidates && d.candidates[0] && d.candidates[0].content &&
    d.candidates[0].content.parts && d.candidates[0].content.parts[0].text) || '';
}

app.post('/api/ai/insight', async (req, res) => {
  try {
    const { area, stats } = req.body || {};
    const prompt =
      `You are EcoGuard, a forest and water conservation analyst. Write a concise, factual 3-4 sentence ` +
      `insight (plain text, no markdown) about the following protected area. ` +
      `Area: ${area}. Stats: ${JSON.stringify(stats)}. ` +
      `Focus on the trend, severity, and one conservation implication.`;
    res.json({ text: await callGemini(prompt) });
  } catch (e) {
    res.status(200).json({ text: '', error: e.message, aiAvailable: false });
  }
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { question, summary } = req.body || {};
    const prompt =
      `You are EcoGuard's data assistant. Answer the user's question using ONLY the dataset summary below. ` +
      `If the answer is not in the summary, say you don't have that data. Be brief and factual. ` +
      `\n\nDataset summary: ${JSON.stringify(summary)}\n\nQuestion: ${question}`;
    res.json({ text: await callGemini(prompt) });
  } catch (e) {
    res.status(200).json({ text: '', error: e.message, aiAvailable: false });
  }
});

/* ---------- start ---------- */
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);
server.listen(PORT, () => console.log(`EcoGuard phase 2 running at http://localhost:${PORT}`));