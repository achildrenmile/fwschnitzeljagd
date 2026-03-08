const express = require('express');
const bcrypt = require('bcrypt');
const { getDb } = require('../db');
const { authMiddleware, adminMiddleware, generateCode } = require('../auth');

const router = express.Router();

// All routes require admin
router.use(authMiddleware, adminMiddleware);

// GET /api/admin/users
router.get('/users', (req, res) => {
  const db = getDb();
  const users = db.prepare(`
    SELECT u.id, u.username, u.role, u.fire_department_id, u.created_at,
           fd.name as fire_department_name
    FROM users u
    LEFT JOIN fire_departments fd ON u.fire_department_id = fd.id
    ORDER BY u.created_at DESC
  `).all();

  res.json(users);
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', (req, res) => {
  const db = getDb();

  if (parseInt(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'Du kannst dich nicht selbst löschen' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'Benutzer nicht gefunden' });
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  res.json({ message: 'Benutzer gelöscht' });
});

// PUT /api/admin/users/:id/role
router.put('/users/:id/role', (req, res) => {
  const { role } = req.body;

  if (!['admin', 'normal'].includes(role)) {
    return res.status(400).json({ error: 'Ungültige Rolle' });
  }

  const db = getDb();
  db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);

  const user = db.prepare(`
    SELECT u.id, u.username, u.role, u.fire_department_id, fd.name as fire_department_name
    FROM users u
    LEFT JOIN fire_departments fd ON u.fire_department_id = fd.id
    WHERE u.id = ?
  `).get(req.params.id);

  res.json(user);
});

// POST /api/admin/users/:id/reset-code
router.post('/users/:id/reset-code', (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);

  if (!user) {
    return res.status(404).json({ error: 'Benutzer nicht gefunden' });
  }

  const code = generateCode();
  const hash = bcrypt.hashSync(code, 10);

  db.prepare('UPDATE users SET code_hash = ? WHERE id = ?').run(hash, req.params.id);

  res.json({ code, message: 'Neuer Code generiert' });
});

// GET /api/admin/departments
router.get('/departments', (req, res) => {
  const db = getDb();
  const departments = db.prepare(`
    SELECT fd.*,
           (SELECT COUNT(*) FROM users WHERE fire_department_id = fd.id) as user_count,
           (SELECT COUNT(*) FROM vehicles WHERE fire_department_id = fd.id) as vehicle_count
    FROM fire_departments fd
    ORDER BY fd.name
  `).all();

  res.json(departments);
});

// DELETE /api/admin/departments/:id
router.delete('/departments/:id', (req, res) => {
  const db = getDb();

  const dept = db.prepare('SELECT * FROM fire_departments WHERE id = ?').get(req.params.id);
  if (!dept) {
    return res.status(404).json({ error: 'Feuerwehr nicht gefunden' });
  }

  // Check if users exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users WHERE fire_department_id = ?').get(req.params.id);
  if (userCount.count > 0) {
    return res.status(400).json({ error: 'Feuerwehr hat noch Benutzer. Bitte zuerst alle Benutzer löschen.' });
  }

  db.prepare('DELETE FROM fire_departments WHERE id = ?').run(req.params.id);
  res.json({ message: 'Feuerwehr gelöscht' });
});

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  const db = getDb();

  const stats = {
    departments: db.prepare('SELECT COUNT(*) as count FROM fire_departments').get().count,
    users: db.prepare('SELECT COUNT(*) as count FROM users').get().count,
    vehicles: db.prepare('SELECT COUNT(*) as count FROM vehicles').get().count,
    questions: db.prepare('SELECT COUNT(*) as count FROM questions').get().count,
    hunts: db.prepare('SELECT COUNT(*) as count FROM hunts').get().count,
    activeHunts: db.prepare("SELECT COUNT(*) as count FROM hunts WHERE status = 'active'").get().count,
  };

  res.json(stats);
});

module.exports = router;
