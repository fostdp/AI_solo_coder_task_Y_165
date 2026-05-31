import express from 'express';
import { runQuery, getQuery, allQuery } from '../database/db.js';
import { cacheService } from '../services/cache.js';
import { metricsService } from '../services/metrics.js';
import { logger } from '../utils/logger.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;
    
    const cacheKey = `simulations:list:${page}:${limit}`;
    const cached = await cacheService.get(cacheKey);
    
    if (cached) {
      return res.json(cached);
    }
    
    const simulations = await allQuery(`
      SELECT s.*, 
             p.heart_rate, p.blood_viscosity, p.blood_density
      FROM simulations s
      LEFT JOIN parameters p ON s.id = p.simulation_id
      ORDER BY s.created_at DESC
      LIMIT ? OFFSET ?
    `, [limit, offset]);
    
    const total = await getQuery('SELECT COUNT(*) as count FROM simulations');
    
    const result = {
      data: simulations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: total.count,
        pages: Math.ceil(total.count / limit)
      }
    };
    
    await cacheService.set(cacheKey, result, 60);
    
    res.json(result);
  } catch (err) {
    logger.error('获取模拟列表失败', { error: err.message });
    res.status(500).json({ error: '获取模拟列表失败' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const cacheKey = `simulations:${req.params.id}`;
    const cached = await cacheService.get(cacheKey);
    
    if (cached) {
      return res.json(cached);
    }
    
    const simulation = await getQuery(`
      SELECT s.*, 
             p.heart_rate, p.blood_viscosity, p.blood_density
      FROM simulations s
      LEFT JOIN parameters p ON s.id = p.simulation_id
      WHERE s.id = ?
    `, [req.params.id]);
    
    if (!simulation) {
      return res.status(404).json({ error: '模拟记录不存在' });
    }
    
    await cacheService.set(cacheKey, simulation, 300);
    
    res.json(simulation);
  } catch (err) {
    logger.error('获取模拟失败', { error: err.message, id: req.params.id });
    res.status(500).json({ error: '获取模拟失败' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { 
      name, 
      pressure_diff, 
      valve_stiffness, 
      regurgitation_volume,
      max_velocity,
      notes,
      heart_rate = 75,
      blood_viscosity = 0.004,
      blood_density = 1060,
      prolapse_level = 0,
      myocardial_relaxation = 1.0
    } = req.body;
    
    if (!name || pressure_diff == null || valve_stiffness == null) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    
    const simResult = await runQuery(`
      INSERT INTO simulations (name, pressure_diff, valve_stiffness, regurgitation_volume, max_velocity, notes, prolapse_level, myocardial_relaxation)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `, [name, pressure_diff, valve_stiffness, regurgitation_volume, max_velocity, notes, prolapse_level, myocardial_relaxation]);
    
    const simulationId = simResult.lastID;
    
    await runQuery(`
      INSERT INTO parameters (simulation_id, heart_rate, blood_viscosity, blood_density)
      VALUES (?, ?, ?, ?)
    `, [simulationId, heart_rate, blood_viscosity, blood_density]);
    
    const simulation = await getQuery(`
      SELECT s.*, 
             p.heart_rate, p.blood_viscosity, p.blood_density
      FROM simulations s
      LEFT JOIN parameters p ON s.id = p.simulation_id
      WHERE s.id = ?
    `, [simulationId]);
    
    metricsService.incrementSimulation();
    await cacheService.clearPattern('simulations:list:*');
    
    res.status(201).json(simulation);
  } catch (err) {
    logger.error('创建模拟失败', { error: err.message, stack: err.stack });
    res.status(500).json({ error: '创建模拟失败' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const { 
      name, 
      pressure_diff, 
      valve_stiffness, 
      regurgitation_volume,
      max_velocity,
      notes,
      heart_rate,
      blood_viscosity,
      blood_density,
      prolapse_level,
      myocardial_relaxation
    } = req.body;
    
    const simulation = await getQuery('SELECT * FROM simulations WHERE id = ?', [req.params.id]);
    if (!simulation) {
      return res.status(404).json({ error: '模拟记录不存在' });
    }
    
    await runQuery(`
      UPDATE simulations 
      SET name = COALESCE(?, name),
          pressure_diff = COALESCE(?, pressure_diff),
          valve_stiffness = COALESCE(?, valve_stiffness),
          regurgitation_volume = COALESCE(?, regurgitation_volume),
          max_velocity = COALESCE(?, max_velocity),
          notes = COALESCE(?, notes),
          prolapse_level = COALESCE(?, prolapse_level),
          myocardial_relaxation = COALESCE(?, myocardial_relaxation)
      WHERE id = ?
    `, [name, pressure_diff, valve_stiffness, regurgitation_volume, max_velocity, notes, prolapse_level, myocardial_relaxation, req.params.id]);
    
    const paramExists = await getQuery('SELECT id FROM parameters WHERE simulation_id = ?', [req.params.id]);
    
    if (paramExists) {
      await runQuery(`
        UPDATE parameters 
        SET heart_rate = COALESCE(?, heart_rate),
            blood_viscosity = COALESCE(?, blood_viscosity),
            blood_density = COALESCE(?, blood_density)
        WHERE simulation_id = ?
      `, [heart_rate, blood_viscosity, blood_density, req.params.id]);
    } else {
      await runQuery(`
        INSERT INTO parameters (simulation_id, heart_rate, blood_viscosity, blood_density)
        VALUES (?, COALESCE(?, 75), COALESCE(?, 0.004), COALESCE(?, 1060))
      `, [req.params.id, heart_rate, blood_viscosity, blood_density]);
    }
    
    const updated = await getQuery(`
      SELECT s.*, 
             p.heart_rate, p.blood_viscosity, p.blood_density
      FROM simulations s
      LEFT JOIN parameters p ON s.id = p.simulation_id
      WHERE s.id = ?
    `, [req.params.id]);
    
    await cacheService.clearPattern(`simulations:${req.params.id}`);
    await cacheService.clearPattern('simulations:list:*');
    
    res.json(updated);
  } catch (err) {
    logger.error('更新模拟失败', { error: err.message, id: req.params.id });
    res.status(500).json({ error: '更新模拟失败' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const result = await runQuery('DELETE FROM simulations WHERE id = ?', [req.params.id]);
    
    if (result.changes === 0) {
      return res.status(404).json({ error: '模拟记录不存在' });
    }
    
    metricsService.decrementSimulation();
    await cacheService.clearPattern(`simulations:${req.params.id}`);
    await cacheService.clearPattern('simulations:list:*');
    await cacheService.clearPattern(`snapshots:${req.params.id}:*`);
    
    res.json({ message: '删除成功' });
  } catch (err) {
    logger.error('删除模拟失败', { error: err.message, id: req.params.id });
    res.status(500).json({ error: '删除模拟失败' });
  }
});

export default router;
