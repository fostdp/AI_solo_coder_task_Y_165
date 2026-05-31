export class ImmersedBoundaryMethod {
  constructor(params, geometry) {
    this.params = params;
    this.geometry = geometry;
    this.forceField = this.initForceField();
    this.interpolatedVelocities = [];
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

  reset() {
    this.forceField = this.initForceField();
    return this.forceField;
  }

  spreadForcesToFluid(leaflets, forceField) {
    for (const leaflet of leaflets) {
      for (const point of leaflet) {
        this.spreadPointForce(point, forceField);
      }
    }
  }

  spreadPointForce(leafletPoint, forceField) {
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
          
          forceField[ii][jj].fx += leafletPoint.fx * weight * 0.1;
          forceField[ii][jj].fy += leafletPoint.fy * weight * 0.1;
        }
      }
    }
  }

  injectValveFlow(leaflets, velocityField, pressureLoad, relaxationFactor) {
    if (leaflets.length < 2) return;

    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    
    const tip1 = leaflets[0][leaflets[0].length - 1];
    const tip2 = leaflets[1][leaflets[1].length - 1];
    
    const valveOpening = Math.sqrt(
      Math.pow(tip1.x - tip2.x, 2) + Math.pow(tip1.y - tip2.y, 2)
    );
    
    const prolapseRegurgitantGap = this.params.prolapseLevel * 2.5;
    const effectiveOpening = Math.max(valveOpening, prolapseRegurgitantGap);
    
    const phase = this.getPhase();
    let flowDirection;
    let flowMagnitude;
    
    if (pressureLoad > 0) {
      flowDirection = -1;
      const regurgitantArea = prolapseRegurgitantGap * this.params.gridSpacing;
      flowMagnitude = Math.abs(pressureLoad) * 0.00003 * (regurgitantArea / 0.01);
    } else {
      flowDirection = 1;
      const fillingArea = effectiveOpening * this.params.gridSpacing * 0.5;
      flowMagnitude = Math.abs(pressureLoad) * 0.00005 * (fillingArea / 0.01) * relaxationFactor;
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
            velocityField[i][j].v += injectVel;
            velocityField[i][j].v = Math.max(-5, Math.min(5, velocityField[i][j].v));
          }
        }
      }
    }
  }

  interpolateFluidVelocity(leaflets, velocityField) {
    this.interpolatedVelocities = [];
    
    for (const leaflet of leaflets) {
      const leafletVels = [];
      for (const point of leaflet) {
        const vel = this.interpolateVelocity(point.x, point.y, velocityField);
        leafletVels.push(vel);
        
        const dragCoeff = 0.5;
        point.vx += dragCoeff * (vel.u - point.vx) * this.params.timeStep;
        point.vy += dragCoeff * (vel.v - point.vy) * this.params.timeStep;
      }
      this.interpolatedVelocities.push(leafletVels);
    }
  }

  interpolateVelocity(x, y, velocityField) {
    if (isNaN(x) || isNaN(y)) {
      return { u: 0, v: 0 };
    }
    
    const i = Math.floor(x);
    const j = Math.floor(y);
    const di = Math.max(0, Math.min(1, x - i));
    const dj = Math.max(0, Math.min(1, y - j));

    const i1 = Math.max(0, Math.min(this.params.gridSize - 2, i));
    const j1 = Math.max(0, Math.min(this.params.gridSize - 2, j));

    const v00 = velocityField[i1]?.[j1] || { u: 0, v: 0 };
    const v10 = velocityField[i1 + 1]?.[j1] || { u: 0, v: 0 };
    const v01 = velocityField[i1]?.[j1 + 1] || { u: 0, v: 0 };
    const v11 = velocityField[i1 + 1]?.[j1 + 1] || { u: 0, v: 0 };

    return {
      u: (1-di)*(1-dj)*v00.u + di*(1-dj)*v10.u + (1-di)*dj*v01.u + di*dj*v11.u,
      v: (1-di)*(1-dj)*v00.v + di*(1-dj)*v10.v + (1-di)*dj*v01.v + di*dj*v11.v
    };
  }

  getPhase() {
    const cycleDuration = 60 / this.params.heartRate;
    return (this.params.time || 0 % cycleDuration) / cycleDuration;
  }
}
