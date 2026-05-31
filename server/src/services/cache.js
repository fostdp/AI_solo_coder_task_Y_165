import Redis from 'ioredis';
import { logger } from '../utils/logger.js';

class CacheService {
  constructor() {
    this.redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
    this.client = null;
    this.connected = false;
    this.defaultTTL = parseInt(process.env.CACHE_TTL || '3600');
    
    this.connect();
  }

  connect() {
    try {
      this.client = new Redis(this.redisUrl, {
        maxRetriesPerRequest: 3,
        enableReadyCheck: true,
        reconnectOnError: (err) => {
          logger.warn('Redis reconnecting', { error: err.message });
          return true;
        }
      });

      this.client.on('connect', () => {
        this.connected = true;
        logger.info('Redis connected successfully');
      });

      this.client.on('error', (error) => {
        this.connected = false;
        logger.error('Redis connection error', { error: error.message });
      });

      this.client.on('close', () => {
        this.connected = false;
        logger.warn('Redis connection closed');
      });

    } catch (error) {
      logger.error('Failed to initialize Redis', { error: error.message });
    }
  }

  async get(key) {
    if (!this.connected || !this.client) {
      return null;
    }

    try {
      const value = await this.client.get(key);
      if (value) {
        return JSON.parse(value);
      }
      return null;
    } catch (error) {
      logger.error('Redis get error', { key, error: error.message });
      return null;
    }
  }

  async set(key, value, ttl = this.defaultTTL) {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      await this.client.setex(key, ttl, JSON.stringify(value));
      return true;
    } catch (error) {
      logger.error('Redis set error', { key, error: error.message });
      return false;
    }
  }

  async del(key) {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      logger.error('Redis delete error', { key, error: error.message });
      return false;
    }
  }

  async exists(key) {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch (error) {
      logger.error('Redis exists error', { key, error: error.message });
      return false;
    }
  }

  async clearPattern(pattern) {
    if (!this.connected || !this.client) {
      return false;
    }

    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
      return true;
    } catch (error) {
      logger.error('Redis clear pattern error', { pattern, error: error.message });
      return false;
    }
  }

  async getOrSet(key, fn, ttl = this.defaultTTL) {
    const cached = await this.get(key);
    if (cached !== null) {
      return cached;
    }

    const value = await fn();
    await this.set(key, value, ttl);
    return value;
  }

  isConnected() {
    return this.connected;
  }

  close() {
    if (this.client) {
      this.client.quit();
      this.connected = false;
    }
  }
}

export const cacheService = new CacheService();
