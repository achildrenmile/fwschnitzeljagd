const express = require('express');
const { getDb } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// GET /api/questions - get all visible questions for user
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();

  let questions;
  if (req.user.role === 'admin') {
    questions = db.prepare(`
      SELECT q.*, fd.name as fire_department_name, u.username as created_by_name
      FROM questions q
      LEFT JOIN fire_departments fd ON q.fire_department_id = fd.id
      LEFT JOIN users u ON q.created_by = u.id
      ORDER BY q.created_at DESC
    `).all();
  } else {
    // Normal user sees: general questions + own questions + shared questions from others
    questions = db.prepare(`
      SELECT q.*, fd.name as fire_department_name, u.username as created_by_name
      FROM questions q
      LEFT JOIN fire_departments fd ON q.fire_department_id = fd.id
      LEFT JOIN users u ON q.created_by = u.id
      WHERE q.fire_department_id IS NULL
         OR q.fire_department_id = ?
         OR q.is_shared = 1
      ORDER BY q.created_at DESC
    `).all(req.user.fire_department_id);
  }

  res.json(questions);
});

// POST /api/questions
router.post('/', authMiddleware, (req, res) => {
  const { text, category, is_shared } = req.body;

  if (!text || text.trim().length === 0) {
    return res.status(400).json({ error: 'Fragetext ist erforderlich' });
  }

  const db = getDb();

  // Admin can create general questions (fire_department_id = NULL)
  const fire_department_id = req.user.role === 'admin' && req.body.is_general
    ? null
    : req.user.fire_department_id;

  const result = db.prepare(
    'INSERT INTO questions (text, fire_department_id, is_shared, category, created_by) VALUES (?, ?, ?, ?, ?)'
  ).run(text.trim(), fire_department_id, is_shared ? 1 : 0, category || null, req.user.id);

  const question = db.prepare(`
    SELECT q.*, fd.name as fire_department_name
    FROM questions q
    LEFT JOIN fire_departments fd ON q.fire_department_id = fd.id
    WHERE q.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json(question);
});

// PUT /api/questions/:id
router.put('/:id', authMiddleware, (req, res) => {
  const { text, category, is_shared } = req.body;
  const db = getDb();

  const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(req.params.id);
  if (!question) {
    return res.status(404).json({ error: 'Frage nicht gefunden' });
  }

  // Check permissions
  if (req.user.role !== 'admin') {
    if (question.fire_department_id !== req.user.fire_department_id) {
      return res.status(403).json({ error: 'Keine Berechtigung' });
    }
    if (question.fire_department_id === null) {
      return res.status(403).json({ error: 'Allgemeine Fragen können nur von Administratoren bearbeitet werden' });
    }
  }

  db.prepare(
    'UPDATE questions SET text = ?, category = ?, is_shared = ? WHERE id = ?'
  ).run(text?.trim() || question.text, category !== undefined ? category : question.category, is_shared !== undefined ? (is_shared ? 1 : 0) : question.is_shared, req.params.id);

  const updated = db.prepare(`
    SELECT q.*, fd.name as fire_department_name
    FROM questions q
    LEFT JOIN fire_departments fd ON q.fire_department_id = fd.id
    WHERE q.id = ?
  `).get(req.params.id);

  res.json(updated);
});

// DELETE /api/questions/:id
router.delete('/:id', authMiddleware, (req, res) => {
  const db = getDb();

  const question = db.prepare('SELECT * FROM questions WHERE id = ?').get(req.params.id);
  if (!question) {
    return res.status(404).json({ error: 'Frage nicht gefunden' });
  }

  if (req.user.role !== 'admin') {
    if (question.fire_department_id !== req.user.fire_department_id) {
      return res.status(403).json({ error: 'Keine Berechtigung' });
    }
    if (question.fire_department_id === null) {
      return res.status(403).json({ error: 'Allgemeine Fragen können nur von Administratoren gelöscht werden' });
    }
  }

  db.prepare('DELETE FROM questions WHERE id = ?').run(req.params.id);
  res.json({ message: 'Frage gelöscht' });
});

module.exports = router;
