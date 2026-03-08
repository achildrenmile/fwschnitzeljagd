const express = require('express');
const bcrypt = require('bcrypt');
const { getDb } = require('../db');
const { generateCode, createToken, authMiddleware } = require('../auth');

const router = express.Router();

// POST /api/auth/register
router.post('/register', (req, res) => {
  const { username, fire_department_name } = req.body;

  if (!username || !fire_department_name) {
    return res.status(400).json({ error: 'Benutzername und Feuerwehr-Name sind erforderlich' });
  }

  if (username.length < 3) {
    return res.status(400).json({ error: 'Benutzername muss mindestens 3 Zeichen lang sein' });
  }

  const db = getDb();

  // Check if username exists
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({ error: 'Benutzername ist bereits vergeben' });
  }

  // Create or get fire department
  db.prepare('INSERT OR IGNORE INTO fire_departments (name) VALUES (?)').run(fire_department_name);
  const dept = db.prepare('SELECT id FROM fire_departments WHERE name = ?').get(fire_department_name);

  // Generate code
  const code = generateCode();
  const hash = bcrypt.hashSync(code, 10);

  // Return code for user to confirm (don't create account yet)
  res.json({
    code,
    username,
    fire_department_id: dept.id,
    fire_department_name: dept.name,
    message: 'Bitte notiere dir den Code und bestätige ihn',
  });
});

// POST /api/auth/confirm-register
router.post('/confirm-register', (req, res) => {
  const { username, fire_department_name, code, confirmed_code } = req.body;

  if (!username || !fire_department_name || !code || !confirmed_code) {
    return res.status(400).json({ error: 'Alle Felder sind erforderlich' });
  }

  if (code !== confirmed_code) {
    return res.status(400).json({ error: 'Der eingegebene Code stimmt nicht überein' });
  }

  const db = getDb();

  // Check again if username exists
  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({ error: 'Benutzername ist bereits vergeben' });
  }

  // Get or create department
  db.prepare('INSERT OR IGNORE INTO fire_departments (name) VALUES (?)').run(fire_department_name);
  const dept = db.prepare('SELECT id FROM fire_departments WHERE name = ?').get(fire_department_name);

  const hash = bcrypt.hashSync(code, 10);

  const stmt = db.prepare(
    'INSERT INTO users (username, code_hash, fire_department_id, role) VALUES (?, ?, ?, ?)'
  );
  const result = stmt.run(username, hash, dept.id, 'normal');

  const user = db.prepare('SELECT id, username, role, fire_department_id FROM users WHERE id = ?').get(result.lastInsertRowid);
  const token = createToken(user);

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      fire_department_id: user.fire_department_id,
      fire_department_name: dept.name,
    },
  });
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  const { username, code } = req.body;

  if (!username || !code) {
    return res.status(400).json({ error: 'Benutzername und Code sind erforderlich' });
  }

  const db = getDb();
  const user = db.prepare(`
    SELECT u.*, fd.name as fire_department_name
    FROM users u
    LEFT JOIN fire_departments fd ON u.fire_department_id = fd.id
    WHERE u.username = ?
  `).get(username);

  if (!user) {
    return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
  }

  const valid = bcrypt.compareSync(code, user.code_hash);
  if (!valid) {
    return res.status(401).json({ error: 'Ungültige Anmeldedaten' });
  }

  const token = createToken(user);

  res.json({
    token,
    user: {
      id: user.id,
      username: user.username,
      role: user.role,
      fire_department_id: user.fire_department_id,
      fire_department_name: user.fire_department_name,
    },
  });
});

// GET /api/auth/me
router.get('/me', authMiddleware, (req, res) => {
  const db = getDb();
  const user = db.prepare(`
    SELECT u.id, u.username, u.role, u.fire_department_id, fd.name as fire_department_name
    FROM users u
    LEFT JOIN fire_departments fd ON u.fire_department_id = fd.id
    WHERE u.id = ?
  `).get(req.user.id);

  if (!user) {
    return res.status(404).json({ error: 'Benutzer nicht gefunden' });
  }

  res.json({ user });
});

module.exports = router;
