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

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

/* ---------- regions data ---------- */
function loadRegions() {
  return JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'regions.json'), 'utf8'));
}

app.get('/api/regions', (req, res) => {
  try {
    const regions = loadRegions();
    const module = req.query.module;
    const list = module ? regions.filter(r => r.module === module) : regions;
    res.json(list);
  } catch (e) {
    res.status(500).json({ error: 'Failed to load regions', detail: e.message });
  }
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