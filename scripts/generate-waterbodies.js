/* Generates sample waterbody data matching the forest CSV schema.
   Run: node scripts/generate-waterbodies.js
   (Replace with your own GEE export for real analysis.) */
const fs = require('fs');
const path = require('path');

// deterministic pseudo-random for stable output
let seed = 42;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

const BODIES = [
  { name: 'Dal Lake', lat: 34.12, lng: 74.86, base: 24, deg: 0.05, trend: 0.55 },
  { name: 'Wular Lake', lat: 34.38, lng: 74.55, base: 120, deg: 0.08, trend: 0.45 },
  { name: 'Chilika Lake', lat: 19.72, lng: 85.32, base: 1100, deg: 0.12, trend: 0.6 },
  { name: 'Kolleru Lake', lat: 16.61, lng: 81.20, base: 280, deg: 0.10, trend: 0.5 },
  { name: 'Sambhar Salt Lake', lat: 26.92, lng: 75.08, base: 210, deg: 0.09, trend: 0.65 }
];

const YEARS = [];
for (let y = 2001; y <= 2023; y++) YEARS.push(y);

function ring(lat, lng, deg) {
  const pts = [];
  const N = 22;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * 2 * Math.PI;
    const r = deg * (0.85 + rnd() * 0.3);
    pts.push([+(lng + Math.cos(a) * r * 1.2).toFixed(5), +(lat + Math.sin(a) * r).toFixed(5)]);
  }
  pts.push(pts[0]);
  return { type: 'Polygon', coordinates: [pts] };
}

const meta = [];
const header = ['system:index', 'name', ...YEARS.map(y => 'y' + y), '.geo'].join(',');
const lines = [header];

BODIES.forEach((b, i) => {
  meta.push({ id: i + 1, name: b.name, lat: b.lat, lng: b.lng, type: 'water' });
  // declining area over time (trend shrinks value), with noise
  const vals = YEARS.map((y, j) => {
    const decline = b.base * b.trend * (j / (YEARS.length - 1));
    const noise = (rnd() - 0.5) * b.base * 0.08;
    return +Math.max(0.5, b.base - decline + noise).toFixed(2);
  });
  const geo = JSON.stringify(ring(b.lat, b.lng, b.deg)).replace(/"/g, '""');
  lines.push([i, b.name, ...vals, `"${geo}"`].join(','));
});

const outDir = path.join(__dirname, '..', 'data');
fs.writeFileSync(path.join(outDir, 'waterbodies.json'), JSON.stringify(meta, null, 2));
fs.writeFileSync(path.join(outDir, 'waterbody_change.csv'), lines.join('\n') + '\n');
console.log('Wrote waterbodies.json and waterbody_change.csv with', BODIES.length, 'waterbodies.');