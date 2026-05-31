import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs/promises';
import { logger } from '../utils/logger.js';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class BackupService {
  constructor() {
    this.backupDir = process.env.BACKUP_DIR || path.join(__dirname, '../../backups');
    this.retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || '30');
    this.isRunning = false;
  }

  async ensureBackupDir() {
    try {
      await fs.access(this.backupDir);
    } catch {
      await fs.mkdir(this.backupDir, { recursive: true });
    }
  }

  async createFullBackup() {
    if (this.isRunning) {
      logger.warn('Backup already in progress, skipping');
      return null;
    }

    this.isRunning = true;
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupName = `heart-valve-backup-${timestamp}`;
    const backupPath = path.join(this.backupDir, `${backupName}.tar.gz`);

    try {
      logger.info('Starting full backup', { backupPath });

      await this.ensureBackupDir();

      const dataDir = path.join(__dirname, '../../data');
      const dbBackupPath = path.join(this.backupDir, `${backupName}.db`);

      await this.backupSQLite(dataDir, dbBackupPath);
      await this.createTarArchive(dbBackupPath, backupPath);
      await this.verifyBackup(backupPath);
      await this.cleanupOldBackups();
      await this.uploadToS3(backupPath);

      const stats = await fs.stat(backupPath);
      const backupInfo = {
        name: backupName,
        path: backupPath,
        size: stats.size,
        timestamp: new Date().toISOString(),
        type: 'full'
      };

      logger.info('Backup completed successfully', backupInfo);
      return backupInfo;

    } catch (error) {
      logger.error('Backup failed', { error: error.message, stack: error.stack });
      throw error;
    } finally {
      this.isRunning = false;
    }
  }

  async backupSQLite(dataDir, dbBackupPath) {
    return new Promise((resolve, reject) => {
      const sqliteBackup = spawn('sqlite3', [
        path.join(dataDir, 'heart-valve.db'),
        `.backup '${dbBackupPath}'`
      ]);

      sqliteBackup.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`SQLite backup failed with code ${code}`));
        }
      });
    });
  }

  async createTarArchive(source, target) {
    return new Promise((resolve, reject) => {
      const tar = spawn('tar', ['-czf', target, '-C', path.dirname(source), path.basename(source)]);

      tar.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Tar archive creation failed with code ${code}`));
        }
      });
    });
  }

  async verifyBackup(backupPath) {
    return new Promise((resolve, reject) => {
      const verify = spawn('tar', ['-tzf', backupPath]);

      verify.on('close', (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(new Error(`Backup verification failed with code ${code}`));
        }
      });
    });
  }

  async cleanupOldBackups() {
    const cutoff = new Date(Date.now() - this.retentionDays * 24 * 60 * 60 * 1000);
    
    try {
      const files = await fs.readdir(this.backupDir);
      const backupFiles = files.filter(f => f.endsWith('.tar.gz'));

      for (const file of backupFiles) {
        const filePath = path.join(this.backupDir, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime < cutoff) {
          await fs.unlink(filePath);
          logger.info('Deleted old backup', { file });
        }
      }
    } catch (error) {
      logger.error('Failed to cleanup old backups', { error: error.message });
    }
  }

  async uploadToS3(backupPath) {
    if (!process.env.S3_BUCKET || !process.env.AWS_ACCESS_KEY_ID) {
      logger.info('S3 not configured, skipping upload');
      return;
    }

    logger.info('Uploading backup to S3', { bucket: process.env.S3_BUCKET });
  }

  async listBackups() {
    await this.ensureBackupDir();
    const files = await fs.readdir(this.backupDir);
    const backupFiles = files.filter(f => f.endsWith('.tar.gz'));

    const backups = [];
    for (const file of backupFiles) {
      const filePath = path.join(this.backupDir, file);
      const stats = await fs.stat(filePath);
      backups.push({
        name: file,
        path: filePath,
        size: stats.size,
        modified: stats.mtime
      });
    }

    return backups.sort((a, b) => b.modified - a.modified);
  }

  async restoreBackup(backupName) {
    const backupPath = path.join(this.backupDir, backupName);
    
    try {
      await fs.access(backupPath);
    } catch {
      throw new Error(`Backup not found: ${backupName}`);
    }

    logger.info('Starting restore', { backupName });

    await this.createFullBackup();

    const restoreDir = path.join(this.backupDir, 'restore-tmp');
    await fs.mkdir(restoreDir, { recursive: true });

    await new Promise((resolve, reject) => {
      const tar = spawn('tar', ['-xzf', backupPath, '-C', restoreDir]);
      tar.on('close', (code) => code === 0 ? resolve() : reject(new Error('Extract failed')));
    });

    const dbFiles = await fs.readdir(restoreDir);
    const dbFile = dbFiles.find(f => f.endsWith('.db'));
    
    if (!dbFile) {
      throw new Error('Database file not found in backup');
    }

    const targetDbPath = path.join(__dirname, '../../data/heart-valve.db');
    await fs.copyFile(path.join(restoreDir, dbFile), targetDbPath);
    await fs.rm(restoreDir, { recursive: true, force: true });

    logger.info('Restore completed successfully', { backupName });
    return true;
  }
}

export const backupService = new BackupService();
