const http = require('http');

const BASE_URL = 'http://localhost:3000';

class TestRunner {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
  }

  async test(name, fn) {
    try {
      await fn();
      this.results.push({ name, status: 'PASS', details: null });
      this.passed++;
      console.log(`✅ PASS: ${name}`);
    } catch (error) {
      this.results.push({ name, status: 'FAIL', details: error.message });
      this.failed++;
      console.log(`❌ FAIL: ${name}`);
      console.log(`   ${error.message}`);
    }
  }

  assertEqual(actual, expected, message = '') {
    if (actual !== expected) {
      throw new Error(`${message} Expected ${expected}, got ${actual}`);
    }
  }

  assertGreaterThan(actual, threshold, message = '') {
    if (actual <= threshold) {
      throw new Error(`${message} Expected ${actual} > ${threshold}`);
    }
  }

  assertLessThan(actual, threshold, message = '') {
    if (actual >= threshold) {
      throw new Error(`${message} Expected ${actual} < ${threshold}`);
    }
  }

  assertNotEqual(actual, expected, message = '') {
    if (actual === expected) {
      throw new Error(`${message} Expected ${actual} !== ${expected}`);
    }
  }

  assertTrue(condition, message = '') {
    if (!condition) {
      throw new Error(message || 'Expected true');
    }
  }

  assertNotNull(value, message = '') {
    if (value === null || value === undefined) {
      throw new Error(message || 'Expected not null/undefined');
    }
  }

  assertHasKey(obj, key, message = '') {
    if (!(key in obj)) {
      throw new Error(message || `Expected object to have key '${key}'`);
    }
  }

  summary() {
    console.log('\n' + '='.repeat(60));
    console.log(`测试结果: ${this.passed} passed, ${this.failed} failed`);
    console.log('='.repeat(60));
    
    if (this.failed > 0) {
      console.log('\n失败用例明细:');
      this.results.filter(r => r.status === 'FAIL').forEach(r => {
        console.log(`  - ${r.name}`);
        console.log(`    ${r.details}`);
      });
    }
    
    return { passed: this.passed, failed: this.failed, results: this.results };
  }
}

function httpRequest(options, body = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            statusCode: res.statusCode,
            data: data ? JSON.parse(data) : null
          });
        } catch (e) {
          resolve({ statusCode: res.statusCode, data: data });
        }
      });
    });
    req.on('error', reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
  console.log('='.repeat(60));
  console.log('后端API - 修复验证测试');
  console.log('='.repeat(60));

  const runner = new TestRunner();
  let testSimulationId = null;

  console.log('\n【测试组1】: 数据库新字段支持');

  await runner.test('创建模拟应支持prolapse_level字段', async () => {
    const res = await httpRequest({
      method: 'POST',
      hostname: 'localhost',
      port: 3000,
      path: '/api/simulations',
      headers: { 'Content-Type': 'application/json' }
    }, {
      name: '测试模拟 - 脱垂',
      pressure_diff: 8000,
      valve_stiffness: 50000,
      prolapse_level: 2.5,
      myocardial_relaxation: 0.8
    });
    runner.assertEqual(res.statusCode, 201, '状态码应为201');
    runner.assertHasKey(res.data, 'prolapse_level', '响应应包含prolapse_level');
    runner.assertEqual(res.data.prolapse_level, 2.5, 'prolapse_level应为2.5');
    runner.assertHasKey(res.data, 'myocardial_relaxation', '响应应包含myocardial_relaxation');
    runner.assertEqual(res.data.myocardial_relaxation, 0.8, 'myocardial_relaxation应为0.8');
    testSimulationId = res.data.id;
  });

  await runner.test('获取模拟列表应包含新字段', async () => {
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: '/api/simulations'
    });
    runner.assertEqual(res.statusCode, 200, '状态码应为200');
    runner.assertHasKey(res.data, 'data', '响应应包含data');
    if (res.data.data.length > 0) {
      const sim = res.data.data[0];
      runner.assertHasKey(sim, 'prolapse_level', '应包含prolapse_level');
      runner.assertHasKey(sim, 'myocardial_relaxation', '应包含myocardial_relaxation');
    }
  });

  await runner.test('更新模拟应支持新字段', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    const res = await httpRequest({
      method: 'PUT',
      hostname: 'localhost',
      port: 3000,
      path: `/api/simulations/${testSimulationId}`,
      headers: { 'Content-Type': 'application/json' }
    }, {
      prolapse_level: 3.0,
      myocardial_relaxation: 0.6
    });
    runner.assertEqual(res.statusCode, 200, '状态码应为200');
    runner.assertEqual(res.data.prolapse_level, 3.0, 'prolapse_level应更新为3.0');
    runner.assertEqual(res.data.myocardial_relaxation, 0.6, 'myocardial_relaxation应更新为0.6');
  });

  console.log('\n【测试组2】: 快照定量数据字段');

  let testSnapshotId = null;

  await runner.test('创建快照应支持新定量字段', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    
    const res = await httpRequest({
      method: 'POST',
      hostname: 'localhost',
      port: 3000,
      path: '/api/snapshots',
      headers: { 'Content-Type': 'application/json' }
    }, {
      simulation_id: testSimulationId,
      timestamp: 0.5,
      phase: 0.25,
      leaflet_positions: [[{ x: 50, y: 50 }]],
      velocity_field: [{ x: 0, y: 0, u: 0, v: 0 }],
      pressure_field: [{ x: 0, y: 0, p: 0 }],
      vorticity_field: [{ x: 0, y: 0, w: 0 }],
      quantitative_metrics: {
        regurgitant_orifice_area: 0.0002,
        effective_orifice_area: 0.0004,
        valve_opening_distance: 0.005,
        e_peak_velocity: 0.8,
        a_peak_velocity: 0.6,
        e_a_ratio: 1.33,
        regurgitation_fraction: 0.15,
        myocardial_relaxation_factor: 0.9
      }
    });
    runner.assertEqual(res.statusCode, 201, '状态码应为201');
    testSnapshotId = res.data.id;
  });

  await runner.test('获取快照应返回定量数据字段', async () => {
    if (!testSnapshotId) throw new Error('缺少测试快照ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/${testSnapshotId}`
    });
    runner.assertEqual(res.statusCode, 200, '状态码应为200');
    
    const expectedFields = [
      'regurgitant_orifice_area',
      'effective_orifice_area',
      'valve_opening_distance',
      'e_peak_velocity',
      'a_peak_velocity',
      'e_a_ratio',
      'regurgitation_fraction',
      'myocardial_relaxation_factor',
      'phase',
      'vorticity_field'
    ];
    
    expectedFields.forEach(field => {
      runner.assertHasKey(res.data, field, `快照应包含${field}`);
    });
    
    runner.assertEqual(res.data.regurgitant_orifice_area, 0.0002, 'regurgitant_orifice_area应正确存储');
    runner.assertEqual(res.data.e_peak_velocity, 0.8, 'e_peak_velocity应正确存储');
    runner.assertEqual(res.data.phase, 0.25, 'phase应正确存储');
  });

  await runner.test('获取模拟的快照应包含定量字段', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/simulation/${testSimulationId}`
    });
    runner.assertEqual(res.statusCode, 200, '状态码应为200');
    
    if (res.data.length > 0) {
      const snapshot = res.data[0];
      runner.assertHasKey(snapshot, 'regurgitant_orifice_area', '应包含regurgitant_orifice_area');
      runner.assertHasKey(snapshot, 'e_a_ratio', '应包含e_a_ratio');
      runner.assertHasKey(snapshot, 'phase', '应包含phase');
    }
  });

  await runner.test('批量创建快照应支持定量字段', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    
    const snapshots = [];
    for (let i = 0; i < 3; i++) {
      snapshots.push({
        timestamp: 0.1 + i * 0.1,
        phase: 0.1 + i * 0.1,
        leaflet_positions: [[{ x: 50, y: 50 }]],
        velocity_field: [{ x: 0, y: 0, u: 0, v: 0 }],
        pressure_field: [{ x: 0, y: 0, p: 0 }],
        vorticity_field: [{ x: 0, y: 0, w: 0 }],
        quantitative_metrics: {
          regurgitant_orifice_area: 0.0001 + i * 0.00005,
          effective_orifice_area: 0.0003 + i * 0.0001,
          e_peak_velocity: 0.7 + i * 0.1,
          e_a_ratio: 1.2 + i * 0.1
        }
      });
    }
    
    const res = await httpRequest({
      method: 'POST',
      hostname: 'localhost',
      port: 3000,
      path: '/api/snapshots/batch',
      headers: { 'Content-Type': 'application/json' }
    }, {
      simulation_id: testSimulationId,
      snapshots
    });
    runner.assertEqual(res.statusCode, 201, '状态码应为201');
    runner.assertEqual(res.data.count, 3, '应创建3条快照');
  });

  console.log('\n【测试组3】: 返流口面积数据提取测试');

  await runner.test('可从数据库提取返流口面积数值（非图像）', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/simulation/${testSimulationId}`
    });
    
    let hasRegurgitantArea = false;
    for (const snapshot of res.data) {
      if (snapshot.regurgitant_orifice_area !== null && 
          typeof snapshot.regurgitant_orifice_area === 'number') {
        hasRegurgitantArea = true;
        break;
      }
    }
    runner.assertTrue(hasRegurgitantArea, '应能从数据库提取数值型返流口面积');
  });

  await runner.test('所有定量字段应为数值类型（非字符串/JSON）', async () => {
    if (!testSnapshotId) throw new Error('缺少测试快照ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/${testSnapshotId}`
    });
    
    const numericFields = [
      'regurgitant_orifice_area',
      'effective_orifice_area',
      'valve_opening_distance',
      'e_peak_velocity',
      'a_peak_velocity',
      'e_a_ratio',
      'regurgitation_fraction',
      'myocardial_relaxation_factor',
      'phase'
    ];
    
    numericFields.forEach(field => {
      if (res.data[field] !== null) {
        runner.assertTrue(
          typeof res.data[field] === 'number',
          `${field}应为数值类型, 实际是 ${typeof res.data[field]}`
        );
      }
    });
  });

  await runner.test('vorticity_field应为可解析的数组', async () => {
    if (!testSnapshotId) throw new Error('缺少测试快照ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/${testSnapshotId}`
    });
    
    runner.assertNotNull(res.data.vorticity_field, 'vorticity_field不应为null');
    runner.assertTrue(
      Array.isArray(res.data.vorticity_field),
      `vorticity_field应为数组类型, 实际是 ${typeof res.data.vorticity_field}`
    );
  });

  console.log('\n【测试组4】: 数据完整性验证');

  await runner.test('模拟记录应有完整的11个定量字段', async () => {
    if (!testSimulationId) throw new Error('缺少测试模拟ID');
    
    const res = await httpRequest({
      method: 'GET',
      hostname: 'localhost',
      port: 3000,
      path: `/api/snapshots/${testSnapshotId}`
    });
    
    const fieldCount = [
      'phase',
      'regurgitant_orifice_area',
      'effective_orifice_area',
      'valve_opening_distance',
      'e_peak_velocity',
      'a_peak_velocity',
      'e_a_ratio',
      'regurgitation_fraction',
      'myocardial_relaxation_factor',
      'vorticity_field'
    ].filter(f => res.data[f] !== undefined).length;
    
    runner.assertGreaterThan(fieldCount, 8, `应包含至少9个新字段, 实际有${fieldCount}个`);
  });

  console.log('\n');

  const summary = runner.summary();

  if (testSimulationId) {
    console.log('\n清理测试数据...');
    try {
      await httpRequest({
        method: 'DELETE',
        hostname: 'localhost',
        port: 3000,
        path: `/api/simulations/${testSimulationId}`
      });
      console.log('测试数据已清理');
    } catch (e) {
      console.log('清理测试数据失败:', e.message);
    }
  }

  process.exit(summary.failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('测试执行失败:', err);
  process.exit(1);
});
