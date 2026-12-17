/* EcoGuard - auth.js
   Signup / login with hashed passwords (scrypt) and signed tokens (HS256 JWT).
   No extra npm packages needed - uses Node's built-in crypto. */
const crypto = require('crypto');
const express = require('express');
const { db, logActivity } = require('./db');

const SECRET = process.env.JWT_SECRET || 'ecoguard-dev-secret-change-me';
if (!process.env.JWT_SECRET) console.warn('[auth] JWT_SECRET not set - using a dev secret. Set it in .env');
const TOKEN_DAYS = 7;

/* ---------- password hashing ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return `scrypt$${salt}$${hash}`;
}
function verifyPassword(pw, stored) {
  const [alg, salt, hash] = String(stored).split('$');
  if (alg !== 'scrypt' || !salt || !hash) return false;
  const test = crypto.scryptSync(pw, salt, 64);
  const real = Buffer.from(hash, 'hex');
  return real.length === test.length && crypto.timingSafeEqual(real, test);
}

/* ---------- tiny JWT (HS256) ---------- */
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function sign(payload) {
  const head = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ ...payload, exp: Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400 });
  const sig = crypto.createHmac('sha256', SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}
function verify(token) {
  const [h, b, s] = String(token || '').split('.');
  if (!h || !b || !s) return null;
  const good = crypto.createHmac('sha256', SECRET).update(`${h}.${b}`).digest('base64url');
  const a = Buffer.from(s), c = Buffer.from(good);
  if (a.length !== c.length || !crypto.timingSafeEqual(a, c)) return null;
  try {
    const p = JSON.parse(Buffer.from(b, 'base64url').toString());
    return p.exp > Date.now() / 1000 ? p : null;
  } catch (e) { return null; }
}

/* ---------- middleware ---------- */
function requireAuth(req, res, next) {
  const m = (req.headers.authorization || '').match(/^Bearer (.+)$/);
  const p = m && verify(m[1]);
  if (!p) return res.status(401).json({ error: 'Please log in' });
  req.user = p;
  next();
}
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    next();
  });
}

/* ---------- routes ---------- */
const router = express.Router();
const publicUser = u => ({ id: u.id, name: u.name, email: u.email, role: u.role });

router.post('/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  const mail = String(email || '').trim().toLowerCase();
  if (!String(name || '').trim()) return res.status(400).json({ error: 'Name is required' });
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return res.status(400).json({ error: 'Enter a valid email' });
  if (String(password || '').length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
  if (db.prepare('SELECT id FROM users WHERE email = ?').get(mail))
    return res.status(409).json({ error: 'An account with this email already exists' });

  const info = db.prepare('INSERT INTO users (name, email, password_hash) VALUES (?,?,?)')
    .run(String(name).trim(), mail, hashPassword(String(password)));
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(info.lastInsertRowid));
  logActivity(user.id, 'signup', mail);
  res.status(201).json({ token: sign({ id: user.id, role: user.role, name: user.name }), user: publicUser(user) });
});

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const mail = String(email || '').trim().toLowerCase();
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(mail);
  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    logActivity(user ? user.id : null, 'login_failed', mail);
    return res.status(401).json({ error: 'Incorrect email or password' });
  }
  logActivity(user.id, 'login', mail);
  res.json({ token: sign({ id: user.id, role: user.role, name: user.name }), user: publicUser(user) });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(401).json({ error: 'Account no longer exists' });
  res.json({ user: publicUser(user) });
});

module.exports = { router, requireAuth, requireAdmin, hashPassword, verifyPassword };
