const express = require('express');
const { getDb } = require('../db');
const { authMiddleware } = require('../auth');

const router = express.Router();

// GET /api/hunts - list hunts
router.get('/', authMiddleware, (req, res) => {
  const db = getDb();
  let hunts;

  if (req.user.role === 'admin') {
    hunts = db.prepare(`
      SELECT h.*, fd.name as fire_department_name, u.username as created_by_name
      FROM hunts h
      LEFT JOIN fire_departments fd ON h.fire_department_id = fd.id
      LEFT JOIN users u ON h.created_by = u.id
      ORDER BY h.created_at DESC
    `).all();
  } else {
    hunts = db.prepare(`
      SELECT h.*, fd.name as fire_department_name, u.username as created_by_name
      FROM hunts h
      LEFT JOIN fire_departments fd ON h.fire_department_id = fd.id
      LEFT JOIN users u ON h.created_by = u.id
      WHERE h.fire_department_id = ? OR h.status = 'active'
      ORDER BY h.created_at DESC
    `).all(req.user.fire_department_id);
  }

  res.json(hunts);
});

// GET /api/hunts/active - get active hunts the user can participate in
router.get('/active', authMiddleware, (req, res) => {
  const db = getDb();
  const hunts = db.prepare(`
    SELECT DISTINCT h.*, fd.name as fire_department_name
    FROM hunts h
    LEFT JOIN fire_departments fd ON h.fire_department_id = fd.id
    JOIN hunt_vehicles hv ON hv.hunt_id = h.id
    WHERE h.status = 'active'
      AND hv.fire_department_id = ?
  `).all(req.user.fire_department_id);

  res.json(hunts);
});

// GET /api/hunts/:id
router.get('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare(`
    SELECT h.*, fd.name as fire_department_name
    FROM hunts h
    LEFT JOIN fire_departments fd ON h.fire_department_id = fd.id
    WHERE h.id = ?
  `).get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  // Get vehicles for this hunt
  const vehicles = db.prepare(`
    SELECT hv.*, v.name as vehicle_name, fd.name as fire_department_name
    FROM hunt_vehicles hv
    JOIN vehicles v ON hv.vehicle_id = v.id
    JOIN fire_departments fd ON hv.fire_department_id = fd.id
    WHERE hv.hunt_id = ?
  `).all(hunt.id);

  // Get stations for this hunt
  const stations = db.prepare(`
    SELECT hs.*, q.text as question_text, hv.vehicle_id,
           v.name as vehicle_name, fd.name as fire_department_name
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    JOIN hunt_vehicles hv ON hs.hunt_vehicle_id = hv.id
    JOIN vehicles v ON hv.vehicle_id = v.id
    JOIN fire_departments fd ON hv.fire_department_id = fd.id
    WHERE hs.hunt_id = ?
    ORDER BY hv.id, hs.station_order
  `).all(hunt.id);

  res.json({ ...hunt, vehicles, stations });
});

// POST /api/hunts
router.post('/', authMiddleware, (req, res) => {
  const { name, own_question_percentage, questions_per_vehicle } = req.body;

  if (!name || name.trim().length === 0) {
    return res.status(400).json({ error: 'Name ist erforderlich' });
  }

  const db = getDb();
  const deptId = req.user.fire_department_id;

  const result = db.prepare(
    'INSERT INTO hunts (name, created_by, fire_department_id, own_question_percentage, questions_per_vehicle) VALUES (?, ?, ?, ?, ?)'
  ).run(
    name.trim(),
    req.user.id,
    deptId,
    own_question_percentage ?? 50,
    questions_per_vehicle ?? 3
  );

  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json(hunt);
});

// PUT /api/hunts/:id
router.put('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  if (req.user.role !== 'admin' && hunt.fire_department_id !== req.user.fire_department_id) {
    return res.status(403).json({ error: 'Keine Berechtigung' });
  }

  const { name, own_question_percentage, questions_per_vehicle } = req.body;

  db.prepare(`
    UPDATE hunts SET
      name = COALESCE(?, name),
      own_question_percentage = COALESCE(?, own_question_percentage),
      questions_per_vehicle = COALESCE(?, questions_per_vehicle)
    WHERE id = ?
  `).run(name, own_question_percentage, questions_per_vehicle, req.params.id);

  const updated = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// POST /api/hunts/:id/vehicles - add vehicles to hunt
router.post('/:id/vehicles', authMiddleware, (req, res) => {
  const { vehicles } = req.body; // Array of { vehicle_id, fire_department_id }

  if (!vehicles || !Array.isArray(vehicles) || vehicles.length === 0) {
    return res.status(400).json({ error: 'Mindestens ein Fahrzeug ist erforderlich' });
  }

  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  // Clear existing vehicles
  db.prepare('DELETE FROM hunt_vehicles WHERE hunt_id = ?').run(hunt.id);

  const stmt = db.prepare(
    'INSERT INTO hunt_vehicles (hunt_id, vehicle_id, fire_department_id) VALUES (?, ?, ?)'
  );

  const insertMany = db.transaction((vehs) => {
    for (const v of vehs) {
      stmt.run(hunt.id, v.vehicle_id, v.fire_department_id);
    }
  });

  insertMany(vehicles);

  const huntVehicles = db.prepare(`
    SELECT hv.*, v.name as vehicle_name, fd.name as fire_department_name
    FROM hunt_vehicles hv
    JOIN vehicles v ON hv.vehicle_id = v.id
    JOIN fire_departments fd ON hv.fire_department_id = fd.id
    WHERE hv.hunt_id = ?
  `).all(hunt.id);

  res.json(huntVehicles);
});

// POST /api/hunts/:id/stations - set stations for the hunt
router.post('/:id/stations', authMiddleware, (req, res) => {
  const { stations } = req.body;
  // stations: Array of { hunt_vehicle_id, question_id, station_order, latitude, longitude }

  if (!stations || !Array.isArray(stations) || stations.length === 0) {
    return res.status(400).json({ error: 'Mindestens eine Station ist erforderlich' });
  }

  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  // Clear existing stations
  db.prepare('DELETE FROM hunt_stations WHERE hunt_id = ?').run(hunt.id);

  const stmt = db.prepare(
    'INSERT INTO hunt_stations (hunt_id, hunt_vehicle_id, question_id, station_order, latitude, longitude) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const insertMany = db.transaction((stns) => {
    for (const s of stns) {
      stmt.run(hunt.id, s.hunt_vehicle_id, s.question_id, s.station_order, s.latitude, s.longitude);
    }
  });

  insertMany(stations);

  const huntStations = db.prepare(`
    SELECT hs.*, q.text as question_text
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    WHERE hs.hunt_id = ?
    ORDER BY hs.hunt_vehicle_id, hs.station_order
  `).all(hunt.id);

  res.json(huntStations);
});

// POST /api/hunts/:id/auto-assign - auto assign questions to vehicles
router.post('/:id/auto-assign', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  const huntVehicles = db.prepare('SELECT * FROM hunt_vehicles WHERE hunt_id = ?').all(hunt.id);

  if (huntVehicles.length === 0) {
    return res.status(400).json({ error: 'Keine Fahrzeuge zugeordnet' });
  }

  // Get question pools
  const ownQuestions = db.prepare(`
    SELECT id FROM questions
    WHERE fire_department_id = ? OR (is_shared = 1 AND fire_department_id IS NOT NULL)
  `).all(hunt.fire_department_id);

  const generalQuestions = db.prepare(`
    SELECT id FROM questions WHERE fire_department_id IS NULL
  `).all();

  const ownPct = hunt.own_question_percentage / 100;
  const perVehicle = hunt.questions_per_vehicle;

  const assignedQuestions = {};

  for (const hv of huntVehicles) {
    const ownCount = Math.round(perVehicle * ownPct);
    const generalCount = perVehicle - ownCount;

    const shuffledOwn = [...ownQuestions].sort(() => Math.random() - 0.5);
    const shuffledGeneral = [...generalQuestions].sort(() => Math.random() - 0.5);

    const selected = [
      ...shuffledOwn.slice(0, ownCount),
      ...shuffledGeneral.slice(0, generalCount),
    ].sort(() => Math.random() - 0.5);

    // If not enough questions, fill from the other pool
    while (selected.length < perVehicle && shuffledOwn.length > selected.filter(q => ownQuestions.some(oq => oq.id === q.id)).length) {
      const next = shuffledOwn.find(q => !selected.some(s => s.id === q.id));
      if (next) selected.push(next);
      else break;
    }
    while (selected.length < perVehicle && shuffledGeneral.length > selected.filter(q => generalQuestions.some(gq => gq.id === q.id)).length) {
      const next = shuffledGeneral.find(q => !selected.some(s => s.id === q.id));
      if (next) selected.push(next);
      else break;
    }

    assignedQuestions[hv.id] = selected.slice(0, perVehicle);
  }

  res.json(assignedQuestions);
});

// POST /api/hunts/:id/start
router.post('/:id/start', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  if (hunt.status !== 'draft') {
    return res.status(400).json({ error: 'Schnitzeljagd kann nur aus dem Entwurf-Status gestartet werden' });
  }

  // Check that stations are configured
  const stationCount = db.prepare('SELECT COUNT(*) as count FROM hunt_stations WHERE hunt_id = ?').get(hunt.id);
  if (stationCount.count === 0) {
    return res.status(400).json({ error: 'Keine Stationen konfiguriert' });
  }

  db.prepare("UPDATE hunts SET status = 'active', started_at = CURRENT_TIMESTAMP WHERE id = ?").run(hunt.id);

  const updated = db.prepare('SELECT * FROM hunts WHERE id = ?').get(hunt.id);
  res.json(updated);
});

// POST /api/hunts/:id/finish
router.post('/:id/finish', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  db.prepare("UPDATE hunts SET status = 'finished', finished_at = CURRENT_TIMESTAMP WHERE id = ?").run(hunt.id);

  const updated = db.prepare('SELECT * FROM hunts WHERE id = ?').get(hunt.id);
  res.json(updated);
});

// POST /api/hunts/:id/station/:stationId/resolve
router.post('/:id/station/:stationId/resolve', authMiddleware, (req, res) => {
  const { status } = req.body; // 'correct' or 'wrong'

  if (!['correct', 'wrong'].includes(status)) {
    return res.status(400).json({ error: 'Status muss "correct" oder "wrong" sein' });
  }

  const db = getDb();
  const station = db.prepare('SELECT * FROM hunt_stations WHERE id = ? AND hunt_id = ?').get(
    req.params.stationId,
    req.params.id
  );

  if (!station) {
    return res.status(404).json({ error: 'Station nicht gefunden' });
  }

  db.prepare(
    'UPDATE hunt_stations SET status = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ?'
  ).run(status, station.id);

  const updated = db.prepare(`
    SELECT hs.*, q.text as question_text
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    WHERE hs.id = ?
  `).get(station.id);

  res.json(updated);
});

// GET /api/hunts/:id/vehicle/:huntVehicleId/current-station
router.get('/:id/vehicle/:huntVehicleId/current-station', authMiddleware, (req, res) => {
  const db = getDb();

  const station = db.prepare(`
    SELECT hs.*, q.text as question_text
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    WHERE hs.hunt_id = ? AND hs.hunt_vehicle_id = ? AND hs.status IN ('pending', 'reached', 'wrong')
    ORDER BY hs.station_order ASC
    LIMIT 1
  `).get(req.params.id, req.params.huntVehicleId);

  const totalStations = db.prepare(
    'SELECT COUNT(*) as count FROM hunt_stations WHERE hunt_id = ? AND hunt_vehicle_id = ?'
  ).get(req.params.id, req.params.huntVehicleId);

  const completedStations = db.prepare(
    "SELECT COUNT(*) as count FROM hunt_stations WHERE hunt_id = ? AND hunt_vehicle_id = ? AND status = 'correct'"
  ).get(req.params.id, req.params.huntVehicleId);

  res.json({
    station,
    total: totalStations.count,
    completed: completedStations.count,
    all_done: !station,
  });
});

// GET /api/hunts/:id/overview - get full overview for command view
router.get('/:id/overview', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  const vehicles = db.prepare(`
    SELECT hv.*, v.name as vehicle_name, fd.name as fire_department_name
    FROM hunt_vehicles hv
    JOIN vehicles v ON hv.vehicle_id = v.id
    JOIN fire_departments fd ON hv.fire_department_id = fd.id
    WHERE hv.hunt_id = ?
  `).all(hunt.id);

  const stations = db.prepare(`
    SELECT hs.*, q.text as question_text
    FROM hunt_stations hs
    JOIN questions q ON hs.question_id = q.id
    WHERE hs.hunt_id = ?
    ORDER BY hs.hunt_vehicle_id, hs.station_order
  `).all(hunt.id);

  // Get latest positions
  const positions = db.prepare(`
    SELECT vp.*
    FROM vehicle_positions vp
    INNER JOIN (
      SELECT hunt_vehicle_id, MAX(timestamp) as max_ts
      FROM vehicle_positions
      WHERE hunt_vehicle_id IN (SELECT id FROM hunt_vehicles WHERE hunt_id = ?)
      GROUP BY hunt_vehicle_id
    ) latest ON vp.hunt_vehicle_id = latest.hunt_vehicle_id AND vp.timestamp = latest.max_ts
  `).all(hunt.id);

  res.json({
    hunt,
    vehicles: vehicles.map(v => ({
      ...v,
      stations: stations.filter(s => s.hunt_vehicle_id === v.id),
      position: positions.find(p => p.hunt_vehicle_id === v.id) || null,
    })),
  });
});

// DELETE /api/hunts/:id
router.delete('/:id', authMiddleware, (req, res) => {
  const db = getDb();
  const hunt = db.prepare('SELECT * FROM hunts WHERE id = ?').get(req.params.id);

  if (!hunt) {
    return res.status(404).json({ error: 'Schnitzeljagd nicht gefunden' });
  }

  if (req.user.role !== 'admin' && hunt.fire_department_id !== req.user.fire_department_id) {
    return res.status(403).json({ error: 'Keine Berechtigung' });
  }

  db.prepare('DELETE FROM hunts WHERE id = ?').run(req.params.id);
  res.json({ message: 'Schnitzeljagd gelöscht' });
});

// GET /api/hunts/:id/vehicles-for-department
router.get('/:id/vehicles-for-department', authMiddleware, (req, res) => {
  const db = getDb();
  const huntVehicles = db.prepare(`
    SELECT hv.*, v.name as vehicle_name
    FROM hunt_vehicles hv
    JOIN vehicles v ON hv.vehicle_id = v.id
    WHERE hv.hunt_id = ? AND hv.fire_department_id = ?
  `).all(req.params.id, req.user.fire_department_id);

  res.json(huntVehicles);
});

module.exports = router;
