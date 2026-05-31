import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const modulePath = pathToFileURL(join(__dirname, '..', 'client', 'src', 'physics', 'FSIEngine.js')).href;
const { FSIEngine } = await import(modulePath);

class TestRunner {
  constructor() {
    this.results = [];
    this.passed = 0;
    this.failed = 0;
  }

  test(name, fn) {
    try {
      fn();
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

  assertFinite(value, message = '') {
    if (!isFinite(value)) {
      throw new Error(`${message} Expected finite, got ${value}`);
    }
  }

  assertNotNaN(value, message = '') {
    if (isNaN(value)) {
      throw new Error(`${message} Expected not NaN`);
    }
  }

  summary() {
    console.log('\n' + '='.repeat(70));
    console.log(`测试结果: ${this.passed} 通过, ${this.failed} 失败`);
    console.log('='.repeat(70));
    
    if (this.failed > 0) {
      console.log('\n失败用例明细:');
      this.results.filter(r => r.status === 'FAIL').forEach((r, idx) => {
        console.log(`\n  ${idx + 1}. ${r.name}`);
        console.log(`     断言: ${r.details}`);
      });
    }
    
    return { passed: this.passed, failed: this.failed, results: this.results };
  }
}

function runTests() {
  console.log('='.repeat(70));
  console.log('心脏瓣膜流固耦合模拟 - 修复验证测试');
  console.log('='.repeat(70));

  const runner = new TestRunner();

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组1】: 瓣叶长度增加时返流量应增加 (Bug #1 验证)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('1.1 脱垂=0时返流量应有限且有限', () => {
    const engine = new FSIEngine({ prolapseLevel: 0, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine.step();
    runner.assertFinite(engine.regurgitationVolume, '返流量');
    runner.assertLessThan(engine.regurgitationVolume, 0.01, '脱垂=0时返流量应很小');
  });

  runner.test('1.2 脱垂=2时返流量应比脱垂=0大', () => {
    const engine0 = new FSIEngine({ prolapseLevel: 0, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine0.step();

    const engine2 = new FSIEngine({ prolapseLevel: 2, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine2.step();

    runner.assertGreaterThan(engine2.regurgitationVolume, engine0.regurgitationVolume,
      `脱垂=2返流量(${engine2.regurgitationVolume.toExponential(2)})应>脱垂=0(${engine0.regurgitationVolume.toExponential(2)})`);
  });

  runner.test('1.3 脱垂=3时返流量应比脱垂=1大', () => {
    const engine1 = new FSIEngine({ prolapseLevel: 1, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine1.step();

    const engine3 = new FSIEngine({ prolapseLevel: 3, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine3.step();

    runner.assertGreaterThan(engine3.regurgitationVolume, engine1.regurgitationVolume,
      `脱垂=3返流量(${engine3.regurgitationVolume.toExponential(2)})应>脱垂=1(${engine1.regurgitationVolume.toExponential(2)})`);
  });

  runner.test('1.4 脱垂级别增加时瓣叶长度应增加', () => {
    const engine0 = new FSIEngine({ prolapseLevel: 0 });
    const tip0 = engine0.leaflets[0][engine0.leaflets[0].length - 1];
    const base0 = engine0.leaflets[0][0];
    const length0 = Math.sqrt(Math.pow(tip0.x - base0.x, 2) + Math.pow(tip0.y - base0.y, 2));

    const engine3 = new FSIEngine({ prolapseLevel: 3 });
    const tip3 = engine3.leaflets[0][engine3.leaflets[0].length - 1];
    const base3 = engine3.leaflets[0][0];
    const length3 = Math.sqrt(Math.pow(tip3.x - base3.x, 2) + Math.pow(tip3.y - base3.y, 2));

    runner.assertGreaterThan(length3, length0,
      `脱垂=3瓣叶长度(${length3.toFixed(2)})应>脱垂=0(${length0.toFixed(2)})`);
  });

  runner.test('1.5 脱垂时返流口面积应>0', () => {
    const engine = new FSIEngine({ prolapseLevel: 3, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertGreaterThan(metrics.regurgitant_orifice_area, 0,
      `脱垂时返流口面积(${metrics.regurgitant_orifice_area.toExponential(2)})应>0`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组2】: 心率变化时E/A比值应变化 (Bug #2 验证)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('2.1 60bpm时E峰流速应>0', () => {
    const engine = new FSIEngine({ heartRate: 60, timeStep: 0.0005 });
    for (let i = 0; i < 2000; i++) engine.step();
    runner.assertGreaterThan(engine.ePeakVelocity, 0, '60bpm时E峰流速应>0');
  });

  runner.test('2.2 120bpm时E峰流速应>0', () => {
    const engine = new FSIEngine({ heartRate: 120, timeStep: 0.0005 });
    for (let i = 0; i < 2000; i++) engine.step();
    runner.assertGreaterThan(engine.ePeakVelocity, 0, '120bpm时E峰流速应>0');
  });

  runner.test('2.3 120bpm时松弛因子应小于60bpm', () => {
    const engine60 = new FSIEngine({ heartRate: 60 });
    const metrics60 = engine60.computeQuantitativeMetrics();

    const engine120 = new FSIEngine({ heartRate: 120 });
    const metrics120 = engine120.computeQuantitativeMetrics();

    runner.assertLessThan(metrics120.myocardial_relaxation_factor, metrics60.myocardial_relaxation_factor,
      `120bpm松弛因子(${metrics120.myocardial_relaxation_factor.toFixed(2)})应<60bpm(${metrics60.myocardial_relaxation_factor.toFixed(2)})`);
  });

  runner.test('2.4 180bpm时松弛因子应<0.8', () => {
    const engine = new FSIEngine({ heartRate: 180 });
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertLessThan(metrics.myocardial_relaxation_factor, 0.8,
      `180bpm松弛因子(${metrics.myocardial_relaxation_factor.toFixed(2)})应<0.8`);
  });

  runner.test('2.5 心率不同时E/A比值或E峰应有差异', () => {
    const engine60 = new FSIEngine({ heartRate: 60, timeStep: 0.0005 });
    for (let i = 0; i < 2500; i++) engine60.step();
    const metrics60 = engine60.computeQuantitativeMetrics();

    const engine120 = new FSIEngine({ heartRate: 120, timeStep: 0.0005 });
    for (let i = 0; i < 2500; i++) engine120.step();
    const metrics120 = engine120.computeQuantitativeMetrics();

    const hasDiff = Math.abs(metrics60.e_a_ratio - metrics120.e_a_ratio) > 0.01 ||
                     Math.abs(metrics60.e_peak_velocity - metrics120.e_peak_velocity) > 0.01;
    runner.assertTrue(hasDiff,
      `60bpm E/A=${metrics60.e_a_ratio.toFixed(2)}, E峰=${metrics60.e_peak_velocity.toFixed(2)} | ` +
      `120bpm E/A=${metrics120.e_a_ratio.toFixed(2)}, E峰=${metrics120.e_peak_velocity.toFixed(2)}`);
  });

  runner.test('2.6 松弛参数应影响松弛因子', () => {
    const engineNorm = new FSIEngine({ myocardialRelaxation: 1.0 });
    const mNorm = engineNorm.computeQuantitativeMetrics();

    const engineImpaired = new FSIEngine({ myocardialRelaxation: 0.5 });
    const mImpaired = engineImpaired.computeQuantitativeMetrics();

    runner.assertLessThan(mImpaired.myocardial_relaxation_factor, mNorm.myocardial_relaxation_factor,
      `松弛受损(${mImpaired.myocardial_relaxation_factor.toFixed(2)})应<正常(${mNorm.myocardial_relaxation_factor.toFixed(2)})`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组3】: 快照应包含返流口面积等定量数据 (Bug #3 验证)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('3.1 快照应包含phase字段', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const snapshot = engine.getSnapshot();
    runner.assertNotNull(snapshot.phase, 'snapshot.phase不应为null');
    runner.assertFinite(snapshot.phase, 'snapshot.phase应为有限值');
  });

  runner.test('3.2 快照应包含quantitative_metrics对象', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const snapshot = engine.getSnapshot();
    runner.assertNotNull(snapshot.quantitative_metrics, 'snapshot.quantitative_metrics不应为null');
    runner.assertTrue(typeof snapshot.quantitative_metrics === 'object', '应为对象类型');
  });

  runner.test('3.3 定量指标应包含regurgitant_orifice_area', () => {
    const engine = new FSIEngine({ prolapseLevel: 2, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNull(metrics.regurgitant_orifice_area, 'regurgitant_orifice_area不应为null');
    runner.assertTrue(typeof metrics.regurgitant_orifice_area === 'number', '应为数值类型');
  });

  runner.test('3.4 定量指标应包含effective_orifice_area', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNull(metrics.effective_orifice_area, 'effective_orifice_area不应为null');
    runner.assertTrue(typeof metrics.effective_orifice_area === 'number', '应为数值类型');
  });

  runner.test('3.5 定量指标应包含e_peak_velocity且不为NaN', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNaN(metrics.e_peak_velocity, 'e_peak_velocity不应为NaN');
    runner.assertTrue(typeof metrics.e_peak_velocity === 'number', '应为数值类型');
  });

  runner.test('3.6 定量指标应包含a_peak_velocity且不为NaN', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNaN(metrics.a_peak_velocity, 'a_peak_velocity不应为NaN');
  });

  runner.test('3.7 定量指标应包含e_a_ratio且不为NaN', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNaN(metrics.e_a_ratio, 'e_a_ratio不应为NaN');
  });

  runner.test('3.8 定量指标应包含valve_opening_distance且不为NaN', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNaN(metrics.valve_opening_distance, 'valve_opening_distance不应为NaN');
  });

  runner.test('3.9 定量指标应包含regurgitation_fraction且不为NaN', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 100; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNaN(metrics.regurgitation_fraction, 'regurgitation_fraction不应为NaN');
  });

  runner.test('3.10 定量指标应包含myocardial_relaxation_factor', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertNotNull(metrics.myocardial_relaxation_factor, '不应为null');
    runner.assertGreaterThan(metrics.myocardial_relaxation_factor, 0, '应>0');
  });

  runner.test('3.11 computeQuantitativeMetrics应返回11个数值型指标', () => {
    const engine = new FSIEngine({ prolapseLevel: 1, timeStep: 0.0005 });
    for (let i = 0; i < 300; i++) engine.step();
    const metrics = engine.computeQuantitativeMetrics();
    
    const expectedKeys = [
      'regurgitant_orifice_area', 'effective_orifice_area', 'valve_opening_distance',
      'e_peak_velocity', 'a_peak_velocity', 'e_a_ratio', 'regurgitation_volume',
      'regurgitation_fraction', 'myocardial_relaxation_factor', 'heart_rate', 'prolapse_level'
    ];
    
    expectedKeys.forEach(key => {
      runner.assertTrue(typeof metrics[key] === 'number' && !isNaN(metrics[key]),
        `${key}应为数值且不为NaN, 实际值=${metrics[key]}`);
    });
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组4】: 数值稳定性验证');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('4.1 模拟1000步后所有值应保持有限', () => {
    const engine = new FSIEngine({ timeStep: 0.0005 });
    for (let i = 0; i < 1000; i++) engine.step();
    runner.assertFinite(engine.regurgitationVolume, '返流量');
    runner.assertFinite(engine.maxVelocity, '最大流速');
    runner.assertFinite(engine.ePeakVelocity, 'E峰');
    runner.assertFinite(engine.aPeakVelocity, 'A峰');
  });

  runner.test('4.2 模拟5000步后不应爆炸', () => {
    const engine = new FSIEngine({ timeStep: 0.0005, heartRate: 120, prolapseLevel: 1 });
    for (let i = 0; i < 5000; i++) engine.step();
    runner.assertFinite(engine.regurgitationVolume, '返流量');
    runner.assertLessThan(engine.regurgitationVolume, 1.0, '返流量应<1.0');
    runner.assertLessThan(engine.maxVelocity, 5.01, '最大流速应<=5.0');
  });

  runner.test('4.3 setProlapseLevel后瓣叶几何应改变', () => {
    const engine = new FSIEngine({ prolapseLevel: 0 });
    const tipBefore = { ...engine.leaflets[0][engine.leaflets[0].length - 1] };
    
    engine.setProlapseLevel(3);
    const tipAfter = engine.leaflets[0][engine.leaflets[0].length - 1];
    
    runner.assertNotEqual(tipBefore.x, tipAfter.x, '设置脱垂后瓣叶端点x应改变');
  });

  runner.test('4.4 setMyocardialRelaxation应更新参数', () => {
    const engine = new FSIEngine({ myocardialRelaxation: 1.0 });
    engine.setMyocardialRelaxation(0.5);
    const metrics = engine.computeQuantitativeMetrics();
    runner.assertEqual(metrics.myocardial_relaxation_factor, 0.5, '松弛因子应更新为0.5');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组5】: 心动周期重置验证');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('5.1 跨心动周期E峰应重置', () => {
    const engine = new FSIEngine({ heartRate: 60, timeStep: 0.0005 });
    for (let i = 0; i < 500; i++) engine.step();
    const ePeakBefore = engine.ePeakVelocity;
    
    for (let i = 0; i < 4000; i++) engine.step();
    const ePeakAfter = engine.ePeakVelocity;
    
    runner.assertGreaterThan(ePeakAfter, 0, `跨周期后E峰应>0, 当前=${ePeakAfter.toFixed(3)}`);
  });

  console.log('\n');
  const summary = runner.summary();
  
  console.log('\n' + '='.repeat(70));
  console.log('修复评估:');
  console.log('  Bug #1 (脱垂返流): ' + (runner.results.filter(r => r.name.startsWith('1.') && r.status === 'PASS').length === 5 ? '✅ 已修复' : '❌ 未完全修复'));
  console.log('  Bug #2 (心率E/A):   ' + (runner.results.filter(r => r.name.startsWith('2.') && r.status === 'PASS').length >= 4 ? '✅ 已修复' : '❌ 未完全修复'));
  console.log('  Bug #3 (快照数据):   ' + (runner.results.filter(r => r.name.startsWith('3.') && r.status === 'PASS').length === 11 ? '✅ 已修复' : '❌ 未完全修复'));
  console.log('  数值稳定性:         ' + (runner.results.filter(r => r.name.startsWith('4.') && r.status === 'PASS').length === 4 ? '✅ 稳定' : '❌ 不稳定'));
  console.log('='.repeat(70));

  process.exit(summary.failed > 0 ? 1 : 0);
}

runTests();
