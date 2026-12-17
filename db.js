/* EcoGuard - db.js
   SQLite connection + schema.
   Uses better-sqlite3 if installed; otherwise falls back to Node's built-in
   node:sqlite (Node 22.5+). Same SQL either way. */
const fs = require('fs');
const path = require('path');

let Database, driver;
try {
  Database = require('better-sqlite3');
  driver = 'better-sqlite3';
} catch (e) {
  ({ DatabaseSync: Database } = require('node:sqlite'));
  driver = 'node:sqlite';
}

const file = process.env.DB_FILE || path.join(__dirname, 'data', 'ecoguard.db');
fs.mkdirSync(path.dirname(file), { recursive: true });
const db = new Database(file);
db.exec('PRAGMA foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS regions (
  id        INTEGER PRIMARY KEY,
  module    TEXT NOT NULL CHECK (module IN ('forest','water')),
  name      TEXT NOT NULL UNIQUE,
  lat       REAL NOT NULL,
  lon       REAL NOT NULL,
  buffer_km REAL,
  image     TEXT
);

CREATE TABLE IF NOT EXISTS change_results (
  region_id     INTEGER PRIMARY KEY REFERENCES regions(id) ON DELETE CASCADE,
  year_before   INTEGER,
  year_after    INTEGER,
  area_before   REAL,
  area_after    REAL,
  change_km2    REAL,
  change_pct    REAL,
  risk          TEXT,
  rf_before     REAL,
  rf_after      REAL,
  rf_change_pct REAL
);

CREATE TABLE IF NOT EXISTS species (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  name   TEXT NOT NULL UNIQUE,
  iucn   TEXT,
  weight INTEGER
);

CREATE TABLE IF NOT EXISTS region_species (
  region_id  INTEGER NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  species_id INTEGER NOT NULL REFERENCES species(id) ON DELETE CASCADE,
  PRIMARY KEY (region_id, species_id)
);

CREATE TABLE IF NOT EXISTS risk_scores (
  region_id             INTEGER PRIMARY KEY REFERENCES regions(id) ON DELETE CASCADE,
  priority_rank         INTEGER,
  species_priority_rank INTEGER,
  composite_risk_score  REAL,
  overall_rank          INTEGER,
  zone                  TEXT CHECK (zone IN ('Red','Orange','Green')),
  recommended_action    TEXT
);

CREATE TABLE IF NOT EXISTS model_metrics (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  model            TEXT NOT NULL,
  overall_accuracy REAL,
  kappa            REAL,
  n_train          INTEGER,
  n_test           INTEGER,
  details          TEXT,
  created_at       TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action     TEXT NOT NULL,
  detail     TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

/** Run fn inside a transaction (works with both drivers). */
function tx(fn) {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Log an action (never throws). */
function logActivity(userId, action, detail) {
  try {
    db.prepare('INSERT INTO activity_log (user_id, action, detail) VALUES (?, ?, ?)')
      .run(userId == null ? null : userId, action, detail == null ? null : String(detail));
  } catch (e) { /* ignore */ }
}

module.exports = { db, tx, driver, file, logActivity };
