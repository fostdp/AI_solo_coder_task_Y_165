import express from 'express';
import { influxDBService } from '../services/influxdb.js';
import { metricsService } from '../services/metrics.js';
import { cacheService } from '../services/cache.js';
import { logger } from '../utils/logger.js';
import { runQuery, getQuery, allQuery } from '../database/db.js';

const router = express.Router();

router.get('/simulation/:simulationId', async (req, res) => {
  try {
    const { simulationId } = req.params;
    const { start_time, end_time, limit, source } = req.query;
    
    const cacheKey = `snapshots:${simulationId}:${start_time || ''}:${end_time || ''}:${limit || ''}`;
    
    if (source !== 'influxdb') {
      const cached = await cacheService.get(cacheKey);
      if (cached) {
        return res.json(cached);
      }
    }
    
    if (source === 'influxdb' && influxDBService.isConnected()) {
      const start = start_time || new Date(Date.now() - 3600000).toISOString();
      const end = end_time || new Date().toISOString();
      
      const influxData = await influxDBService.queryFlowFieldData(simulationId, start, end);
      return res.json({ source: 'influxdb', data: influxData });
    }
    
    let query = `
      SELECT id, simulation_id, timestamp, phase, leaflet_positions, velocity_field, 
             pressure_field, vorticity_field, regurgitant_orifice_area, 
             effective_orifice_area, valve_opening_distance, e_peak_velocity, 
             a_peak_velocity, e_a_ratio, regurgitation_fraction, 
             myocardial_relaxation_factor
      FROM snapshots 
      WHERE simulation_id = ?
    `;
    const params = [simulationId];
    
    if (start_time != null) {
      query += ' AND timestamp >= ?';
      params.push(start_time);
    }
    if (end_time != null) {
      query += ' AND timestamp <= ?';
      params.push(end_time);
    }
    
    query += ' ORDER BY timestamp ASC';
    
    if (limit != null) {
      query += ' LIMIT ?';
      params.push(limit);
    }
    
    const snapshots = await allQuery(query, params);
    
    const parsedSnapshots = snapshots.map(s => ({
      ...s,
      leaflet_positions: JSON.parse(s.leaflet_positions),
      velocity_field: JSON.parse(s.velocity_field),
      pressure_field: JSON.parse(s.pressure_field),
      vorticity_field: s.vorticity_field ? JSON.parse(s.vorticity_field) : null
    }));
    
    await cacheService.set(cacheKey, parsedSnapshots, 300);
    
    res.json(parsedSnapshots);
  } catch (err) {
    logger.error('获取快照失败', { error: err.message, simulationId: req.params.simulationId });
    res.status(500).json({ error: '获取快照失败' });
  }
});

router.get('/simulation/:simulationId/metrics/latest', async (req, res) => {
  try {
    const { simulationId } = req.params;
    const { limit } = req.query;
    
    if (influxDBService.isConnected()) {
      const data = await influxDBService.queryLatestMetrics(simulationId, limit || 100);
      return res.json({ source: 'influxdb', data });
    }
    
    const snapshots = await allQuery(`
      SELECT timestamp, phase, regurgitant_orifice_area, effective_orifice_area,
             e_peak_velocity, a_peak_velocity, e_a_ratio, regurgitation_fraction,
             myocardial_relaxation_factor
      FROM snapshots 
      WHERE simulation_id = ?
      ORDER BY timestamp DESC
      LIMIT ?
    `, [simulationId, limit || 100]);
    
    res.json({ source: 'sqlite', data: snapshots.reverse() });
  } catch (err) {
    logger.error('获取指标失败', { error: err.message });
    res.status(500).json({ error: '获取指标失败' });
  }
});

router.get('/simulation/:simulationId/metrics/aggregated', async (req, res) => {
  try {
    const { simulationId } = req.params;
    const { window } = req.query;
    
    if (influxDBService.isConnected()) {
      const data = await influxDBService.queryAggregatedMetrics(simulationId, window || '1m');
      return res.json({ source: 'influxdb', data });
    }
    
    res.json({ source: 'none', data: [], message: 'InfluxDB not available' });
  } catch (err) {
    logger.error('获取聚合指标失败', { error: err.message });
    res.status(500).json({ error: '获取聚合指标失败' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const snapshot = await getQuery(`
      SELECT id, simulation_id, timestamp, phase, leaflet_positions, velocity_field, 
             pressure_field, vorticity_field, regurgitant_orifice_area, 
             effective_orifice_area, valve_opening_distance, e_peak_velocity, 
             a_peak_velocity, e_a_ratio, regurgitation_fraction, 
             myocardial_relaxation_factor
      FROM snapshots 
      WHERE id = ?
    `, [req.params.id]);
    
    if (!snapshot) {
      return res.status(404).json({ error: '快照不存在' });
    }
    
    snapshot.leaflet_positions = JSON.parse(snapshot.leaflet_positions);
    snapshot.velocity_field = JSON.parse(snapshot.velocity_field);
    snapshot.pressure_field = JSON.parse(snapshot.pressure_field);
    snapshot.vorticity_field = snapshot.vorticity_field ? JSON.parse(snapshot.vorticity_field) : null;
    
    res.json(snapshot);
  } catch (err) {
    logger.error('获取快照失败', { error: err.message, id: req.params.id });
    res.status(500).json({ error: '获取快照失败' });
  }
});

router.post('/batch', async (req, res) => {
  try {
    const { simulation_id, snapshots } = req.body;
    
    if (!simulation_id || !Array.isArray(snapshots) || snapshots.length === 0) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    
    const simulation = await getQuery('SELECT id FROM simulations WHERE id = ?', [simulation_id]);
    if (!simulation) {
      return res.status(404).json({ error: '模拟记录不存在' });
    }
    
    for (const s of snapshots) {
      if (s.quantitative_metrics && influxDBService.isConnected()) {
        const metrics = {
          ...s.quantitative_metrics,
          phase: s.phase,
          max_velocity: s.quantitative_metrics.e_peak_velocity || 0,
          velocity_field: s.velocity_field
        };
        
        const success = await influxDBService.writeFlowFieldData(simulation_id, metrics);
        if (!success) {
          metricsService.incrementInfluxDBError();
        }
      }
    }
    
    const insertStmt = db.prepare(`
      INSERT INTO snapshots (
        simulation_id, timestamp, phase, leaflet_positions, velocity_field, 
        pressure_field, vorticity_field, regurgitant_orifice_area, 
        effective_orifice_area, valve_opening_distance, e_peak_velocity, 
        a_peak_velocity, e_a_ratio, regurgitation_fraction, 
        myocardial_relaxation_factor
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    
    await new Promise((resolve, reject) => {
      db.serialize(() => {
        db.run('BEGIN TRANSACTION');
        
        for (const s of snapshots) {
          const metrics = s.quantitative_metrics || {};
          insertStmt.run(
            simulation_id,
            s.timestamp,
            s.phase || null,
            JSON.stringify(s.leaflet_positions),
            JSON.stringify(s.velocity_field),
            JSON.stringify(s.pressure_field),
            s.vorticity_field ? JSON.stringify(s.vorticity_field) : null,
            metrics.regurgitant_orifice_area || null,
            metrics.effective_orifice_area || null,
            metrics.valve_opening_distance || null,
            metrics.e_peak_velocity || null,
            metrics.a_peak_velocity || null,
            metrics.e_a_ratio || null,
            metrics.regurgitation_fraction || null,
            metrics.myocardial_relaxation_factor || null
          );
          metricsService.incrementSnapshots();
        }
        
        db.run('COMMIT', (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
    
    await cacheService.clearPattern(`snapshots:${simulation_id}:*`);
    
    res.status(201).json({ 
      message: `成功创建 ${snapshots.length} 条快照`, 
      count: snapshots.length,
      influxdb_written: influxDBService.isConnected() 
    });
  } catch (err) {
    logger.error('批量创建快照失败', { error: err.message, stack: err.stack });
    await runQuery('ROLLBACK').catch(() => {});
    res.status(500).json({ error: '批量创建快照失败' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { 
      simulation_id, 
      timestamp, 
      phase,
      leaflet_positions, 
      velocity_field, 
      pressure_field,
      vorticity_field,
      quantitative_metrics = {}
    } = req.body;
    
    if (!simulation_id || timestamp == null || !leaflet_positions || !velocity_field || !pressure_field) {
      return res.status(400).json({ error: '缺少必要参数' });
    }
    
    const simulation = await getQuery('SELECT id FROM simulations WHERE id = ?', [simulation_id]);
    if (!simulation) {
      return res.status(404).json({ error: '模拟记录不存在' });
    }
    
    if (influxDBService.isConnected()) {
      const metrics = {
        ...quantitative_metrics,
        phase,
        max_velocity: quantitative_metrics.e_peak_velocity || 0,
        velocity_field
      };
      
      const success = await influxDBService.writeFlowFieldData(simulation_id, metrics);
      if (!success) {
        metricsService.incrementInfluxDBError();
      }
    }
    
    const result = await runQuery(`
      INSERT INTO snapshots (
        simulation_id, timestamp, phase, leaflet_positions, velocity_field, 
        pressure_field, vorticity_field, regurgitant_orifice_area, 
        effective_orifice_area, valve_opening_distance, e_peak_velocity, 
        a_peak_velocity, e_a_ratio, regurgitation_fraction, 
        myocardial_relaxation_factor
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      simulation_id,
      timestamp,
      phase || null,
      JSON.stringify(leaflet_positions),
      JSON.stringify(velocity_field),
      JSON.stringify(pressure_field),
      vorticity_field ? JSON.stringify(vorticity_field) : null,
      quantitative_metrics.regurgitant_orifice_area || null,
      quantitative_metrics.effective_orifice_area || null,
      quantitative_metrics.valve_opening_distance || null,
      quantitative_metrics.e_peak_velocity || null,
      quantitative_metrics.a_peak_velocity || null,
      quantitative_metrics.e_a_ratio || null,
      quantitative_metrics.regurgitation_fraction || null,
      quantitative_metrics.myocardial_relaxation_factor || null
    ]);
    
    metricsService.incrementSnapshots();
    await cacheService.clearPattern(`snapshots:${simulation_id}:*`);
    
    const snapshot = await getQuery(`
      SELECT id, simulation_id, timestamp, phase, leaflet_positions, velocity_field, 
             pressure_field, vorticity_field, regurgitant_orifice_area, 
             effective_orifice_area, valve_opening_distance, e_peak_velocity, 
             a_peak_velocity, e_a_ratio, regurgitation_fraction, 
             myocardial_relaxation_factor
      FROM snapshots 
      WHERE id = ?
    `, [result.lastID]);
    
    snapshot.leaflet_positions = JSON.parse(snapshot.leaflet_positions);
    snapshot.velocity_field = JSON.parse(snapshot.velocity_field);
    snapshot.pressure_field = JSON.parse(snapshot.pressure_field);
    snapshot.vorticity_field = snapshot.vorticity_field ? JSON.parse(snapshot.vorticity_field) : null;
    
    res.status(201).json({
      ...snapshot,
      influxdb_written: influxDBService.isConnected()
    });
  } catch (err) {
    logger.error('创建快照失败', { error: err.message, stack: err.stack });
    res.status(500).json({ error: '创建快照失败' });
  }
});

router.delete('/simulation/:simulationId', async (req, res) => {
  try {
    const { simulationId } = req.params;
    
    if (influxDBService.isConnected()) {
      await influxDBService.deleteSimulationData(simulationId);
    }
    
    const result = await runQuery('DELETE FROM snapshots WHERE simulation_id = ?', [simulationId]);
    await cacheService.clearPattern(`snapshots:${simulationId}:*`);
    
    res.json({ message: `删除 ${result.changes} 条快照`, deleted: result.changes });
  } catch (err) {
    logger.error('删除快照失败', { error: err.message });
    res.status(500).json({ error: '删除快照失败' });
  }
});

export default router;
