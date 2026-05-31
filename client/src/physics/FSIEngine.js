export class FSIEngine {
  constructor(params = {}) {
    this.params = {
      gridSize: 100,
      gridSpacing: 0.002,
      timeStep: 0.0005,
      density: 1060,
      viscosity: 0.004,
      pressureDiff: 8000,
      valveStiffness: 50000,
      heartRate: 75,
      prolapseLevel: 0,
      myocardialRelaxation: 1.0,
      ...params
    };

    this.time = 0;
    this.phase = 0;
    this.leaflets = this.initLeaflets();
    this.velocityField = this.initVelocityField();
    this.pressureField = this.initPressureField();
    this.forceField = this.initForceField();
    this.vorticityField = this.initVorticityField();
    this.particles = [];
    this.regurgitationVolume = 0;
    this.maxVelocity = 0;
    this.ePeakVelocity = 0;
    this.aPeakVelocity = 0;
    this.lastCycleEPeak = 0;
    this.lastCycleAPeak = 0;
    this.currentRegurgitantOrificeArea = 0;
    this.peakRegurgitantOrificeArea = 0;
    this.effectiveOrificeArea = 0;
    this.diastolicFillingVolume = 0;
  }

  initLeaflets() {
    const leafletCount = 2;
    const leaflets = [];
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const baseValveRadius = 12;
    const prolapseExtension = this.params.prolapseLevel * 3;
    const valveRadius = baseValveRadius + prolapseExtension;
    const prolapseGap = this.params.prolapseLevel * 0.15;

    for (let i = 0; i < leafletCount; i++) {
      const angle = (i * Math.PI) - Math.PI / 2;
      const points = [];
      const pointCount = 15;

      for (let j = 0; j < pointCount; j++) {
        const t = j / (pointCount - 1);
        const r = valveRadius * (1 - t * 0.3);
        const prolapseCurve = this.params.prolapseLevel * t * t * 0.5;
        const baseAngle = angle + (i === 0 ? -0.4 : 0.4) * (1 - t);
        const gapAngle = (i === 0 ? -1 : 1) * prolapseGap * (1 - t * 0.5);
        const leafletAngle = baseAngle + (i === 0 ? -prolapseCurve : prolapseCurve) + gapAngle;
        
        points.push({
          x: centerX + r * Math.cos(leafletAngle),
          y: centerY + r * Math.sin(leafletAngle),
          vx: 0,
          vy: 0,
          fx: 0,
          fy: 0,
          restX: centerX + r * Math.cos(leafletAngle),
          restY: centerY + r * Math.sin(leafletAngle),
          mass: 0.1,
          fixed: j === 0,
          naturalLength: r
        });
      }
      leaflets.push(points);
    }
    return leaflets;
  }

  initVelocityField() {
    const field = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      field[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        field[i][j] = { u: 0, v: 0 };
      }
    }
    return field;
  }

  initPressureField() {
    const field = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      field[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        field[i][j] = 0;
      }
    }
    return field;
  }

  initForceField() {
    const field = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      field[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        field[i][j] = { fx: 0, fy: 0 };
      }
    }
    return field;
  }

  initVorticityField() {
    const field = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      field[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        field[i][j] = 0;
      }
    }
    return field;
  }

  getCardiacPhase() {
    const cycleDuration = 60 / this.params.heartRate;
    const t = (this.time % cycleDuration) / cycleDuration;
    return t;
  }

  getPressureDifference() {
    const phase = this.getCardiacPhase();
    const heartRate = this.params.heartRate;
    let phaseFactor;
    
    const systolicDuration = Math.max(0.15, 0.2 - (heartRate - 60) * 0.0005);
    const diastolicDuration = 1 - systolicDuration;
    
    const relaxationFactor = this.getMyocardialRelaxationFactor();
    
    if (phase < systolicDuration) {
      phaseFactor = Math.sin(phase * Math.PI / systolicDuration);
    } else if (phase < systolicDuration + 0.1) {
      phaseFactor = Math.sin((systolicDuration + 0.1 - phase) * Math.PI / 0.1) * 0.3;
    } else {
      const diastolicPhase = (phase - systolicDuration - 0.1) / (diastolicDuration - 0.1);
      if (diastolicPhase < 0.3) {
        phaseFactor = -0.4 * relaxationFactor * Math.sin(diastolicPhase * Math.PI / 0.3);
      } else if (diastolicPhase < 0.7) {
        phaseFactor = -0.15 * relaxationFactor;
      } else {
        phaseFactor = -0.25 * relaxationFactor * Math.sin((diastolicPhase - 0.7) * Math.PI / 0.3);
      }
    }
    
    return this.params.pressureDiff * phaseFactor;
  }

  getMyocardialRelaxationFactor() {
    const heartRate = this.params.heartRate;
    let relaxation = 1.0;
    
    if (heartRate > 100) {
      const rateRatio = (heartRate - 100) / 80;
      relaxation = Math.max(0.55, 1.0 - rateRatio * 0.45);
    }
    
    return relaxation * this.params.myocardialRelaxation;
  }

  computeElasticForces() {
    const stiffness = this.params.valveStiffness;
    const bendingStiffness = stiffness * 0.3;

    for (const leaflet of this.leaflets) {
      for (let i = 0; i < leaflet.length; i++) {
        if (leaflet[i].fixed) continue;

        let fx = 0;
        let fy = 0;

        if (i > 0) {
          const dx = leaflet[i].x - leaflet[i-1].x;
          const dy = leaflet[i].y - leaflet[i-1].y;
          const dist = Math.sqrt(dx*dx + dy*dy);
          const restDist = Math.sqrt(
            Math.pow(leaflet[i].restX - leaflet[i-1].restX, 2) +
            Math.pow(leaflet[i].restY - leaflet[i-1].restY, 2)
          );
          const stretch = (dist - restDist) / restDist;
          
          const forceMag = -stiffness * stretch;
          fx += forceMag * dx / (dist || 1);
          fy += forceMag * dy / (dist || 1);
        }

        if (i < leaflet.length - 1) {
          const dx = leaflet[i].x - leaflet[i+1].x;
          const dy = leaflet[i].y - leaflet[i+1].y;
          const dist = Math.sqrt(dx*dx + dy*dy);
          const restDist = Math.sqrt(
            Math.pow(leaflet[i].restX - leaflet[i+1].restX, 2) +
            Math.pow(leaflet[i].restY - leaflet[i+1].restY, 2)
          );
          const stretch = (dist - restDist) / restDist;
          
          const forceMag = -stiffness * stretch;
          fx += forceMag * dx / (dist || 1);
          fy += forceMag * dy / (dist || 1);
        }

        if (i > 0 && i < leaflet.length - 1) {
          const x1 = leaflet[i-1].x, y1 = leaflet[i-1].y;
          const x2 = leaflet[i].x, y2 = leaflet[i].y;
          const x3 = leaflet[i+1].x, y3 = leaflet[i+1].y;
          
          const cross = (x2 - x1) * (y3 - y2) - (y2 - y1) * (x3 - x2);
          const bendAngle = Math.atan2(cross, 1);
          
          fx += -bendingStiffness * bendAngle * (y3 - y1);
          fy += bendingStiffness * bendAngle * (x3 - x1);
        }

        const pressureDiff = this.getPressureDifference();
        const centerX = this.params.gridSize / 2;
        const centerY = this.params.gridSize / 2;
        const toCenterX = centerX - leaflet[i].x;
        const toCenterY = centerY - leaflet[i].y;
        const distToCenter = Math.sqrt(toCenterX*toCenterX + toCenterY*toCenterY);
        
        if (distToCenter > 5 && distToCenter < 20) {
          const pressureForce = pressureDiff * 0.0001;
          fx += pressureForce * toCenterX / (distToCenter || 1);
          fy += pressureForce * toCenterY / (distToCenter || 1);
        }

        leaflet[i].fx = fx;
        leaflet[i].fy = fy;
      }
    }
  }

  interpolateFluidVelocity(x, y) {
    if (isNaN(x) || isNaN(y)) {
      return { u: 0, v: 0 };
    }
    
    const i = Math.floor(x);
    const j = Math.floor(y);
    const di = Math.max(0, Math.min(1, x - i));
    const dj = Math.max(0, Math.min(1, y - j));

    const i1 = Math.max(0, Math.min(this.params.gridSize - 2, i));
    const j1 = Math.max(0, Math.min(this.params.gridSize - 2, j));

    const v00 = this.velocityField[i1]?.[j1] || { u: 0, v: 0 };
    const v10 = this.velocityField[i1 + 1]?.[j1] || { u: 0, v: 0 };
    const v01 = this.velocityField[i1]?.[j1 + 1] || { u: 0, v: 0 };
    const v11 = this.velocityField[i1 + 1]?.[j1 + 1] || { u: 0, v: 0 };

    return {
      u: (1-di)*(1-dj)*v00.u + di*(1-dj)*v10.u + (1-di)*dj*v01.u + di*dj*v11.u,
      v: (1-di)*(1-dj)*v00.v + di*(1-dj)*v10.v + (1-di)*dj*v01.v + di*dj*v11.v
    };
  }

  spreadForceToFluid(leafletPoint) {
    const i = Math.floor(leafletPoint.x);
    const j = Math.floor(leafletPoint.y);
    
    for (let di = -1; di <= 2; di++) {
      for (let dj = -1; dj <= 2; dj++) {
        const ii = i + di;
        const jj = j + dj;
        
        if (ii >= 0 && ii < this.params.gridSize && jj >= 0 && jj < this.params.gridSize) {
          const dx = leafletPoint.x - (ii + 0.5);
          const dy = leafletPoint.y - (jj + 0.5);
          const r = Math.sqrt(dx*dx + dy*dy);
          const weight = Math.max(0, 1 - r / 2);
          
          this.forceField[ii][jj].fx += leafletPoint.fx * weight * 0.1;
          this.forceField[ii][jj].fy += leafletPoint.fy * weight * 0.1;
        }
      }
    }
  }

  updateFluid() {
    const dt = this.params.timeStep;
    const h = this.params.gridSpacing;
    const rho = this.params.density;
    const nu = this.params.viscosity;
    const maxVelocity = 5.0;

    const pressureDiff = this.getPressureDifference();
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;

    const newVelocities = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      newVelocities[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        newVelocities[i][j] = { u: 0, v: 0 };
      }
    }

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const v = this.velocityField[i][j];
        const f = this.forceField[i][j];

        const du_dx = (this.velocityField[i+1][j].u - this.velocityField[i-1][j].u) / (2*h);
        const du_dy = (this.velocityField[i][j+1].u - this.velocityField[i][j-1].u) / (2*h);
        const dv_dx = (this.velocityField[i+1][j].v - this.velocityField[i-1][j].v) / (2*h);
        const dv_dy = (this.velocityField[i][j+1].v - this.velocityField[i][j-1].v) / (2*h);

        const lap_u = (this.velocityField[i+1][j].u + this.velocityField[i-1][j].u +
                       this.velocityField[i][j+1].u + this.velocityField[i][j-1].u - 4*v.u) / (h*h);
        const lap_v = (this.velocityField[i+1][j].v + this.velocityField[i-1][j].v +
                       this.velocityField[i][j+1].v + this.velocityField[i][j-1].v - 4*v.v) / (h*h);

        const dp_dx = pressureDiff * (i - centerX) / (this.params.gridSize * 0.5);
        const dp_dy = pressureDiff * (j - centerY) / (this.params.gridSize * 0.5);

        const advectionU = v.u*du_dx + v.v*du_dy;
        const advectionV = v.u*dv_dx + v.v*dv_dy;

        const damping = 0.98;

        let newU = (v.u + dt * (-advectionU + nu*lap_u + f.fx/rho - dp_dx/rho)) * damping;
        let newV = (v.v + dt * (-advectionV + nu*lap_v + f.fy/rho - dp_dy/rho)) * damping;

        const speed = Math.sqrt(newU*newU + newV*newV);
        if (speed > maxVelocity) {
          newU = newU / speed * maxVelocity;
          newV = newV / speed * maxVelocity;
        }

        if (isNaN(newU) || !isFinite(newU)) newU = 0;
        if (isNaN(newV) || !isFinite(newV)) newV = 0;

        newVelocities[i][j].u = newU;
        newVelocities[i][j].v = newV;

        if (speed > this.maxVelocity) {
          this.maxVelocity = Math.min(speed, maxVelocity);
        }
      }
    }

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        this.velocityField[i][j].u = newVelocities[i][j].u;
        this.velocityField[i][j].v = newVelocities[i][j].v;
      }
    }

    for (let i = 0; i < this.params.gridSize; i++) {
      for (let j = 0; j < this.params.gridSize; j++) {
        const distToCenter = Math.sqrt(
          Math.pow(i - this.params.gridSize/2, 2) + 
          Math.pow(j - this.params.gridSize/2, 2)
        );
        const wallRadius = this.params.gridSize * 0.45;
        
        if (distToCenter > wallRadius) {
          const damping = Math.exp(-(distToCenter - wallRadius) * 0.5);
          this.velocityField[i][j].u *= damping;
          this.velocityField[i][j].v *= damping;
        }

        if (i === 0 || i === this.params.gridSize - 1 || 
            j === 0 || j === this.params.gridSize - 1) {
          this.velocityField[i][j].u *= 0.5;
          this.velocityField[i][j].v *= 0.5;
        }

        this.forceField[i][j].fx = 0;
        this.forceField[i][j].fy = 0;
      }
    }

    this.enforceIncompressibility();
  }

  enforceIncompressibility() {
    const h = this.params.gridSpacing;
    const iterations = 10;

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 1; i < this.params.gridSize - 1; i++) {
        for (let j = 1; j < this.params.gridSize - 1; j++) {
          const div = (this.velocityField[i+1][j].u - this.velocityField[i-1][j].u +
                       this.velocityField[i][j+1].v - this.velocityField[i][j-1].v) / (2*h);
          
          const correction = div * 0.5;
          this.velocityField[i][j].u -= correction * h;
          this.velocityField[i+1][j].u += correction * h;
          this.velocityField[i][j].v -= correction * h;
          this.velocityField[i][j+1].v += correction * h;
        }
      }
    }
  }

  updateLeaflets() {
    const dt = this.params.timeStep;
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const maxDist = 35;
    const minDist = 5;

    for (const leaflet of this.leaflets) {
      for (const point of leaflet) {
        if (point.fixed) continue;

        const fluidVel = this.interpolateFluidVelocity(point.x, point.y);
        
        const dragCoeff = 0.5;
        point.vx = isNaN(point.vx) ? 0 : point.vx;
        point.vy = isNaN(point.vy) ? 0 : point.vy;
        point.vx += dragCoeff * (fluidVel.u - point.vx) * dt;
        point.vy += dragCoeff * (fluidVel.v - point.vy) * dt;

        point.fx = isNaN(point.fx) ? 0 : point.fx;
        point.fy = isNaN(point.fy) ? 0 : point.fy;
        point.vx += (point.fx / point.mass) * dt;
        point.vy += (point.fy / point.mass) * dt;

        point.vx *= 0.98;
        point.vy *= 0.98;

        point.x += point.vx * dt * 50;
        point.y += point.vy * dt * 50;

        point.x = isNaN(point.x) ? centerX : point.x;
        point.y = isNaN(point.y) ? centerY : point.y;

        const dx = point.x - centerX;
        const dy = point.y - centerY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist > maxDist) {
          point.x = centerX + dx / dist * maxDist;
          point.y = centerY + dy / dist * maxDist;
        }
        if (dist < minDist) {
          point.x = centerX + dx / dist * minDist;
          point.y = centerY + dy / dist * minDist;
        }
      }
    }

    this.resolveCollisions();
  }

  resolveCollisions() {
    const leaflet1 = this.leaflets[0];
    const leaflet2 = this.leaflets[1];
    const collisionDist = 3;

    for (const p1 of leaflet1) {
      if (p1.fixed) continue;
      for (const p2 of leaflet2) {
        if (p2.fixed) continue;
        
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const dist = Math.sqrt(dx*dx + dy*dy);
        
        if (dist < collisionDist && dist > 0) {
          const overlap = (collisionDist - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          
          p1.x -= nx * overlap;
          p1.y -= ny * overlap;
          p2.x += nx * overlap;
          p2.y += ny * overlap;
          
          const relVel = (p2.vx - p1.vx) * nx + (p2.vy - p1.vy) * ny;
          if (relVel < 0) {
            const restitution = 0.3;
            const impulse = -(1 + restitution) * relVel / 2;
            p1.vx -= impulse * nx;
            p1.vy -= impulse * ny;
            p2.vx += impulse * nx;
            p2.vy += impulse * ny;
          }
        }
      }
    }
  }

  updatePressureField() {
    const pressureDiff = this.getPressureDifference();
    
    for (let i = 0; i < this.params.gridSize; i++) {
      for (let j = 0; j < this.params.gridSize; j++) {
        const centerX = this.params.gridSize / 2;
        const centerY = this.params.gridSize / 2;
        const r = Math.sqrt(Math.pow(i - centerX, 2) + Math.pow(j - centerY, 2));
        const maxR = this.params.gridSize * 0.5;
        
        const radialFactor = Math.max(0, 1 - r / maxR);
        this.pressureField[i][j] = pressureDiff * radialFactor * radialFactor;
      }
    }
  }

  updateVorticity() {
    const h = this.params.gridSpacing;
    
    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const dv_dx = (this.velocityField[i+1][j].v - this.velocityField[i-1][j].v) / (2*h);
        const du_dy = (this.velocityField[i][j+1].u - this.velocityField[i][j-1].u) / (2*h);
        this.vorticityField[i][j] = dv_dx - du_dy;
      }
    }
  }

  computeRegurgitation() {
    const pressureDiff = this.getPressureDifference();
    
    const leaflet1 = this.leaflets[0];
    const leaflet2 = this.leaflets[1];
    const tip1 = leaflet1[leaflet1.length - 1];
    const tip2 = leaflet2[leaflet2.length - 1];
    
    const valveOpening = Math.sqrt(
      Math.pow(tip1.x - tip2.x, 2) + Math.pow(tip1.y - tip2.y, 2)
    );
    
    const prolapseGap = this.params.prolapseLevel * 2.5;
    const systolicRegurgitantGap = this.params.prolapseLevel * 1.5;
    const effectiveGap = Math.max(valveOpening, prolapseGap);
    
    const phase = this.getCardiacPhase();
    const isSystole = pressureDiff > 0;
    
    const regurgitantArea = isSystole 
      ? systolicRegurgitantGap * this.params.gridSpacing * 0.5 
      : 0;
    const forwardArea = !isSystole 
      ? effectiveGap * this.params.gridSpacing * 0.5 
      : 0;
    
    const regurgitantFlow = isSystole 
      ? Math.abs(pressureDiff) * 0.000002 * regurgitantArea * regurgitantArea 
      : 0;
    const forwardFlow = !isSystole 
      ? Math.abs(pressureDiff) * 0.000005 * forwardArea * forwardArea * this.getMyocardialRelaxationFactor()
      : 0;
    
    this.currentRegurgitantOrificeArea = regurgitantArea;
    if (regurgitantArea > this.peakRegurgitantOrificeArea) {
      this.peakRegurgitantOrificeArea = regurgitantArea;
    }
    this.effectiveOrificeArea = forwardArea;
    
    if (isFinite(regurgitantFlow) && regurgitantFlow > 0) {
      this.regurgitationVolume += regurgitantFlow * this.params.timeStep;
    }
    if (isFinite(forwardFlow) && forwardFlow > 0) {
      this.diastolicFillingVolume += forwardFlow * this.params.timeStep;
    }
    
    return regurgitantFlow * this.params.timeStep;
  }

  computeQuantitativeMetrics() {
    const state = this.getState();
    
    let valveOpening = 0;
    if (this.leaflets.length >= 2) {
      const leaflet1 = this.leaflets[0];
      const leaflet2 = this.leaflets[1];
      const tip1 = leaflet1[leaflet1.length - 1];
      const tip2 = leaflet2[leaflet2.length - 1];
      const dx = tip1.x - tip2.x;
      const dy = tip1.y - tip2.y;
      if (!isNaN(dx) && !isNaN(dy) && isFinite(dx) && isFinite(dy)) {
        valveOpening = Math.sqrt(dx*dx + dy*dy) * this.params.gridSpacing;
      }
    }
    
    const ePeak = this.ePeakVelocity > 0 ? this.ePeakVelocity : this.lastCycleEPeak;
    const aPeak = this.aPeakVelocity > 0 ? this.aPeakVelocity : this.lastCycleAPeak;
    
    return {
      regurgitant_orifice_area: this.peakRegurgitantOrificeArea || 0,
      effective_orifice_area: this.effectiveOrificeArea || 0,
      valve_opening_distance: valveOpening || 0,
      e_peak_velocity: ePeak || 0,
      a_peak_velocity: aPeak || 0,
      e_a_ratio: aPeak > 0 ? ePeak / aPeak : 0,
      regurgitation_volume: this.regurgitationVolume || 0,
      regurgitation_fraction: this.diastolicFillingVolume > 0 
        ? this.regurgitationVolume / (this.regurgitationVolume + this.diastolicFillingVolume)
        : 0,
      myocardial_relaxation_factor: this.getMyocardialRelaxationFactor(),
      heart_rate: this.params.heartRate,
      prolapse_level: this.params.prolapseLevel
    };
  }

  step() {
    const oldPhase = this.phase;

    this.computeElasticForces();

    for (const leaflet of this.leaflets) {
      for (const point of leaflet) {
        this.spreadForceToFluid(point);
      }
    }

    this.injectValveFlow();
    this.updateFluid();
    this.updateLeaflets();
    this.updatePressureField();
    this.updateVorticity();
    this.computeRegurgitation();

    this.time += this.params.timeStep;
    this.phase = this.getCardiacPhase();

    if (this.phase < oldPhase && this.phase < 0.1) {
      this.lastCycleEPeak = this.ePeakVelocity;
      this.lastCycleAPeak = this.aPeakVelocity;
      this.lastCyclePeakROA = this.peakRegurgitantOrificeArea;
      this.ePeakVelocity = this.lastCycleEPeak;
      this.aPeakVelocity = this.lastCycleAPeak;
      this.peakRegurgitantOrificeArea = this.lastCyclePeakROA || 0;
      this.diastolicFillingVolume = 0;
    }
  }

  injectValveFlow() {
    const pressureDiff = this.getPressureDifference();
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const relaxationFactor = this.getMyocardialRelaxationFactor();
    
    const leaflet1 = this.leaflets[0];
    const leaflet2 = this.leaflets[1];
    const tip1 = leaflet1[leaflet1.length - 1];
    const tip2 = leaflet2[leaflet2.length - 1];
    
    const valveOpening = Math.sqrt(
      Math.pow(tip1.x - tip2.x, 2) + Math.pow(tip1.y - tip2.y, 2)
    );
    
    const prolapseRegurgitantGap = this.params.prolapseLevel * 2.5;
    const effectiveOpening = Math.max(valveOpening, prolapseRegurgitantGap);
    
    const phase = this.getCardiacPhase();
    let flowDirection;
    let flowMagnitude;
    
    if (pressureDiff > 0) {
      flowDirection = -1;
      const regurgitantArea = prolapseRegurgitantGap * this.params.gridSpacing;
      flowMagnitude = Math.abs(pressureDiff) * 0.00003 * (regurgitantArea / 0.01);
    } else {
      flowDirection = 1;
      const fillingArea = effectiveOpening * this.params.gridSpacing * 0.5;
      flowMagnitude = Math.abs(pressureDiff) * 0.00005 * (fillingArea / 0.01) * relaxationFactor;
    }
    
    const valveWidth = 8 + this.params.prolapseLevel * 4;
    
    for (let i = Math.max(1, Math.floor(centerX - valveWidth)); 
         i < Math.min(this.params.gridSize - 1, Math.floor(centerX + valveWidth)); i++) {
      for (let j = Math.max(1, Math.floor(centerY - 3)); 
           j < Math.min(this.params.gridSize - 1, Math.floor(centerY + 3)); j++) {
        
        const distToCenterX = Math.abs(i - centerX);
        const lateralWeight = Math.max(0, 1 - distToCenterX / valveWidth);
        const distToTip = Math.sqrt(
          Math.pow(i - (tip1.x + tip2.x)/2, 2) + 
          Math.pow(j - (tip1.y + tip2.y)/2, 2)
        );
        const tipWeight = Math.max(0, 1 - distToTip / (valveWidth * 0.8));
        
        const weight = Math.max(lateralWeight, tipWeight * 0.5);
        
        if (weight > 0) {
          const injectVel = flowMagnitude * flowDirection * weight;
          if (isFinite(injectVel)) {
            this.velocityField[i][j].v += injectVel;
            this.velocityField[i][j].v = Math.max(-5, Math.min(5, this.velocityField[i][j].v));
          }
        }
      }
    }
    
    if (Math.abs(pressureDiff) > 100 && phase > 0.4 && phase < 0.6) {
      const eVelocity = Math.abs(flowMagnitude * flowDirection) * 0.5;
      if (eVelocity > this.ePeakVelocity) {
        this.ePeakVelocity = Math.min(eVelocity, 5);
      }
    }
    
    if (Math.abs(pressureDiff) > 100 && phase > 0.85) {
      const aVelocity = Math.abs(flowMagnitude * flowDirection) * 0.3;
      if (aVelocity > this.aPeakVelocity) {
        this.aPeakVelocity = Math.min(aVelocity, 5);
      }
    }
  }

  getState() {
    return {
      time: this.time,
      phase: this.phase,
      leaflets: this.leaflets.map(l => l.map(p => ({
        x: p.x,
        y: p.y,
        vx: p.vx,
        vy: p.vy,
        fixed: p.fixed
      }))),
      regurgitationVolume: this.regurgitationVolume,
      maxVelocity: this.maxVelocity,
      pressureDiff: this.getPressureDifference()
    };
  }

  getSnapshot() {
    const velocityData = [];
    const pressureData = [];
    const vorticityData = [];
    
    const skip = 4;
    for (let i = 0; i < this.params.gridSize; i += skip) {
      for (let j = 0; j < this.params.gridSize; j += skip) {
        velocityData.push({
          x: i,
          y: j,
          u: this.velocityField[i][j].u,
          v: this.velocityField[i][j].v
        });
        pressureData.push({
          x: i,
          y: j,
          p: this.pressureField[i][j]
        });
        vorticityData.push({
          x: i,
          y: j,
          w: this.vorticityField[i][j]
        });
      }
    }

    const quantitativeMetrics = this.computeQuantitativeMetrics();

    return {
      timestamp: this.time,
      phase: this.phase,
      leaflet_positions: this.leaflets.map(l => l.map(p => ({ x: p.x, y: p.y }))),
      velocity_field: velocityData,
      pressure_field: pressureData,
      vorticity_field: vorticityData,
      quantitative_metrics: quantitativeMetrics
    };
  }

  reset() {
    this.time = 0;
    this.phase = 0;
    this.regurgitationVolume = 0;
    this.maxVelocity = 0;
    this.ePeakVelocity = 0;
    this.aPeakVelocity = 0;
    this.lastCycleEPeak = 0;
    this.lastCycleAPeak = 0;
    this.currentRegurgitantOrificeArea = 0;
    this.peakRegurgitantOrificeArea = 0;
    this.effectiveOrificeArea = 0;
    this.diastolicFillingVolume = 0;
    this.leaflets = this.initLeaflets();
    this.velocityField = this.initVelocityField();
    this.pressureField = this.initPressureField();
    this.forceField = this.initForceField();
    this.vorticityField = this.initVorticityField();
  }

  setPressureDiff(value) {
    this.params.pressureDiff = value;
  }

  setValveStiffness(value) {
    this.params.valveStiffness = value;
  }

  setProlapseLevel(value) {
    this.params.prolapseLevel = value;
    this.leaflets = this.initLeaflets();
  }

  setMyocardialRelaxation(value) {
    this.params.myocardialRelaxation = value;
  }
}
