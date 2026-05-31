export class FluidDynamics {
  constructor(params) {
    this.params = params;
    this.maxVelocity = 0;
    this.velocityField = this.initField({ u: 0, v: 0 });
    this.pressureField = this.initField(0);
    this.vorticityField = this.initField(0);
  }

  initField(value) {
    const field = [];
    for (let i = 0; i < this.params.gridSize; i++) {
      field[i] = [];
      for (let j = 0; j < this.params.gridSize; j++) {
        field[i][j] = typeof value === 'object' ? { ...value } : value;
      }
    }
    return field;
  }

  reset() {
    this.maxVelocity = 0;
    this.velocityField = this.initField({ u: 0, v: 0 });
    this.pressureField = this.initField(0);
    this.vorticityField = this.initField(0);
  }

  advection(velocityField) {
    const dt = this.params.timeStep;
    const h = this.params.gridSpacing;
    const newVelocities = this.initField({ u: 0, v: 0 });

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const v = velocityField[i][j];
        
        const du_dx = (velocityField[i+1][j].u - velocityField[i-1][j].u) / (2*h);
        const du_dy = (velocityField[i][j+1].u - velocityField[i][j-1].u) / (2*h);
        const dv_dx = (velocityField[i+1][j].v - velocityField[i-1][j].v) / (2*h);
        const dv_dy = (velocityField[i][j+1].v - velocityField[i][j-1].v) / (2*h);

        newVelocities[i][j].u = v.u - dt * (v.u*du_dx + v.v*du_dy);
        newVelocities[i][j].v = v.v - dt * (v.u*dv_dx + v.v*dv_dy);
      }
    }

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        velocityField[i][j].u = newVelocities[i][j].u;
        velocityField[i][j].v = newVelocities[i][j].v;
      }
    }
  }

  diffusion(velocityField) {
    const dt = this.params.timeStep;
    const h = this.params.gridSpacing;
    const nu = this.params.viscosity;
    const damping = 0.98;

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const v = velocityField[i][j];
        
        const lap_u = (velocityField[i+1][j].u + velocityField[i-1][j].u +
                       velocityField[i][j+1].u + velocityField[i][j-1].u - 4*v.u) / (h*h);
        const lap_v = (velocityField[i+1][j].v + velocityField[i-1][j].v +
                       velocityField[i][j+1].v + velocityField[i][j-1].v - 4*v.v) / (h*h);

        velocityField[i][j].u = (v.u + dt * nu * lap_u) * damping;
        velocityField[i][j].v = (v.v + dt * nu * lap_v) * damping;

        const speed = Math.sqrt(v.u*v.u + v.v*v.v);
        if (speed > this.maxVelocity) {
          this.maxVelocity = Math.min(speed, 5.0);
        }
      }
    }
  }

  applyBodyForces(velocityField, forceField, pressureLoad) {
    const dt = this.params.timeStep;
    const rho = this.params.density;
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const maxVel = 5.0;

    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const f = forceField[i][j];
        const v = velocityField[i][j];

        const dp_dx = pressureLoad * (i - centerX) / (this.params.gridSize * 0.5);
        const dp_dy = pressureLoad * (j - centerY) / (this.params.gridSize * 0.5);

        let newU = v.u + dt * (f.fx/rho - dp_dx/rho);
        let newV = v.v + dt * (f.fy/rho - dp_dy/rho);

        const speed = Math.sqrt(newU*newU + newV*newV);
        if (speed > maxVel) {
          newU = newU / speed * maxVel;
          newV = newV / speed * maxVel;
        }

        velocityField[i][j].u = isFinite(newU) ? newU : 0;
        velocityField[i][j].v = isFinite(newV) ? newV : 0;
      }
    }
  }

  enforceIncompressibility(velocityField) {
    const h = this.params.gridSpacing;
    const iterations = 10;

    for (let iter = 0; iter < iterations; iter++) {
      for (let i = 1; i < this.params.gridSize - 1; i++) {
        for (let j = 1; j < this.params.gridSize - 1; j++) {
          const div = (velocityField[i+1][j].u - velocityField[i-1][j].u +
                       velocityField[i][j+1].v - velocityField[i][j-1].v) / (2*h);
          
          const correction = div * 0.5;
          velocityField[i][j].u -= correction * h;
          velocityField[i+1][j].u += correction * h;
          velocityField[i][j].v -= correction * h;
          velocityField[i][j+1].v += correction * h;
        }
      }
    }
  }

  applyBoundaryConditions(velocityField) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const wallRadius = this.params.gridSize * 0.45;

    for (let i = 0; i < this.params.gridSize; i++) {
      for (let j = 0; j < this.params.gridSize; j++) {
        const distToCenter = Math.sqrt(
          Math.pow(i - centerX, 2) + Math.pow(j - centerY, 2)
        );
        
        if (distToCenter > wallRadius) {
          const damping = Math.exp(-(distToCenter - wallRadius) * 0.5);
          velocityField[i][j].u *= damping;
          velocityField[i][j].v *= damping;
        }

        if (i === 0 || i === this.params.gridSize - 1 || 
            j === 0 || j === this.params.gridSize - 1) {
          velocityField[i][j].u *= 0.5;
          velocityField[i][j].v *= 0.5;
        }
      }
    }
  }

  updatePressureField(pressureField, pressureLoad) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const maxR = this.params.gridSize * 0.5;

    for (let i = 0; i < this.params.gridSize; i++) {
      for (let j = 0; j < this.params.gridSize; j++) {
        const r = Math.sqrt(Math.pow(i - centerX, 2) + Math.pow(j - centerY, 2));
        const radialFactor = Math.max(0, 1 - r / maxR);
        pressureField[i][j] = pressureLoad * radialFactor * radialFactor;
      }
    }
  }

  updateVorticity(vorticityField, velocityField) {
    const h = this.params.gridSpacing;
    
    for (let i = 1; i < this.params.gridSize - 1; i++) {
      for (let j = 1; j < this.params.gridSize - 1; j++) {
        const dv_dx = (velocityField[i+1][j].v - velocityField[i-1][j].v) / (2*h);
        const du_dy = (velocityField[i][j+1].u - velocityField[i][j-1].u) / (2*h);
        vorticityField[i][j] = dv_dx - du_dy;
      }
    }
  }
}
