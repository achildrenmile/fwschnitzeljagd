const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcrypt');
const { generateCode } = require('./auth');

const DB_PATH = path.join(__dirname, '..', 'data', 'schnitzeljagd.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema();
  }
  return db;
}

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS fire_departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      code_hash TEXT NOT NULL,
      fire_department_id INTEGER REFERENCES fire_departments(id),
      role TEXT CHECK(role IN ('admin', 'normal')) DEFAULT 'normal',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      fire_department_id INTEGER NOT NULL REFERENCES fire_departments(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL,
      fire_department_id INTEGER REFERENCES fire_departments(id),
      is_shared INTEGER DEFAULT 0,
      category TEXT DEFAULT NULL,
      created_by INTEGER REFERENCES users(id),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS hunts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_by INTEGER REFERENCES users(id),
      fire_department_id INTEGER REFERENCES fire_departments(id),
      status TEXT CHECK(status IN ('draft', 'active', 'finished')) DEFAULT 'draft',
      own_question_percentage INTEGER DEFAULT 50,
      questions_per_vehicle INTEGER DEFAULT 3,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      started_at DATETIME,
      finished_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS hunt_vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hunt_id INTEGER NOT NULL REFERENCES hunts(id) ON DELETE CASCADE,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
      fire_department_id INTEGER NOT NULL REFERENCES fire_departments(id)
    );

    CREATE TABLE IF NOT EXISTS hunt_stations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hunt_id INTEGER NOT NULL REFERENCES hunts(id) ON DELETE CASCADE,
      hunt_vehicle_id INTEGER NOT NULL REFERENCES hunt_vehicles(id) ON DELETE CASCADE,
      question_id INTEGER NOT NULL REFERENCES questions(id),
      station_order INTEGER NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      status TEXT CHECK(status IN ('pending', 'reached', 'correct', 'wrong')) DEFAULT 'pending',
      reached_at DATETIME,
      resolved_at DATETIME
    );

    CREATE TABLE IF NOT EXISTS vehicle_positions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      hunt_vehicle_id INTEGER NOT NULL REFERENCES hunt_vehicles(id) ON DELETE CASCADE,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Create admin user if no users exist
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (userCount.count === 0) {
    createAdminUser();
  }
}

function createAdminUser() {
  const code = generateCode();
  const hash = bcrypt.hashSync(code, 10);

  // Create admin fire department
  const deptStmt = db.prepare('INSERT OR IGNORE INTO fire_departments (name) VALUES (?)');
  deptStmt.run('Administration');
  const dept = db.prepare('SELECT id FROM fire_departments WHERE name = ?').get('Administration');

  const stmt = db.prepare(
    'INSERT INTO users (username, code_hash, fire_department_id, role) VALUES (?, ?, ?, ?)'
  );
  stmt.run('admin', hash, dept.id, 'admin');

  console.log('');
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║           ADMIN-KONTO ERSTELLT                      ║');
  console.log('╠══════════════════════════════════════════════════════╣');
  console.log(`║  Benutzername: admin                                 ║`);
  console.log(`║  Sicherheitscode: ${code}                           ║`);
  console.log('║                                                      ║');
  console.log('║  DIESEN CODE JETZT NOTIEREN!                        ║');
  console.log('╚══════════════════════════════════════════════════════╝');
  console.log('');
}

module.exports = { getDb };
