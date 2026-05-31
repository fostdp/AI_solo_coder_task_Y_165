import client from 'prom-client';
import { logger } from '../utils/logger.js';

class MetricsService {
  constructor() {
    this.register = new client.Registry();
    
    client.collectDefaultMetrics({
      register: this.register,
      prefix: 'heart_valve_'
    });

    this.httpRequestDuration = new client.Histogram({
      name: 'heart_valve_http_request_duration_seconds',
      help: 'Duration of HTTP requests in seconds',
      labelNames: ['method', 'route', 'status_code'],
      buckets: [0.1, 0.5, 1, 2, 5, 10]
    });

    this.httpRequestsTotal = new client.Counter({
      name: 'heart_valve_http_requests_total',
      help: 'Total number of HTTP requests',
      labelNames: ['method', 'route', 'status_code']
    });

    this.activeSimulations = new client.Gauge({
      name: 'heart_valve_active_simulations',
      help: 'Number of active simulations'
    });

    this.snapshotsStored = new client.Counter({
      name: 'heart_valve_snapshots_stored_total',
      help: 'Total number of snapshots stored'
    });

    this.influxdbWriteErrors = new client.Counter({
      name: 'heart_valve_influxdb_write_errors_total',
      help: 'Total number of InfluxDB write errors'
    });

    this.backupDuration = new client.Histogram({
      name: 'heart_valve_backup_duration_seconds',
      help: 'Duration of backup operations',
      buckets: [10, 30, 60, 120, 300]
    });

    this.register.registerMetric(this.httpRequestDuration);
    this.register.registerMetric(this.httpRequestsTotal);
    this.register.registerMetric(this.activeSimulations);
    this.register.registerMetric(this.snapshotsStored);
    this.register.registerMetric(this.influxdbWriteErrors);
    this.register.registerMetric(this.backupDuration);

    this.simulationCount = 0;
  }

  middleware() {
    return (req, res, next) => {
      const start = Date.now();
      
      res.on('finish', () => {
        const duration = (Date.now() - start) / 1000;
        const route = this.sanitizeRoute(req.originalUrl);
        
        this.httpRequestDuration
          .labels(req.method, route, res.statusCode)
          .observe(duration);
        
        this.httpRequestsTotal
          .labels(req.method, route, res.statusCode)
          .inc();
      });
      
      next();
    };
  }

  sanitizeRoute(url) {
    return url
      .replace(/\/\d+/g, '/:id')
      .split('?')[0];
  }

  incrementSimulation() {
    this.simulationCount++;
    this.activeSimulations.set(this.simulationCount);
  }

  decrementSimulation() {
    this.simulationCount = Math.max(0, this.simulationCount - 1);
    this.activeSimulations.set(this.simulationCount);
  }

  incrementSnapshots() {
    this.snapshotsStored.inc();
  }

  incrementInfluxDBError() {
    this.influxdbWriteErrors.inc();
  }

  observeBackupDuration(duration) {
    this.backupDuration.observe(duration);
  }

  async getMetrics() {
    return {
      contentType: this.register.contentType,
      metrics: await this.register.metrics()
    };
  }
}

export const metricsService = new MetricsService();
