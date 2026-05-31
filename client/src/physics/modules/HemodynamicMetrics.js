export class HemodynamicMetrics {
  constructor(params, geometry) {
    this.params = params;
    this.geometry = geometry;
    this.reset();
  }

  reset() {
    this.regurgitationVolume = 0;
    this.ePeakVelocity = 0;
    this.aPeakVelocity = 0;
    this.lastCycleEPeak = 0;
    this.lastCycleAPeak = 0;
    this.currentRegurgitantOrificeArea = 0;
    this.peakRegurgitantOrificeArea = 0;
    this.effectiveOrificeArea = 0;
    this.diastolicFillingVolume = 0;
    this.cycleStartTime = 0;
    this.cycleEpeak = 0;
    this.cycleApeak = 0;
  }

  resetCycleCounters() {
    this.lastCycleEPeak = this.ePeakVelocity;
    this.lastCycleAPeak = this.aPeakVelocity;
    this.ePeakVelocity = 0;
    this.aPeakVelocity = 0;
    this.peakRegurgitantOrificeArea = 0;
    this.diastolicFillingVolume = 0;
  }

  getCycleMetrics() {
    return {
      ePeak: this.lastCycleEPeak,
      aPeak: this.lastCycleAPeak,
      eaRatio: this.lastCycleAPeak > 0 ? this.lastCycleEPeak / this.lastCycleAPeak : 0,
      regurgitationVolume: this.regurgitationVolume
    };
  }

  computeRegurgitation(leaflets, pressureLoad, prolapseLevel) {
    if (leaflets.length < 2) return 0;

    const tip1 = leaflets[0][leaflets[0].length - 1];
    const tip2 = leaflets[1][leaflets[1].length - 1];
    
    const valveOpening = Math.sqrt(
      Math.pow(tip1.x - tip2.x, 2) + Math.pow(tip1.y - tip2.y, 2)
    );
    
    const prolapseGap = prolapseLevel * 2.5;
    const systolicRegurgitantGap = prolapseLevel * 1.5;
    const effectiveGap = Math.max(valveOpening, prolapseGap);
    
    const isSystole = pressureLoad > 0;
    
    const regurgitantArea = isSystole 
      ? systolicRegurgitantGap * this.params.gridSpacing * 0.5 
      : 0;
    const forwardArea = !isSystole 
      ? effectiveGap * this.params.gridSpacing * 0.5 
      : 0;
    
    const regurgitantFlow = isSystole 
      ? Math.abs(pressureLoad) * 0.000002 * regurgitantArea * regurgitantArea 
      : 0;
    const forwardFlow = !isSystole 
      ? Math.abs(pressureLoad) * 0.000005 * forwardArea * forwardArea 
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

  trackPeakVelocities(velocityField, phase) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const valveRadius = 15;
    const angleStep = 0.1;
    
    let maxSpeed = 0;
    
    for (let angle = 0; angle < Math.PI * 2; angle += angleStep) {
      const x = centerX + valveRadius * Math.cos(angle);
      const y = centerY + valveRadius * Math.sin(angle);
      const vel = this.interpolateVelocity(x, y, velocityField);
      const speed = Math.sqrt(vel.u * vel.u + vel.v * vel.v);
      
      if (speed > maxSpeed && isFinite(speed)) {
        maxSpeed = speed;
      }
    }
    
    if (phase > 0.4 && phase < 0.6 && maxSpeed > this.ePeakVelocity) {
      this.ePeakVelocity = Math.min(maxSpeed, 5);
    }
    if (phase > 0.85 && maxSpeed > this.aPeakVelocity) {
      this.aPeakVelocity = Math.min(maxSpeed, 5);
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

  computeValveOpening(leaflets) {
    if (leaflets.length < 2) return 0;
    
    const tip1 = leaflets[0][leaflets[0].length - 1];
    const tip2 = leaflets[1][leaflets[1].length - 1];
    const dx = tip1.x - tip2.x;
    const dy = tip1.y - tip2.y;
    
    if (!isNaN(dx) && !isNaN(dy) && isFinite(dx) && isFinite(dy)) {
      return Math.sqrt(dx*dx + dy*dy) * this.params.gridSpacing;
    }
    return 0;
  }

  computeRegurgitantFraction() {
    if (this.diastolicFillingVolume > 0) {
      return this.regurgitationVolume / (this.regurgitationVolume + this.diastolicFillingVolume);
    }
    return 0;
  }

  computeStrokeVolume() {
    return this.diastolicFillingVolume - this.regurgitationVolume;
  }

  computeCardiacOutput(heartRate) {
    return this.computeStrokeVolume() * heartRate;
  }

  computeAllMetrics(leaflets, phase, heartRate, prolapseLevel) {
    const ePeak = this.ePeakVelocity > 0 ? this.ePeakVelocity : this.lastCycleEPeak;
    const aPeak = this.aPeakVelocity > 0 ? this.aPeakVelocity : this.lastCycleAPeak;
    const valveOpening = this.computeValveOpening(leaflets);
    
    return {
      regurgitant_orifice_area: this.peakRegurgitantOrificeArea || 0,
      effective_orifice_area: this.effectiveOrificeArea || 0,
      valve_opening_distance: valveOpening || 0,
      e_peak_velocity: ePeak || 0,
      a_peak_velocity: aPeak || 0,
      e_a_ratio: aPeak > 0 ? ePeak / aPeak : 0,
      regurgitation_volume: this.regurgitationVolume || 0,
      regurgitation_fraction: this.computeRegurgitantFraction(),
      stroke_volume: this.computeStrokeVolume(),
      cardiac_output: this.computeCardiacOutput(heartRate),
      myocardial_relaxation_factor: this.getRelaxationFactor(phase, heartRate),
      heart_rate: heartRate,
      prolapse_level: prolapseLevel
    };
  }

  getRelaxationFactor(phase, heartRate) {
    let rateDependentFactor = 1.0;
    
    if (heartRate > 100) {
      const rateRatio = (heartRate - 100) / 80;
      rateDependentFactor = Math.max(0.55, 1.0 - rateRatio * 0.45);
    }
    
    return rateDependentFactor * this.params.myocardialRelaxation;
  }

  classifyRegurgitationSeverity() {
    const fraction = this.computeRegurgitantFraction();
    
    if (fraction < 0.2) {
      return { severity: 'mild', fraction, description: '轻度返流' };
    } else if (fraction < 0.4) {
      return { severity: 'moderate', fraction, description: '中度返流' };
    } else {
      return { severity: 'severe', fraction, description: '重度返流' };
    }
  }

  classifyDiastolicFunction() {
    const eaRatio = this.ePeakVelocity > 0 && this.aPeakVelocity > 0 
      ? this.ePeakVelocity / this.aPeakVelocity 
      : 0;
    
    if (eaRatio < 0.8) {
      return { pattern: 'impaired', eaRatio, description: '舒张功能受损' };
    } else if (eaRatio > 2.0) {
      return { pattern: 'restrictive', eaRatio, description: '限制性充盈' };
    } else {
      return { pattern: 'normal', eaRatio, description: '正常舒张功能' };
    }
  }
}
