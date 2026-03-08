const express = require('express');
const { getDb } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// GET /api/departments
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  const departments = db.prepare('SELECT * FROM fire_departments ORDER BY name').all();
  res.json(departments);
});

// GET /api/departments/:id
router.get('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const dept = db.prepare('SELECT * FROM fire_departments WHERE id = ?').get(req.params.id);
  if (!dept) {
    return res.status(404).json({ error: 'Feuerwehr nicht gefunden' });
  }
  res.json(dept);
});

module.exports = router;
