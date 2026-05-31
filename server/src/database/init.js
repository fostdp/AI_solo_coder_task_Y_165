const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'heart-valve.db');
const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS simulations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      pressure_diff REAL NOT NULL,
      valve_stiffness REAL NOT NULL,
      regurgitation_volume REAL,
      max_velocity REAL,
      notes TEXT,
      prolapse_level REAL DEFAULT 0,
      myocardial_relaxation REAL DEFAULT 1.0
    );

    CREATE TABLE IF NOT EXISTS snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      simulation_id INTEGER NOT NULL,
      timestamp REAL NOT NULL,
      phase REAL,
      leaflet_positions TEXT NOT NULL,
      velocity_field TEXT NOT NULL,
      pressure_field TEXT NOT NULL,
      vorticity_field TEXT,
      regurgitant_orifice_area REAL,
      effective_orifice_area REAL,
      valve_opening_distance REAL,
      e_peak_velocity REAL,
      a_peak_velocity REAL,
      e_a_ratio REAL,
      regurgitation_fraction REAL,
      myocardial_relaxation_factor REAL,
      FOREIGN KEY (simulation_id) REFERENCES simulations(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS parameters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      simulation_id INTEGER NOT NULL,
      heart_rate REAL DEFAULT 75,
      blood_viscosity REAL DEFAULT 0.004,
      blood_density REAL DEFAULT 1060,
      FOREIGN KEY (simulation_id) REFERENCES simulations(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_snapshots_simulation_id ON snapshots(simulation_id);
    CREATE INDEX IF NOT EXISTS idx_snapshots_timestamp ON snapshots(timestamp);
  `, (err) => {
    if (err) {
      console.error('数据库初始化失败:', err.message);
    } else {
      console.log('数据库初始化完成');
    }
    db.close();
  });
});
