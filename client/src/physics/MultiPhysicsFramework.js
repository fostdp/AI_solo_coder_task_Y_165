import { FluidDynamics } from './modules/FluidDynamics.js';
import { StructuralDynamics } from './modules/StructuralDynamics.js';
import { ImmersedBoundaryMethod } from './modules/ImmersedBoundaryMethod.js';
import { MyocardialRelaxation } from './modules/MyocardialRelaxation.js';
import { ValveGeometry } from './modules/ValveGeometry.js';
import { HemodynamicMetrics } from './modules/HemodynamicMetrics.js';

export class MultiPhysicsFramework {
  constructor(params = {}) {
    this.params = {
      gridSize: 100,
      gridSpacing: 0.002,
      timeStep: 0.0005,
      density: 1060,
      viscosity: 0.004,
      pressureDiff: 8000,
      valveStiffness: 50000,
      bendingStiffness: 15000,
      heartRate: 75,
      prolapseLevel: 0,
      myocardialRelaxation: 1.0,
      couplingStrength: 1.0,
      ...params
    };

    this.time = 0;
    this.phase = 0;
    this.previousPhase = 0;

    this.geometry = new ValveGeometry(this.params);
    this.structure = new StructuralDynamics(this.params, this.geometry);
    this.fluid = new FluidDynamics(this.params);
    this.ibm = new ImmersedBoundaryMethod(this.params, this.geometry);
    this.relaxation = new MyocardialRelaxation(this.params);
    this.metrics = new HemodynamicMetrics(this.params, this.geometry);

    this.leaflets = this.geometry.leaflets;
    this.velocityField = this.fluid.velocityField;
    this.pressureField = this.fluid.pressureField;
    this.forceField = this.ibm.forceField;
    this.vorticityField = this.fluid.vorticityField;
    this.particles = [];

    this.cycleCount = 0;
    this.lastCycleMetrics = null;
    this.cycleSnapshots = [];
  }

  step() {
    this.previousPhase = this.phase;

    const relaxationFactor = this.relaxation.getRelaxationFactor(this.phase, this.params.heartRate);
    const pressureLoad = this.relaxation.getPressureLoading(this.phase);

    this.structure.computeElasticForces(this.leaflets);
    this.structure.applyPressureLoading(pressureLoad);

    this.ibm.spreadForcesToFluid(this.leaflets, this.forceField);
    this.ibm.injectValveFlow(this.leaflets, this.velocityField, pressureLoad, relaxationFactor);

    this.fluid.advection(this.velocityField);
    this.fluid.diffusion(this.velocityField);
    this.fluid.applyBodyForces(this.velocityField, this.forceField, pressureLoad);
    this.fluid.enforceIncompressibility(this.velocityField);
    this.fluid.applyBoundaryConditions(this.velocityField);

    this.ibm.interpolateFluidVelocity(this.leaflets, this.velocityField);
    this.structure.integrateMotion(this.leaflets, this.params.timeStep);
    this.structure.resolveCollisions(this.leaflets);

    this.geometry.updateDeformation(this.leaflets, this.params.prolapseLevel);

    this.fluid.updatePressureField(this.pressureField, pressureLoad);
    this.fluid.updateVorticity(this.vorticityField, this.velocityField);

    const regurgitation = this.metrics.computeRegurgitation(
      this.leaflets, pressureLoad, this.params.prolapseLevel
    );
    this.metrics.trackPeakVelocities(this.velocityField, this.phase);

    this.time += this.params.timeStep;
    this.phase = this.getCardiacPhase();

    if (this.phase < this.previousPhase && this.phase < 0.1) {
      this.handleCycleReset();
    }

    return {
      time: this.time,
      phase: this.phase,
      regurgitation,
      relaxationFactor,
      pressureLoad
    };
  }

  handleCycleReset() {
    this.cycleCount++;
    this.lastCycleMetrics = this.metrics.getCycleMetrics();
    this.cycleSnapshots.push({
      cycle: this.cycleCount,
      metrics: { ...this.lastCycleMetrics },
      timestamp: this.time
    });
    if (this.cycleSnapshots.length > 10) {
      this.cycleSnapshots.shift();
    }
    this.metrics.resetCycleCounters();
  }

  getCardiacPhase() {
    const cycleDuration = 60 / this.params.heartRate;
    return (this.time % cycleDuration) / cycleDuration;
  }

  getState() {
    return {
      time: this.time,
      phase: this.phase,
      cycleCount: this.cycleCount,
      leaflets: this.leaflets.map(l => l.map(p => ({
        x: p.x, y: p.y, vx: p.vx, vy: p.vy, fixed: p.fixed
      }))),
      regurgitationVolume: this.metrics.regurgitationVolume,
      maxVelocity: this.fluid.maxVelocity,
      ePeakVelocity: this.metrics.ePeakVelocity,
      aPeakVelocity: this.metrics.aPeakVelocity,
      lastCycleEPeak: this.metrics.lastCycleEPeak,
      lastCycleAPeak: this.metrics.lastCycleAPeak
    };
  }

  getQuantitativeMetrics() {
    return this.metrics.computeAllMetrics(
      this.leaflets, this.phase, this.params.heartRate, this.params.prolapseLevel
    );
  }

  getSnapshot() {
    const skip = 4;
    const velocityData = [];
    const pressureData = [];
    const vorticityData = [];

    for (let i = 0; i < this.params.gridSize; i += skip) {
      for (let j = 0; j < this.params.gridSize; j += skip) {
        velocityData.push({
          x: i, y: j,
          u: this.velocityField[i][j].u,
          v: this.velocityField[i][j].v
        });
        pressureData.push({
          x: i, y: j,
          p: this.pressureField[i][j]
        });
        vorticityData.push({
          x: i, y: j,
          w: this.vorticityField[i][j]
        });
      }
    }

    return {
      timestamp: this.time,
      phase: this.phase,
      cycleCount: this.cycleCount,
      leaflet_positions: this.leaflets.map(l => l.map(p => ({ x: p.x, y: p.y }))),
      velocity_field: velocityData,
      pressure_field: pressureData,
      vorticity_field: vorticityData,
      quantitative_metrics: this.getQuantitativeMetrics()
    };
  }

  reset() {
    this.time = 0;
    this.phase = 0;
    this.cycleCount = 0;
    this.cycleSnapshots = [];
    this.lastCycleMetrics = null;

    this.geometry.initLeaflets(this.params.prolapseLevel);
    this.leaflets = this.geometry.leaflets;

    this.fluid.reset();
    this.velocityField = this.fluid.velocityField;
    this.pressureField = this.fluid.pressureField;
    this.forceField = this.ibm.reset();
    this.vorticityField = this.fluid.vorticityField;

    this.metrics.reset();
  }

  setPressureDiff(value) {
    this.params.pressureDiff = value;
  }

  setValveStiffness(value) {
    this.params.valveStiffness = value;
    this.structure.updateStiffness(value);
  }

  setProlapseLevel(value) {
    this.params.prolapseLevel = value;
    this.geometry.updateProlapse(value);
    this.leaflets = this.geometry.leaflets;
  }

  setMyocardialRelaxation(value) {
    this.params.myocardialRelaxation = value;
    this.relaxation.updateBaseRelaxation(value);
  }
}
