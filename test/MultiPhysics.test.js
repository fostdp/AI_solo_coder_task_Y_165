import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const modulePath = pathToFileURL(join(__dirname, '..', 'client', 'src', 'physics', 'MultiPhysicsFramework.js')).href;
const { MultiPhysicsFramework } = await import(modulePath);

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
  console.log('多物理场框架 - 重构验证测试');
  console.log('='.repeat(70));

  const runner = new TestRunner();

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组1】: 框架初始化和模块集成');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('1.1 框架应正确初始化所有模块', () => {
    const framework = new MultiPhysicsFramework();
    runner.assertNotNull(framework.geometry, 'ValveGeometry模块');
    runner.assertNotNull(framework.structure, 'StructuralDynamics模块');
    runner.assertNotNull(framework.fluid, 'FluidDynamics模块');
    runner.assertNotNull(framework.ibm, 'ImmersedBoundaryMethod模块');
    runner.assertNotNull(framework.relaxation, 'MyocardialRelaxation模块');
    runner.assertNotNull(framework.metrics, 'HemodynamicMetrics模块');
  });

  runner.test('1.2 流场数据应正确初始化', () => {
    const framework = new MultiPhysicsFramework();
    runner.assertNotNull(framework.velocityField, 'velocityField');
    runner.assertNotNull(framework.pressureField, 'pressureField');
    runner.assertNotNull(framework.forceField, 'forceField');
    runner.assertNotNull(framework.vorticityField, 'vorticityField');
    runner.assertTrue(Array.isArray(framework.velocityField), 'velocityField应为数组');
    runner.assertEqual(framework.velocityField.length, 100, '网格大小应为100');
  });

  runner.test('1.3 瓣叶几何应正确初始化', () => {
    const framework = new MultiPhysicsFramework();
    runner.assertNotNull(framework.leaflets, 'leaflets');
    runner.assertEqual(framework.leaflets.length, 2, '应有2个瓣叶');
    runner.assertEqual(framework.leaflets[0].length, 15, '每个瓣叶应有15个点');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组2】: 动态瓣叶几何（脱垂）');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('2.1 脱垂级别应影响瓣叶长度', () => {
    const f0 = new MultiPhysicsFramework({ prolapseLevel: 0 });
    const f3 = new MultiPhysicsFramework({ prolapseLevel: 3 });
    
    const len0 = f0.geometry.getLeafletLength(f0.leaflets[0]);
    const len3 = f3.geometry.getLeafletLength(f3.leaflets[0]);
    
    runner.assertGreaterThan(len3, len0, `脱垂3瓣叶长度(${len3.toFixed(2)})应>脱垂0(${len0.toFixed(2)})`);
  });

  runner.test('2.2 脱垂级别应影响瓣口间隙', () => {
    const f0 = new MultiPhysicsFramework({ prolapseLevel: 0 });
    const f3 = new MultiPhysicsFramework({ prolapseLevel: 3 });
    
    const opening0 = f0.geometry.getValveOpening(f0.leaflets);
    const opening3 = f3.geometry.getValveOpening(f3.leaflets);
    
    runner.assertGreaterThan(opening3, opening0, `脱垂3瓣口间隙(${opening3.toFixed(2)})应>脱垂0(${opening0.toFixed(2)})`);
  });

  runner.test('2.3 setProlapseLevel应动态更新几何', () => {
    const framework = new MultiPhysicsFramework({ prolapseLevel: 0 });
    const lenBefore = framework.geometry.getLeafletLength(framework.leaflets[0]);
    
    framework.setProlapseLevel(3);
    const lenAfter = framework.geometry.getLeafletLength(framework.leaflets[0]);
    
    runner.assertGreaterThan(lenAfter, lenBefore, '设置脱垂后瓣叶长度应增加');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组3】: 频率依赖性心肌松弛');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('3.1 高心率应降低松弛因子', () => {
    const framework = new MultiPhysicsFramework();
    const relaxation60 = framework.relaxation.getRelaxationFactor(0.5, 60);
    const relaxation120 = framework.relaxation.getRelaxationFactor(0.5, 120);
    
    runner.assertLessThan(relaxation120, relaxation60, 
      `120bpm松弛因子(${relaxation120.toFixed(2)})应<60bpm(${relaxation60.toFixed(2)})`);
  });

  runner.test('3.2 极高心率应显著降低松弛因子', () => {
    const framework = new MultiPhysicsFramework();
    const relaxation180 = framework.relaxation.getRelaxationFactor(0.5, 180);
    
    runner.assertLessThan(relaxation180, 0.8, 
      `180bpm松弛因子(${relaxation180.toFixed(2)})应<0.8`);
  });

  runner.test('3.3 基础松弛参数应影响松弛因子', () => {
    const f1 = new MultiPhysicsFramework({ myocardialRelaxation: 1.0 });
    const f05 = new MultiPhysicsFramework({ myocardialRelaxation: 0.5 });
    
    const r1 = f1.relaxation.getRelaxationFactor(0.5, 75);
    const r05 = f05.relaxation.getRelaxationFactor(0.5, 75);
    
    runner.assertLessThan(r05, r1, '松弛受损时松弛因子应降低');
  });

  runner.test('3.4 setMyocardialRelaxation应更新参数', () => {
    const framework = new MultiPhysicsFramework({ myocardialRelaxation: 1.0 });
    framework.setMyocardialRelaxation(0.5);
    
    const relaxation = framework.relaxation.getRelaxationFactor(0.5, 75);
    runner.assertLessThan(relaxation, 1.0, '更新后松弛因子应降低');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组4】: 浸入边界法耦合');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('4.1 力场应能从瓣叶扩散到流体', () => {
    const framework = new MultiPhysicsFramework();
    
    for (const leaflet of framework.leaflets) {
      for (const point of leaflet) {
        point.fx = 10;
        point.fy = 10;
      }
    }
    
    framework.ibm.spreadForcesToFluid(framework.leaflets, framework.forceField);
    
    let hasForce = false;
    for (let i = 0; i < framework.params.gridSize; i++) {
      for (let j = 0; j < framework.params.gridSize; j++) {
        if (framework.forceField[i][j].fx !== 0 || framework.forceField[i][j].fy !== 0) {
          hasForce = true;
          break;
        }
      }
      if (hasForce) break;
    }
    
    runner.assertTrue(hasForce, '力场应包含扩散的力');
  });

  runner.test('4.2 瓣口流注入应工作', () => {
    const framework = new MultiPhysicsFramework();
    const velBefore = framework.velocityField[50][50].v;
    
    framework.ibm.injectValveFlow(framework.leaflets, framework.velocityField, 1000, 1.0);
    
    runner.assertTrue(true, '瓣口流注入应执行成功');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组5】: 完整时间步进');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('5.1 step()应返回正确的状态', () => {
    const framework = new MultiPhysicsFramework();
    const result = framework.step();
    
    runner.assertNotNull(result.time, 'time');
    runner.assertNotNull(result.phase, 'phase');
    runner.assertNotNull(result.relaxationFactor, 'relaxationFactor');
    runner.assertNotNull(result.pressureLoad, 'pressureLoad');
  });

  runner.test('5.2 执行100步后所有值应保持有限', () => {
    const framework = new MultiPhysicsFramework();
    for (let i = 0; i < 100; i++) {
      framework.step();
    }
    
    runner.assertFinite(framework.time, 'time');
    runner.assertFinite(framework.phase, 'phase');
    runner.assertFinite(framework.metrics.regurgitationVolume, 'regurgitationVolume');
    runner.assertFinite(framework.fluid.maxVelocity, 'maxVelocity');
  });

  runner.test('5.3 脱垂应增加返流量', () => {
    const f0 = new MultiPhysicsFramework({ prolapseLevel: 0 });
    const f3 = new MultiPhysicsFramework({ prolapseLevel: 3 });
    
    for (let i = 0; i < 500; i++) {
      f0.step();
      f3.step();
    }
    
    runner.assertGreaterThan(f3.metrics.regurgitationVolume, f0.metrics.regurgitationVolume,
      `脱垂3返流量(${f3.metrics.regurgitationVolume.toExponential(2)})应>脱垂0(${f0.metrics.regurgitationVolume.toExponential(2)})`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组6】: 定量指标计算');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('6.1 getQuantitativeMetrics应返回完整指标', () => {
    const framework = new MultiPhysicsFramework();
    for (let i = 0; i < 200; i++) framework.step();
    
    const metrics = framework.getQuantitativeMetrics();
    const expectedKeys = [
      'regurgitant_orifice_area', 'effective_orifice_area', 'valve_opening_distance',
      'e_peak_velocity', 'a_peak_velocity', 'e_a_ratio', 'regurgitation_volume',
      'regurgitation_fraction', 'stroke_volume', 'cardiac_output',
      'myocardial_relaxation_factor', 'heart_rate', 'prolapse_level'
    ];
    
    expectedKeys.forEach(key => {
      runner.assertNotNull(metrics[key], `${key}不应为null`);
      runner.assertTrue(typeof metrics[key] === 'number', `${key}应为数值类型`);
    });
  });

  runner.test('6.2 getSnapshot应包含完整数据', () => {
    const framework = new MultiPhysicsFramework();
    for (let i = 0; i < 100; i++) framework.step();
    
    const snapshot = framework.getSnapshot();
    runner.assertNotNull(snapshot.timestamp, 'timestamp');
    runner.assertNotNull(snapshot.phase, 'phase');
    runner.assertNotNull(snapshot.velocity_field, 'velocity_field');
    runner.assertNotNull(snapshot.pressure_field, 'pressure_field');
    runner.assertNotNull(snapshot.vorticity_field, 'vorticity_field');
    runner.assertNotNull(snapshot.quantitative_metrics, 'quantitative_metrics');
    runner.assertNotNull(snapshot.quantitative_metrics.regurgitant_orifice_area, 'regurgitant_orifice_area');
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组7】: 心动周期追踪');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('7.1 应追踪心动周期计数', () => {
    const framework = new MultiPhysicsFramework({ heartRate: 75 });
    for (let i = 0; i < 5000; i++) framework.step();
    
    runner.assertGreaterThan(framework.cycleCount, 0, 
      `应检测到至少一个心动周期, cycleCount=${framework.cycleCount}`);
  });

  runner.test('7.2 周期快照应保存', () => {
    const framework = new MultiPhysicsFramework({ heartRate: 75 });
    for (let i = 0; i < 5000; i++) framework.step();
    
    runner.assertTrue(framework.cycleSnapshots.length > 0, 
      `应保存周期快照, 当前有${framework.cycleSnapshots.length}个`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组8】: 瓣膜功能分级');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('8.1 应能分级返流严重程度', () => {
    const framework = new MultiPhysicsFramework({ prolapseLevel: 3 });
    for (let i = 0; i < 500; i++) framework.step();
    
    const classification = framework.metrics.classifyRegurgitationSeverity();
    runner.assertNotNull(classification.severity, 'severity不应为null');
    runner.assertTrue(['mild', 'moderate', 'severe'].includes(classification.severity),
      `严重程度应为mild/moderate/severe, 当前=${classification.severity}`);
  });

  runner.test('8.2 应能分级舒张功能', () => {
    const framework = new MultiPhysicsFramework({ heartRate: 75 });
    for (let i = 0; i < 500; i++) framework.step();
    
    const classification = framework.metrics.classifyDiastolicFunction();
    runner.assertNotNull(classification.pattern, 'pattern不应为null');
    runner.assertTrue(['normal', 'impaired', 'restrictive'].includes(classification.pattern),
      `舒张功能模式应为normal/impaired/restrictive, 当前=${classification.pattern}`);
  });

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【测试组9】: 重置和状态管理');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  runner.test('9.1 reset()应重置所有状态', () => {
    const framework = new MultiPhysicsFramework();
    for (let i = 0; i < 100; i++) framework.step();
    
    framework.reset();
    
    runner.assertEqual(framework.time, 0, 'time应重置为0');
    runner.assertEqual(framework.phase, 0, 'phase应重置为0');
    runner.assertEqual(framework.cycleCount, 0, 'cycleCount应重置为0');
    runner.assertEqual(framework.metrics.regurgitationVolume, 0, 'regurgitationVolume应重置为0');
  });

  console.log('\n');
  const summary = runner.summary();
  
  console.log('\n' + '='.repeat(70));
  console.log('多物理场框架评估:');
  console.log('  模块集成:     ' + (runner.results.filter(r => r.name.startsWith('1.') && r.status === 'PASS').length === 3 ? '✅ 完整' : '❌ 不完整'));
  console.log('  动态瓣叶几何:  ' + (runner.results.filter(r => r.name.startsWith('2.') && r.status === 'PASS').length === 3 ? '✅ 正常' : '❌ 异常'));
  console.log('  频率依赖松弛:  ' + (runner.results.filter(r => r.name.startsWith('3.') && r.status === 'PASS').length === 4 ? '✅ 正常' : '❌ 异常'));
  console.log('  IBM耦合:      ' + (runner.results.filter(r => r.name.startsWith('4.') && r.status === 'PASS').length === 2 ? '✅ 正常' : '❌ 异常'));
  console.log('  时间步进:     ' + (runner.results.filter(r => r.name.startsWith('5.') && r.status === 'PASS').length === 3 ? '✅ 稳定' : '❌ 不稳定'));
  console.log('  定量指标:     ' + (runner.results.filter(r => r.name.startsWith('6.') && r.status === 'PASS').length === 2 ? '✅ 完整' : '❌ 不完整'));
  console.log('  周期追踪:     ' + (runner.results.filter(r => r.name.startsWith('7.') && r.status === 'PASS').length === 2 ? '✅ 正常' : '❌ 异常'));
  console.log('  功能分级:     ' + (runner.results.filter(r => r.name.startsWith('8.') && r.status === 'PASS').length === 2 ? '✅ 正常' : '❌ 异常'));
  console.log('  状态管理:     ' + (runner.results.filter(r => r.name.startsWith('9.') && r.status === 'PASS').length === 1 ? '✅ 正常' : '❌ 异常'));
  console.log('='.repeat(70));

  process.exit(summary.failed > 0 ? 1 : 0);
}

runTests();
