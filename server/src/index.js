import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'url';
import path from 'path';

import { logger } from './utils/logger.js';
import { influxDBService } from './services/influxdb.js';
import { cacheService } from './services/cache.js';
import { metricsService } from './services/metrics.js';
import { backupService } from './services/backup.js';

import simulationRoutes from './routes/simulations.js';
import snapshotRoutes from './routes/snapshots.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = process.env.NODE_ENV || 'development';

app.use(helmet({
  contentSecurityPolicy: NODE_ENV === 'production',
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

app.use(morgan('combined', {
  stream: {
    write: (message) => logger.info(message.trim())
  }
}));

app.use(metricsService.middleware());

const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '1000'),
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn('Rate limit exceeded', { ip: req.ip, path: req.path });
    res.status(429).json({
      error: 'Too many requests',
      message: 'Please try again later'
    });
  }
});
app.use('/api/', apiLimiter);

app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'heart-valve-simulation-backend',
    version: process.env.npm_package_version || '1.0.0',
    uptime: process.uptime(),
    services: {
      influxdb: influxDBService.isConnected(),
      redis: cacheService.isConnected()
    }
  });
});

app.get('/ready', (req, res) => {
  const ready = influxDBService.isConnected() || NODE_ENV !== 'production';
  
  if (ready) {
    res.json({ status: 'ready' });
  } else {
    res.status(503).json({ status: 'not ready' });
  }
});

app.get('/metrics', async (req, res) => {
  try {
    const { contentType, metrics } = await metricsService.getMetrics();
    res.set('Content-Type', contentType);
    res.send(metrics);
  } catch (error) {
    logger.error('Failed to get metrics', { error: error.message });
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

app.post('/api/backup', async (req, res) => {
  try {
    const start = Date.now();
    const backup = await backupService.createFullBackup();
    const duration = (Date.now() - start) / 1000;
    metricsService.observeBackupDuration(duration);
    res.json({ success: true, backup, duration });
  } catch (error) {
    logger.error('Backup failed', { error: error.message });
    res.status(500).json({ error: 'Backup failed', details: error.message });
  }
});

app.get('/api/backups', async (req, res) => {
  try {
    const backups = await backupService.listBackups();
    res.json({ success: true, data: backups });
  } catch (error) {
    logger.error('Failed to list backups', { error: error.message });
    res.status(500).json({ error: 'Failed to list backups' });
  }
});

app.post('/api/backups/:name/restore', async (req, res) => {
  try {
    const result = await backupService.restoreBackup(req.params.name);
    res.json({ success: true, restored: result });
  } catch (error) {
    logger.error('Restore failed', { error: error.message });
    res.status(500).json({ error: 'Restore failed', details: error.message });
  }
});

app.use('/api/simulations', simulationRoutes);
app.use('/api/snapshots', snapshotRoutes);

app.use((err, req, res, next) => {
  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method
  });
  
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    ...(NODE_ENV === 'development' && { stack: err.stack })
  });
});

app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Not Found',
    path: req.originalUrl,
    method: req.method
  });
});

const server = app.listen(PORT, () => {
  logger.info(`Server started`, {
    port: PORT,
    environment: NODE_ENV,
    pid: process.pid
  });
  console.log(`🚀 心脏瓣膜模拟后端服务已启动: http://localhost:${PORT}`);
  console.log(`📊 健康检查: http://localhost:${PORT}/health`);
  console.log(`📈 指标端点: http://localhost:${PORT}/metrics`);
});

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  
  try {
    await influxDBService.flush();
    await influxDBService.close();
    cacheService.close();
    server.close(() => {
      logger.info('Server closed successfully');
      process.exit(0);
    });
  } catch (error) {
    logger.error('Shutdown error', { error: error.message });
    process.exit(1);
  }
});

process.on('SIGINT', () => {
  logger.info('SIGINT received');
  process.emit('SIGTERM');
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection', {
    reason: reason?.message || reason,
    stack: reason?.stack
  });
});

process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception', {
    error: error.message,
    stack: error.stack
  });
  process.exit(1);
});

export default app;
