/* EcoGuard - seed.js
   Loads data/regions.json (+ optional data/rf_accuracy.json) into SQLite.
   Safe to run again any time: region data is rebuilt, users are kept.
   Usage:  node seed.js
   Optional admin user:  ADMIN_EMAIL=you@x.com ADMIN_PASSWORD=secret node seed.js */
const fs = require('fs');
const path = require('path');
const { db, tx, driver, file } = require('./db');
const auth = require('./auth');

const num = v => (v === undefined || v === '' || Number.isNaN(v) ? null : v);
const jsonPath = path.join(__dirname, 'data', 'regions.json');
const regions = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));

tx(() => {
  for (const t of ['region_species', 'risk_scores', 'change_results', 'regions', 'species']) {
    db.exec(`DELETE FROM ${t}`);
  }

  const insRegion = db.prepare(
    'INSERT INTO regions (id, module, name, lat, lon, buffer_km, image) VALUES (?,?,?,?,?,?,?)');
  const insChange = db.prepare(
    `INSERT INTO change_results (region_id, year_before, year_after, area_before, area_after,
       change_km2, change_pct, risk, rf_before, rf_after, rf_change_pct)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`);
  const insRisk = db.prepare(
    `INSERT INTO risk_scores (region_id, priority_rank, species_priority_rank, composite_risk_score,
       overall_rank, zone, recommended_action) VALUES (?,?,?,?,?,?,?)`);
  const insSpecies = db.prepare('INSERT OR IGNORE INTO species (name, iucn, weight) VALUES (?,?,?)');
  const getSpecies = db.prepare('SELECT id, weight FROM species WHERE name = ?');
  const link = db.prepare('INSERT OR IGNORE INTO region_species (region_id, species_id) VALUES (?,?)');

  regions.forEach((r, i) => {
    const id = r.id || i + 1;
    insRegion.run(id, r.module, r.name, r.lat, r.lon, num(r.buffer_km) ?? null, num(r.image) ?? null);
    insChange.run(id, num(r.year_before) ?? null, num(r.year_after) ?? null,
      num(r.area_before) ?? null, num(r.area_after) ?? null, num(r.change_km2) ?? null,
      num(r.change_pct) ?? null, r.risk ?? null,
      num(r.rf_before) ?? null, num(r.rf_after) ?? null, num(r.rf_change_pct) ?? null);
    insRisk.run(id, num(r.priority_rank) ?? null, num(r.species_priority_rank) ?? null,
      num(r.composite_risk_score) ?? null, num(r.overall_rank) ?? null,
      r.zone ?? null, r.recommended_action ?? null);
    for (const s of r.species || []) {
      insSpecies.run(s.name, s.iucn ?? null, num(s.weight) ?? null);
      const row = getSpecies.get(s.name);
      if (row.weight !== (num(s.weight) ?? null)) {
        console.warn(`  note: "${s.name}" has different weights in different regions; keeping ${row.weight}`);
      }
      link.run(id, row.id);
    }
  });
});

// Model accuracy (optional file produced by rf_classify.py)
const accPath = path.join(__dirname, 'data', 'rf_accuracy.json');
if (fs.existsSync(accPath)) {
  const a = JSON.parse(fs.readFileSync(accPath, 'utf8'));
  db.exec("DELETE FROM model_metrics WHERE model = 'Random Forest'");
  db.prepare(`INSERT INTO model_metrics (model, overall_accuracy, kappa, n_train, n_test, details)
              VALUES ('Random Forest', ?, ?, ?, ?, ?)`)
    .run(a.overall_accuracy ?? null, a.kappa ?? null, a.n_train ?? null, a.n_test ?? null, JSON.stringify(a));
  console.log('Model metrics loaded from rf_accuracy.json');
} else {
  console.log('No data/rf_accuracy.json yet (skipping model metrics).');
}

// Optional admin user
if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(process.env.ADMIN_EMAIL.toLowerCase());
  if (!exists) {
    db.prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?,?,?,?)')
      .run('Admin', process.env.ADMIN_EMAIL.toLowerCase(), auth.hashPassword(process.env.ADMIN_PASSWORD), 'admin');
    console.log('Admin user created:', process.env.ADMIN_EMAIL);
  }
}

const n = t => db.prepare(`SELECT COUNT(*) AS c FROM ${t}`).get().c;
console.log(`DB: ${file} (${driver})`);
console.log(`Seeded: ${n('regions')} regions, ${n('species')} species, ${n('region_species')} links, ${n('users')} users`);
