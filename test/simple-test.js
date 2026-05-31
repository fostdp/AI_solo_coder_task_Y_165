import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const modulePath = pathToFileURL(join(__dirname, '..', 'client', 'src', 'physics', 'FSIEngine.js')).href;
const { FSIEngine } = await import(modulePath);

console.log('=== 简单测试 ===');

try {
  const engine = new FSIEngine({ prolapseLevel: 0 });
  console.log('引擎创建成功');
  
  console.log('执行10步...');
  for (let i = 0; i < 10; i++) {
    engine.step();
  }
  console.log('执行成功');
  
  const regurg = engine.regurgitationVolume;
  console.log('返流量:', regurg);
  
  const metrics = engine.computeQuantitativeMetrics();
  console.log('定量指标:', metrics);
  
  const snapshot = engine.getSnapshot();
  console.log('快照包含字段:', Object.keys(snapshot));
  console.log('定量指标字段:', Object.keys(snapshot.quantitative_metrics));
  
  console.log('\n=== 测试1: 瓣叶长度增加时返流量变化 ===');
  const engine0 = new FSIEngine({ prolapseLevel: 0 });
  for (let i = 0; i < 500; i++) engine0.step();
  const regurg0 = engine0.regurgitationVolume;
  console.log('脱垂=0, 返流量:', regurg0);
  
  const engine2 = new FSIEngine({ prolapseLevel: 2 });
  for (let i = 0; i < 500; i++) engine2.step();
  const regurg2 = engine2.regurgitationVolume;
  console.log('脱垂=2, 返流量:', regurg2);
  console.log('返流量增加:', regurg2 > regurg0 ? '✓ PASS' : '✗ FAIL');
  
  console.log('\n=== 测试2: 心率变化时E/A比值 ===');
  const engine60 = new FSIEngine({ heartRate: 60 });
  for (let i = 0; i < 1000; i++) engine60.step();
  const metrics60 = engine60.computeQuantitativeMetrics();
  console.log('心率=60, E峰:', metrics60.e_peak_velocity, 'E/A:', metrics60.e_a_ratio);
  
  const engine120 = new FSIEngine({ heartRate: 120 });
  for (let i = 0; i < 1000; i++) engine120.step();
  const metrics120 = engine120.computeQuantitativeMetrics();
  console.log('心率=120, E峰:', metrics120.e_peak_velocity, 'E/A:', metrics120.e_a_ratio);
  console.log('E/A变化:', (metrics60.e_a_ratio !== metrics120.e_a_ratio || 
                          metrics60.e_peak_velocity !== metrics120.e_peak_velocity) ? '✓ PASS' : '✗ FAIL');
  
  console.log('\n=== 测试3: 快照包含返流口面积数值 ===');
  const snapshotTest = engine2.getSnapshot();
  const hasROA = 'quantitative_metrics' in snapshotTest && 
                 'regurgitant_orifice_area' in snapshotTest.quantitative_metrics &&
                 typeof snapshotTest.quantitative_metrics.regurgitant_orifice_area === 'number';
  console.log('返流口面积数值存在:', hasROA ? '✓ PASS' : '✗ FAIL');
  console.log('返流口面积值:', snapshotTest.quantitative_metrics.regurgitant_orifice_area);
  
} catch (e) {
  console.error('错误:', e.message);
  console.error(e.stack);
}
