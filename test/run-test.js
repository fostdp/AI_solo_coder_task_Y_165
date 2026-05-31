import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

process.chdir(join(__dirname, '..', 'client'));

import('../client/src/physics/FSIEngine.js').then(({ FSIEngine }) => {
  global.FSIEngine = FSIEngine;
  
  import('./FSIEngine.test.js').then(() => {
    console.log('前端物理引擎测试完成');
  }).catch(err => {
    console.error('测试执行失败:', err);
    process.exit(1);
  });
}).catch(err => {
  console.error('导入FSIEngine失败:', err);
  process.exit(1);
});
