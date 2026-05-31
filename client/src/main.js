import { MultiPhysicsFramework } from './physics/MultiPhysicsFramework.js';
import { Renderer } from './renderer/Renderer.js';
import { WebGLRenderer3D } from './renderer/WebGLRenderer3D.js';

class App {
  constructor() {
    this.engine = new MultiPhysicsFramework();
    this.canvas = document.getElementById('simulationCanvas');
    this.renderer = new Renderer(this.canvas, this.engine);
    
    this.renderer3D = null;
    this.viewMode = '2d';
    
    this.isRunning = false;
    this.animationId = null;
    this.speed = 1;
    this.snapshots = [];
    this.snapshotInterval = 50;
    this.frameCount = 0;
    
    this.currentSimulationId = null;
    
    this.initUI();
    this.initEventListeners();
    this.render();
  }

  initUI() {
    this.updateSliderValues();
    this.updateResults();
  }

  initEventListeners() {
    document.getElementById('playPauseBtn').addEventListener('click', () => this.togglePlay());
    document.getElementById('resetBtn').addEventListener('click', () => this.reset());
    document.getElementById('saveBtn').addEventListener('click', () => this.saveSimulation());
    document.getElementById('loadBtn').addEventListener('click', () => this.loadSimulations());
    document.getElementById('closeModal').addEventListener('click', () => this.closeModal());
    
    document.getElementById('pressureDiff').addEventListener('input', (e) => {
      this.engine.setPressureDiff(parseFloat(e.target.value));
      this.updateSliderValues();
    });
    
    document.getElementById('valveStiffness').addEventListener('input', (e) => {
      this.engine.setValveStiffness(parseFloat(e.target.value));
      this.updateSliderValues();
    });
    
    document.getElementById('heartRate').addEventListener('input', (e) => {
      this.engine.params.heartRate = parseFloat(e.target.value);
      this.updateSliderValues();
    });
    
    document.getElementById('prolapseLevel').addEventListener('input', (e) => {
      this.engine.setProlapseLevel(parseFloat(e.target.value));
      this.updateSliderValues();
    });
    
    document.getElementById('myocardialRelaxation').addEventListener('input', (e) => {
      this.engine.setMyocardialRelaxation(parseFloat(e.target.value));
      this.updateSliderValues();
    });
    
    document.getElementById('speed').addEventListener('input', (e) => {
      this.speed = parseFloat(e.target.value);
      this.updateSliderValues();
    });
    
    document.getElementById('showVelocity').addEventListener('change', (e) => {
      this.renderer.setOption('showVelocity', e.target.checked);
    });
    
    document.getElementById('showVorticity').addEventListener('change', (e) => {
      this.renderer.setOption('showVorticity', e.target.checked);
    });
    
    document.getElementById('showPressure').addEventListener('change', (e) => {
      this.renderer.setOption('showPressure', e.target.checked);
    });
    
    document.getElementById('showParticles').addEventListener('change', (e) => {
      this.renderer.setOption('showParticles', e.target.checked);
    });
    
    document.getElementById('savedSimulations').addEventListener('click', (e) => {
      if (e.target.id === 'savedSimulations') {
        this.closeModal();
      }
    });
    
    document.getElementById('view2DBtn').addEventListener('click', () => this.switchView('2d'));
    document.getElementById('view3DBtn').addEventListener('click', () => this.switchView('3d'));
  }

  switchView(mode) {
    this.viewMode = mode;
    
    const canvas = document.getElementById('simulationCanvas');
    const webglContainer = document.getElementById('webglContainer');
    const btn2D = document.getElementById('view2DBtn');
    const btn3D = document.getElementById('view3DBtn');
    
    if (mode === '2d') {
      canvas.style.display = 'block';
      webglContainer.style.display = 'none';
      btn2D.classList.add('btn-active');
      btn3D.classList.remove('btn-active');
      
      if (this.renderer3D) {
        this.renderer3D.dispose();
        this.renderer3D = null;
      }
    } else {
      canvas.style.display = 'none';
      webglContainer.style.display = 'block';
      btn2D.classList.remove('btn-active');
      btn3D.classList.add('btn-active');
      
      if (!this.renderer3D) {
        this.renderer3D = new WebGLRenderer3D(webglContainer, this.engine);
      }
    }
  }

  updateSliderValues() {
    document.getElementById('pressureDiffValue').textContent = document.getElementById('pressureDiff').value;
    document.getElementById('valveStiffnessValue').textContent = document.getElementById('valveStiffness').value;
    document.getElementById('heartRateValue').textContent = document.getElementById('heartRate').value;
    document.getElementById('prolapseLevelValue').textContent = parseFloat(document.getElementById('prolapseLevel').value).toFixed(1);
    document.getElementById('myocardialRelaxationValue').textContent = parseFloat(document.getElementById('myocardialRelaxation').value).toFixed(2);
    document.getElementById('speedValue').textContent = this.speed.toFixed(1);
  }

  updateResults() {
    const state = this.engine.getState();
    const metrics = this.engine.computeQuantitativeMetrics();
    
    document.getElementById('regurgitationValue').textContent = 
      (state.regurgitationVolume * 1e6).toFixed(2);
    document.getElementById('regurgitantOrificeValue').textContent = 
      (metrics.regurgitant_orifice_area * 1e4).toFixed(2);
    document.getElementById('effectiveOrificeValue').textContent = 
      (metrics.effective_orifice_area * 1e4).toFixed(2);
    document.getElementById('ePeakValue').textContent = 
      metrics.e_peak_velocity.toFixed(2);
    document.getElementById('eARatioValue').textContent = 
      metrics.e_a_ratio.toFixed(2);
    document.getElementById('maxVelocityValue').textContent = 
      state.maxVelocity.toFixed(2);
    document.getElementById('currentPressureValue').textContent = 
      Math.round(state.pressureDiff);
    document.getElementById('relaxationFactorValue').textContent = 
      metrics.myocardial_relaxation_factor.toFixed(2);
    document.getElementById('timeValue').textContent = state.time.toFixed(2);
    
    document.getElementById('phaseProgress').style.width = 
      (state.phase * 100).toFixed(1) + '%';
    document.getElementById('phaseValue').textContent = 
      (state.phase * 100).toFixed(0) + '%';
  }

  togglePlay() {
    if (this.isRunning) {
      this.pause();
    } else {
      this.play();
    }
  }

  play() {
    this.isRunning = true;
    document.getElementById('playIcon').textContent = '⏸';
    document.getElementById('playText').textContent = '暂停';
    this.animate();
  }

  pause() {
    this.isRunning = false;
    document.getElementById('playIcon').textContent = '▶';
    document.getElementById('playText').textContent = '继续';
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
  }

  reset() {
    this.pause();
    this.engine.reset();
    this.renderer.reset();
    this.snapshots = [];
    this.frameCount = 0;
    this.currentSimulationId = null;
    document.getElementById('playIcon').textContent = '▶';
    document.getElementById('playText').textContent = '开始';
    this.updateResults();
    this.render();
  }

  animate() {
    if (!this.isRunning) return;
    
    const stepsPerFrame = Math.max(1, Math.round(this.speed * 2));
    
    for (let i = 0; i < stepsPerFrame; i++) {
      this.engine.step();
      this.frameCount++;
      
      if (this.frameCount % this.snapshotInterval === 0) {
        this.snapshots.push(this.engine.getSnapshot());
        
        if (this.snapshots.length > 200) {
          this.snapshots.shift();
        }
      }
    }
    
    this.updateResults();
    this.render();
    
    this.animationId = requestAnimationFrame(() => this.animate());
  }

  render() {
    this.renderer.render();
  }

  async saveSimulation() {
    const name = document.getElementById('simName').value.trim();
    const notes = document.getElementById('simNotes').value.trim();
    
    if (!name) {
      alert('请输入模拟名称');
      return;
    }
    
    const state = this.engine.getState();
    
    try {
      const response = await fetch('/api/simulations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name,
          pressure_diff: this.engine.params.pressureDiff,
          valve_stiffness: this.engine.params.valveStiffness,
          regurgitation_volume: state.regurgitationVolume,
          max_velocity: state.maxVelocity,
          notes,
          heart_rate: this.engine.params.heartRate,
          blood_viscosity: this.engine.params.viscosity,
          blood_density: this.engine.params.density,
          prolapse_level: this.engine.params.prolapseLevel,
          myocardial_relaxation: this.engine.params.myocardialRelaxation
        })
      });
      
      if (!response.ok) {
        throw new Error('保存失败');
      }
      
      const simulation = await response.json();
      this.currentSimulationId = simulation.id;
      
      if (this.snapshots.length > 0) {
        await this.saveSnapshots(simulation.id);
      }
      
      alert(`模拟"${name}"保存成功！\n共保存 ${this.snapshots.length} 个快照`);
      
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败: ' + error.message);
    }
  }

  async saveSnapshots(simulationId) {
    try {
      const response = await fetch('/api/snapshots/batch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          simulation_id: simulationId,
          snapshots: this.snapshots
        })
      });
      
      if (!response.ok) {
        throw new Error('快照保存失败');
      }
      
      return await response.json();
    } catch (error) {
      console.error('快照保存失败:', error);
      throw error;
    }
  }

  async loadSimulations() {
    try {
      const response = await fetch('/api/simulations');
      if (!response.ok) {
        throw new Error('加载失败');
      }
      
      const result = await response.json();
      this.showSimulationsModal(result.data);
    } catch (error) {
      console.error('加载失败:', error);
      alert('加载失败: ' + error.message);
    }
  }

  showSimulationsModal(simulations) {
    const modal = document.getElementById('savedSimulations');
    const list = document.getElementById('simulationsList');
    
    if (simulations.length === 0) {
      list.innerHTML = '<p style="color: #8892b0; text-align: center; padding: 20px;">暂无保存的模拟</p>';
    } else {
      list.innerHTML = simulations.map(sim => `
        <div class="simulation-item" data-id="${sim.id}">
          <div class="simulation-item-header">
            <span class="simulation-name">${sim.name}</span>
            <span class="simulation-date">${new Date(sim.created_at).toLocaleString('zh-CN')}</span>
          </div>
          <div class="simulation-params">
            <div class="param-pair">
              <span class="param-label">压差:</span>
              <span class="param-value">${sim.pressure_diff} Pa</span>
            </div>
            <div class="param-pair">
              <span class="param-label">刚度:</span>
              <span class="param-value">${sim.valve_stiffness} N/m</span>
            </div>
            <div class="param-pair">
              <span class="param-label">返流量:</span>
              <span class="param-value">${(sim.regurgitation_volume * 1e6).toFixed(2)} mL</span>
            </div>
            <div class="param-pair">
              <span class="param-label">心率:</span>
              <span class="param-value">${sim.heart_rate} bpm</span>
            </div>
            <div class="param-pair">
              <span class="param-label">脱垂:</span>
              <span class="param-value">${(sim.prolapse_level || 0).toFixed(1)}</span>
            </div>
            <div class="param-pair">
              <span class="param-label">松弛:</span>
              <span class="param-value">${(sim.myocardial_relaxation || 1.0).toFixed(2)}</span>
            </div>
          </div>
          ${sim.notes ? `<p style="color: #8892b0; font-size: 0.85rem; margin-bottom: 10px;">${sim.notes}</p>` : ''}
          <div class="simulation-actions">
            <button class="btn btn-info" onclick="app.applySimulation(${sim.id})">应用参数</button>
            <button class="btn btn-danger" onclick="app.deleteSimulation(${sim.id})">删除</button>
          </div>
        </div>
      `).join('');
    }
    
    modal.style.display = 'flex';
  }

  closeModal() {
    document.getElementById('savedSimulations').style.display = 'none';
  }

  async applySimulation(simulationId) {
    try {
      const response = await fetch(`/api/simulations/${simulationId}`);
      if (!response.ok) {
        throw new Error('加载失败');
      }
      
      const sim = await response.json();
      
      document.getElementById('pressureDiff').value = sim.pressure_diff;
      document.getElementById('valveStiffness').value = sim.valve_stiffness;
      document.getElementById('heartRate').value = sim.heart_rate;
      document.getElementById('prolapseLevel').value = sim.prolapse_level || 0;
      document.getElementById('myocardialRelaxation').value = sim.myocardial_relaxation || 1.0;
      
      this.engine.setPressureDiff(sim.pressure_diff);
      this.engine.setValveStiffness(sim.valve_stiffness);
      this.engine.params.heartRate = sim.heart_rate;
      this.engine.params.viscosity = sim.blood_viscosity;
      this.engine.params.density = sim.blood_density;
      this.engine.setProlapseLevel(sim.prolapse_level || 0);
      this.engine.setMyocardialRelaxation(sim.myocardial_relaxation || 1.0);
      
      this.updateSliderValues();
      this.closeModal();
      
      alert(`已应用模拟"${sim.name}"的参数`);
    } catch (error) {
      console.error('应用失败:', error);
      alert('应用失败: ' + error.message);
    }
  }

  async deleteSimulation(simulationId) {
    if (!confirm('确定要删除这个模拟吗？')) return;
    
    try {
      const response = await fetch(`/api/simulations/${simulationId}`, {
        method: 'DELETE'
      });
      
      if (!response.ok) {
        throw new Error('删除失败');
      }
      
      this.loadSimulations();
    } catch (error) {
      console.error('删除失败:', error);
      alert('删除失败: ' + error.message);
    }
  }
}

const app = new App();
window.app = app;
