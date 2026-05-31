export class Renderer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;
    this.width = canvas.width;
    this.height = canvas.height;
    this.scale = this.width / engine.params.gridSize;
    
    this.options = {
      showVelocity: true,
      showVorticity: true,
      showPressure: false,
      showParticles: true
    };
    
    this.particles = [];
    this.initParticles();
  }

  initParticles() {
    const particleCount = 200;
    this.particles = [];
    for (let i = 0; i < particleCount; i++) {
      this.particles.push({
        x: Math.random() * this.engine.params.gridSize,
        y: Math.random() * this.engine.params.gridSize,
        age: Math.random() * 100,
        maxAge: 100 + Math.random() * 100
      });
    }
  }

  resize() {
    this.width = this.canvas.width;
    this.height = this.canvas.height;
    this.scale = this.width / this.engine.params.gridSize;
  }

  render() {
    const ctx = this.ctx;
    const state = this.engine.getState();
    
    ctx.clearRect(0, 0, this.width, this.height);
    
    this.drawBackground();
    
    if (this.options.showPressure) {
      this.drawPressureField();
    }
    
    if (this.options.showVorticity) {
      this.drawVorticityField();
    }
    
    this.drawVentricle();
    
    if (this.options.showVelocity) {
      this.drawVelocityVectors();
    }
    
    if (this.options.showParticles) {
      this.updateAndDrawParticles();
    }
    
    this.drawValveRing();
    this.drawLeaflets(state.leaflets);
    this.drawFlowArrows(state.phase);
  }

  drawBackground() {
    const ctx = this.ctx;
    const gradient = ctx.createRadialGradient(
      this.width / 2, this.height / 2, 0,
      this.width / 2, this.height / 2, this.width / 2
    );
    gradient.addColorStop(0, 'rgba(30, 30, 60, 0.3)');
    gradient.addColorStop(1, 'rgba(10, 10, 26, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  drawPressureField() {
    const ctx = this.ctx;
    const gridSize = this.engine.params.gridSize;
    const cellSize = this.scale;
    
    const imageData = ctx.createImageData(this.width, this.height);
    const data = imageData.data;
    
    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const pressure = this.engine.pressureField[i][j];
        const maxPressure = this.engine.params.pressureDiff;
        const normalized = Math.min(1, Math.max(0, pressure / maxPressure));
        
        const x = Math.floor(i * this.scale);
        const y = Math.floor(j * this.scale);
        const size = Math.ceil(this.scale);
        
        const r = Math.floor(normalized * 200);
        const g = Math.floor(normalized * 50);
        const b = Math.floor((1 - normalized) * 100);
        
        for (let dx = 0; dx < size; dx++) {
          for (let dy = 0; dy < size; dy++) {
            const px = x + dx;
            const py = y + dy;
            if (px < this.width && py < this.height) {
              const idx = (py * this.width + px) * 4;
              data[idx] = r;
              data[idx + 1] = g;
              data[idx + 2] = b;
              data[idx + 3] = Math.floor(normalized * 80);
            }
          }
        }
      }
    }
    
    ctx.putImageData(imageData, 0, 0);
  }

  drawVorticityField() {
    const ctx = this.ctx;
    const gridSize = this.engine.params.gridSize;
    const skip = 3;
    
    for (let i = 0; i < gridSize; i += skip) {
      for (let j = 0; j < gridSize; j += skip) {
        const vorticity = this.engine.vorticityField[i][j];
        const maxVorticity = 500;
        const normalized = Math.max(-1, Math.min(1, vorticity / maxVorticity));
        
        if (Math.abs(normalized) > 0.1) {
          const x = i * this.scale;
          const y = j * this.scale;
          const radius = this.scale * skip * 0.4;
          
          let r, g, b;
          if (normalized > 0) {
            r = Math.floor(normalized * 255);
            g = Math.floor(normalized * 150);
            b = 0;
          } else {
            r = 0;
            g = Math.floor(-normalized * 150);
            b = Math.floor(-normalized * 255);
          }
          
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.abs(normalized) * 0.6})`;
          ctx.fill();
        }
      }
    }
  }

  drawVentricle() {
    const ctx = this.ctx;
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const radius = this.engine.params.gridSize * 0.45 * this.scale;
    
    const gradient = ctx.createRadialGradient(
      centerX, centerY, radius * 0.8,
      centerX, centerY, radius
    );
    gradient.addColorStop(0, 'rgba(139, 69, 69, 0.1)');
    gradient.addColorStop(0.7, 'rgba(139, 69, 69, 0.3)');
    gradient.addColorStop(1, 'rgba(139, 69, 69, 0.6)');
    
    ctx.beginPath();
    ctx.ellipse(centerX, centerY + radius * 0.1, radius * 0.9, radius * 1.1, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(200, 100, 100, 0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = gradient;
    ctx.fill();
    
    ctx.beginPath();
    ctx.moveTo(centerX - radius * 0.3, centerY - radius * 0.5);
    ctx.quadraticCurveTo(centerX, centerY - radius * 0.9, centerX + radius * 0.3, centerY - radius * 0.5);
    ctx.strokeStyle = 'rgba(200, 100, 100, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawValveRing() {
    const ctx = this.ctx;
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    const radius = 14 * this.scale;
    
    ctx.beginPath();
    ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 200, 150, 0.5)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  drawLeaflets(leaflets) {
    const ctx = this.ctx;
    
    for (let leafletIdx = 0; leafletIdx < leaflets.length; leafletIdx++) {
      const leaflet = leaflets[leafletIdx];
      
      ctx.beginPath();
      ctx.moveTo(leaflet[0].x * this.scale, leaflet[0].y * this.scale);
      
      for (let i = 1; i < leaflet.length - 2; i++) {
        const xc = (leaflet[i].x + leaflet[i + 1].x) / 2 * this.scale;
        const yc = (leaflet[i].y + leaflet[i + 1].y) / 2 * this.scale;
        ctx.quadraticCurveTo(leaflet[i].x * this.scale, leaflet[i].y * this.scale, xc, yc);
      }
      
      if (leaflet.length >= 2) {
        const last = leaflet.length - 1;
        ctx.quadraticCurveTo(
          leaflet[last - 1].x * this.scale, leaflet[last - 1].y * this.scale,
          leaflet[last].x * this.scale, leaflet[last].y * this.scale
        );
      }
      
      const gradient = ctx.createLinearGradient(
        leaflet[0].x * this.scale, leaflet[0].y * this.scale,
        leaflet[leaflet.length - 1].x * this.scale, leaflet[leaflet.length - 1].y * this.scale
      );
      
      if (leafletIdx === 0) {
        gradient.addColorStop(0, 'rgba(255, 180, 150, 0.9)');
        gradient.addColorStop(1, 'rgba(255, 140, 100, 0.9)');
      } else {
        gradient.addColorStop(0, 'rgba(255, 180, 150, 0.9)');
        gradient.addColorStop(1, 'rgba(255, 140, 100, 0.9)');
      }
      
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = gradient;
      ctx.stroke();
      
      for (const point of leaflet) {
        ctx.beginPath();
        ctx.arc(point.x * this.scale, point.y * this.scale, 3, 0, Math.PI * 2);
        ctx.fillStyle = point.fixed ? 'rgba(255, 220, 180, 1)' : 'rgba(255, 180, 150, 0.8)';
        ctx.fill();
      }
    }
  }

  drawVelocityVectors() {
    const ctx = this.ctx;
    const gridSize = this.engine.params.gridSize;
    const skip = 5;
    const scale = this.scale * 3;
    
    for (let i = 0; i < gridSize; i += skip) {
      for (let j = 0; j < gridSize; j += skip) {
        const vel = this.engine.velocityField[i][j];
        const speed = Math.sqrt(vel.u * vel.u + vel.v * vel.v);
        
        if (speed > 0.1) {
          const x = i * this.scale;
          const y = j * this.scale;
          const dx = vel.u * scale;
          const dy = vel.v * scale;
          
          const normalizedSpeed = Math.min(1, speed / 5);
          const r = Math.floor(100 + normalizedSpeed * 155);
          const g = Math.floor(200 - normalizedSpeed * 100);
          const b = Math.floor(255 - normalizedSpeed * 100);
          
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + dx, y + dy);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.6)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
          
          const angle = Math.atan2(dy, dx);
          const arrowSize = 4;
          ctx.beginPath();
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(
            x + dx - arrowSize * Math.cos(angle - Math.PI / 6),
            y + dy - arrowSize * Math.sin(angle - Math.PI / 6)
          );
          ctx.moveTo(x + dx, y + dy);
          ctx.lineTo(
            x + dx - arrowSize * Math.cos(angle + Math.PI / 6),
            y + dy - arrowSize * Math.sin(angle + Math.PI / 6)
          );
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.8)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
    }
  }

  updateAndDrawParticles() {
    const ctx = this.ctx;
    
    for (const particle of this.particles) {
      const vel = this.engine.interpolateFluidVelocity(particle.x, particle.y);
      
      particle.x += vel.u * 0.5;
      particle.y += vel.v * 0.5;
      particle.age++;
      
      if (particle.age > particle.maxAge) {
        particle.x = Math.random() * this.engine.params.gridSize;
        particle.y = Math.random() * this.engine.params.gridSize;
        particle.age = 0;
      }
      
      const centerX = this.engine.params.gridSize / 2;
      const centerY = this.engine.params.gridSize / 2;
      const dx = particle.x - centerX;
      const dy = particle.y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const maxDist = this.engine.params.gridSize * 0.45;
      
      if (dist > maxDist) {
        particle.x = centerX + (Math.random() - 0.5) * maxDist;
        particle.y = centerY + (Math.random() - 0.5) * maxDist;
        particle.age = 0;
      }
      
      const alpha = 1 - particle.age / particle.maxAge;
      const size = 2 + Math.sin(particle.age * 0.1) * 1;
      
      ctx.beginPath();
      ctx.arc(particle.x * this.scale, particle.y * this.scale, size, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(100, 200, 255, ${alpha * 0.7})`;
      ctx.fill();
    }
  }

  drawFlowArrows(phase) {
    const ctx = this.ctx;
    const centerX = this.width / 2;
    const centerY = this.height / 2;
    
    if (phase < 0.4) {
      const flowIntensity = Math.sin(phase * Math.PI / 0.2);
      const arrowLength = 50 * flowIntensity;
      
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - 30);
      ctx.lineTo(centerX, centerY - 30 - arrowLength);
      ctx.strokeStyle = `rgba(100, 255, 150, ${flowIntensity * 0.8})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(centerX, centerY - 30 - arrowLength);
      ctx.lineTo(centerX - 8, centerY - 30 - arrowLength + 12);
      ctx.lineTo(centerX + 8, centerY - 30 - arrowLength + 12);
      ctx.closePath();
      ctx.fillStyle = `rgba(100, 255, 150, ${flowIntensity * 0.8})`;
      ctx.fill();
    }
  }

  setOption(option, value) {
    if (this.options.hasOwnProperty(option)) {
      this.options[option] = value;
    }
  }

  reset() {
    this.initParticles();
  }
}
