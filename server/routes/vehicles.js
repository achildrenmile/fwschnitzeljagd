const express = require('express');
const { getDb } = require('../db');
const { authMiddleware, adminMiddleware } = require('../auth');

const router = express.Router();

// GET /api/vehicles - get vehicles (own department or all for admin)
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  let vehicles;

  if (req.user.role === 'admin') {
    vehicles = db.prepare(`
      SELECT v.*, fd.name as fire_department_name
      FROM vehicles v
      JOIN fire_departments fd ON v.fire_department_id = fd.id
      ORDER BY fd.name, v.name
    `).all();
  } else {
    vehicles = db.prepare(`
      SELECT v.*, fd.name as fire_department_name
      FROM vehicles v
      JOIN fire_departments fd ON v.fire_department_id = fd.id
      WHERE v.fire_department_id = ?
      ORDER BY v.name
    `).all(req.user.fire_department_id);
  }

  res.json(vehicles);
});

// GET /api/vehicles/department/:deptId
router.get('/department/:deptId', authMiddleware, (req, res) => {
  const db = getDb();
  const vehicles = db.prepare(`
    SELECT v.*, fd.name as fire_department_name
    FROM vehicles v
    JOIN fire_departments fd ON v.fire_department_id = fd.id
    WHERE v.fire_department_id = ?
    ORDER BY v.name
  `).all(req.params.deptId);
  res.json(vehicles);
});

// POST /api/vehicles
router.post('/', authMiddleware, (req, res) => {
  const { name, fire_department_id } = req.body;

  if (!name) {
    return res.status(400).json({ error: 'Fahrzeugname ist erforderlich' });
  }

  const db = getDb();
  const deptId = req.user.role === 'admin' && fire_department_id
    ? fire_department_id
    : req.user.fire_department_id;

  // Normal users can only add to own department
  if (req.user.role !== 'admin' && fire_department_id && fire_department_id !== req.user.fire_department_id) {
    return res.status(403).json({ error: 'Keine Berechtigung für diese Feuerwehr' });
  }

  const result = db.prepare('INSERT INTO vehicles (name, fire_department_id) VALUES (?, ?)').run(name, deptId);
  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(result.lastInsertRowid);

  res.status(201).json(vehicle);
});

// PUT /api/vehicles/:id
router.put('/:id', authMiddleware, (req, res) => {
  const { name } = req.body;
  const db = getDb();

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(req.params.id);
  if (!vehicle) {
    return res.status(404).json({ error: 'Fahrzeug nicht gefunden' });
  }

  if (req.user.role !== 'admin' && vehicle.fire_department_id !== req.user.fire_department_id) {
    return res.status(403).json({ error: 'Keine Berechtigung' });
  }

  db.prepare('UPDATE vehicles SET name = ? WHERE id = ?').run(name, req.params.id);
  const updated = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(req.params.id);

  res.json(updated);
});

// DELETE /api/vehicles/:id
router.delete('/:id', authMiddleware, (req, res) => {
  const db = getDb();

  const vehicle = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(req.params.id);
  if (!vehicle) {
    return res.status(404).json({ error: 'Fahrzeug nicht gefunden' });
  }

  if (req.user.role !== 'admin' && vehicle.fire_department_id !== req.user.fire_department_id) {
    return res.status(403).json({ error: 'Keine Berechtigung' });
  }

  db.prepare('DELETE FROM vehicles WHERE id = ?').run(req.params.id);
  res.json({ message: 'Fahrzeug gelöscht' });
});

module.exports = router;
