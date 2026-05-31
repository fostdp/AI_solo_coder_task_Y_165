const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

const dataDir = path.join(__dirname, '..', '..', 'data');
const dbPath = path.join(dataDir, 'heart-valve.db');

if (!fs.existsSync(dbPath)) {
  console.log('数据库不存在，无需迁移');
  process.exit(0);
}

const db = new sqlite3.Database(dbPath);

db.serialize(() => {
  console.log('开始数据库迁移...');
  
  db.run("ALTER TABLE simulations ADD COLUMN prolapse_level REAL DEFAULT 0", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('prolapse_level列已存在');
      } else {
        console.error('添加prolapse_level列失败:', err.message);
      }
    } else {
      console.log('成功添加prolapse_level列');
    }
  });
  
  db.run("ALTER TABLE simulations ADD COLUMN myocardial_relaxation REAL DEFAULT 1.0", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('myocardial_relaxation列已存在');
      } else {
        console.error('添加myocardial_relaxation列失败:', err.message);
      }
    } else {
      console.log('成功添加myocardial_relaxation列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN phase REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('phase列已存在');
      } else {
        console.error('添加phase列失败:', err.message);
      }
    } else {
      console.log('成功添加phase列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN vorticity_field TEXT", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('vorticity_field列已存在');
      } else {
        console.error('添加vorticity_field列失败:', err.message);
      }
    } else {
      console.log('成功添加vorticity_field列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN regurgitant_orifice_area REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('regurgitant_orifice_area列已存在');
      } else {
        console.error('添加regurgitant_orifice_area列失败:', err.message);
      }
    } else {
      console.log('成功添加regurgitant_orifice_area列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN effective_orifice_area REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('effective_orifice_area列已存在');
      } else {
        console.error('添加effective_orifice_area列失败:', err.message);
      }
    } else {
      console.log('成功添加effective_orifice_area列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN valve_opening_distance REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('valve_opening_distance列已存在');
      } else {
        console.error('添加valve_opening_distance列失败:', err.message);
      }
    } else {
      console.log('成功添加valve_opening_distance列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN e_peak_velocity REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('e_peak_velocity列已存在');
      } else {
        console.error('添加e_peak_velocity列失败:', err.message);
      }
    } else {
      console.log('成功添加e_peak_velocity列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN a_peak_velocity REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('a_peak_velocity列已存在');
      } else {
        console.error('添加a_peak_velocity列失败:', err.message);
      }
    } else {
      console.log('成功添加a_peak_velocity列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN e_a_ratio REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('e_a_ratio列已存在');
      } else {
        console.error('添加e_a_ratio列失败:', err.message);
      }
    } else {
      console.log('成功添加e_a_ratio列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN regurgitation_fraction REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('regurgitation_fraction列已存在');
      } else {
        console.error('添加regurgitation_fraction列失败:', err.message);
      }
    } else {
      console.log('成功添加regurgitation_fraction列');
    }
  });
  
  db.run("ALTER TABLE snapshots ADD COLUMN myocardial_relaxation_factor REAL", (err) => {
    if (err) {
      if (err.message.includes('duplicate column name')) {
        console.log('myocardial_relaxation_factor列已存在');
      } else {
        console.error('添加myocardial_relaxation_factor列失败:', err.message);
      }
    } else {
      console.log('成功添加myocardial_relaxation_factor列');
    }
  }, () => {
    console.log('数据库迁移完成');
    db.close();
  });
});
