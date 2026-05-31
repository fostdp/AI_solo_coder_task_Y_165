import { InfluxDB, Point } from '@influxdata/influxdb-client';
import { logger } from '../utils/logger.js';

class InfluxDBService {
  constructor() {
    this.url = process.env.INFLUXDB_URL || 'http://localhost:8086';
    this.token = process.env.INFLUXDB_TOKEN || 'my-token';
    this.org = process.env.INFLUXDB_ORG || 'heart-valve';
    this.bucket = process.env.INFLUXDB_BUCKET || 'flow-field-data';
    
    this.client = null;
    this.writeApi = null;
    this.queryApi = null;
    this.connected = false;
    
    this.connect();
  }

  connect() {
    try {
      this.client = new InfluxDB({
        url: this.url,
        token: this.token
      });
      
      this.writeApi = this.client.getWriteApi(this.org, this.bucket);
      this.queryApi = this.client.getQueryApi(this.org);
      
      this.connected = true;
      logger.info(`InfluxDB connected successfully', { url: this.url, org: this.org, bucket: this.bucket);
    } catch (error) {
      logger.error('InfluxDB connection failed', { error: error.message);
      this.connected = false;
    }
  }

  async writeFlowFieldData(simulationId, data) {
    if (!this.connected || !this.writeApi) {
      logger.warn('InfluxDB not connected, skipping write');
      return false;
    }

    try {
      const point = new Point('flow_field')
        .tag('simulationId', String(simulationId))
        .tag('phase', String(data.phase || 'unknown)
        .floatField('regurgitant_orifice_area', data.regurgitant_orifice_area || 0)
        .floatField('effective_orifice_area', data.effective_orifice_area || 0)
        .floatField('e_peak_velocity', data.e_peak_velocity || 0)
        .floatField('a_peak_velocity', data.a_peak_velocity || 0)
        .floatField('e_a_ratio', data.e_a_ratio || 0)
        .floatField('regurgitation_volume', data.regurgitation_volume || 0)
        .floatField('regurgitation_fraction', data.regurgitation_fraction || 0)
        .floatField('myocardial_relaxation_factor', data.myocardial_relaxation_factor || 0)
        .floatField('heart_rate', data.heart_rate || 0)
        .floatField('prolapse_level', data.prolapse_level || 0)
        .floatField('max_velocity', data.max_velocity || 0);
      
      this.writeApi.writePoint(point);
      
      if (data.velocity_field && Array.isArray(data.velocity_field)) {
        const velocityPoints = data.velocity_field.slice(0, 100).map(v => 
          new Point('velocity_vector')
            .tag('simulationId', String(simulationId))
            .intField('x', v.x)
            .intField('y', v.y)
            .floatField('u', v.u || 0)
            .floatField('v', v.v || 0)
        );
        this.writeApi.writePoints(velocityPoints);
      }
      
      return true;
    } catch (error) {
      logger.error('Failed to write flow field data', { error: error.message });
      return false;
    }
  }

  async queryFlowFieldData(simulationId, startTime, endTime) {
    if (!this.connected || !this.queryApi) {
      throw new Error('InfluxDB not connected');
    }

    const fluxQuery = `
      from(bucket: "${this.bucket}")
        |> range(start: ${startTime}, stop: ${endTime})
        |> filter(fn: (r) => r._measurement == "flow_field" and r.simulationId == "${simulationId}")
        |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
        |> sort(columns: ["_time"], desc: false)
    `;

    try {
      const result = await this.queryApi.collectRows(fluxQuery);
      return result;
    } catch (error) {
      logger.error('Failed to query flow field data', { error: error.message });
      throw error;
    }
  }

  async queryLatestMetrics(simulationId, limit = 100) {
    if (!this.connected || !this.queryApi) {
      throw new Error('InfluxDB not connected');
    }

    const fluxQuery = `
      from(bucket: "${this.bucket}")
        |> range(start: -1h)
        |> filter(fn: (r) => r._measurement == "flow_field" and r.simulationId == "${simulationId}")
        |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
        |> sort(columns: ["_time"], desc: true)
        |> limit(n: ${limit})
    `;

    try {
      const result = await this.queryApi.collectRows(fluxQuery);
      return result;
    } catch (error) {
      logger.error('Failed to query latest metrics', { error: error.message });
      throw error;
    }
  }

  async queryAggregatedMetrics(simulationId, aggregationWindow = '1m') {
    if (!this.connected || !this.queryApi) {
      throw new Error('InfluxDB not connected');
    }

    const fluxQuery = `
      from(bucket: "${this.bucket}")
        |> range(start: -24h)
        |> filter(fn: (r) => r._measurement == "flow_field" and r.simulationId == "${simulationId}")
        |> aggregateWindow(every: ${aggregationWindow}, fn: mean)
        |> pivot(rowKey:["_time"], columnKey: ["_field"], valueColumn: "_value")
        |> sort(columns: ["_time"], desc: false)
    `;

    try {
      const result = await this.queryApi.collectRows(fluxQuery);
      return result;
    } catch (error) {
      logger.error('Failed to query aggregated metrics', { error: error.message });
      throw error;
    }
  }

  async deleteSimulationData(simulationId) {
    if (!this.connected || !this.client) {
      throw new Error('InfluxDB not connected');
    }

    try {
      const deleteApi = this.client.getDeleteApi(this.org);
      await deleteApi.postDelete({
        org: this.org,
        bucket: this.bucket,
        predicate: `simulationId="${simulationId}"`,
        start: '1970-01-01T00:00:00Z',
        stop: new Date().toISOString()
      });
      logger.info(`Deleted InfluxDB data for simulation ${simulationId}`);
      return true;
    } catch (error) {
      logger.error('Failed to delete simulation data', { error: error.message });
      return false;
    }
  }

  async flush() {
    if (this.writeApi) {
      await this.writeApi.flush();
    }
  }

  async close() {
    if (this.writeApi) {
      await this.writeApi.close();
    }
    this.connected = false;
    logger.info('InfluxDB connection closed');
  }

  isConnected() {
    return this.connected;
  }
}

export const influxDBService = new InfluxDBService();
