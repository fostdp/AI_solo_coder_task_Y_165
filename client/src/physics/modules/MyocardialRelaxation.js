export class MyocardialRelaxation {
  constructor(params) {
    this.params = params;
    this.baseRelaxation = params.myocardialRelaxation || 1.0;
    this.relaxationHistory = [];
  }

  updateBaseRelaxation(value) {
    this.baseRelaxation = value;
  }

  getRelaxationFactor(phase, heartRate) {
    let rateDependentFactor = 1.0;
    
    if (heartRate > 100) {
      const rateRatio = (heartRate - 100) / 80;
      rateDependentFactor = Math.max(0.55, 1.0 - rateRatio * 0.45);
    }

    const phaseDependentFactor = this.getPhaseDependentRelaxation(phase);
    
    return rateDependentFactor * phaseDependentFactor * this.baseRelaxation;
  }

  getPhaseDependentRelaxation(phase) {
    const heartRate = this.params.heartRate;
    const systolicDuration = Math.max(0.15, 0.2 - (heartRate - 60) * 0.0005);
    
    if (phase < systolicDuration) {
      return 1.0;
    } else if (phase < systolicDuration + 0.05) {
      const isovolumicPhase = (phase - systolicDuration) / 0.05;
      return 1.0 + isovolumicPhase * 0.2;
    } else {
      const diastolicPhase = phase - systolicDuration - 0.05;
      if (diastolicPhase < 0.2) {
        return 1.2 + diastolicPhase * 1.5;
      } else if (diastolicPhase < 0.5) {
        return 1.5 - (diastolicPhase - 0.2) * 1.0;
      } else {
        return 1.2;
      }
    }
  }

  getPressureLoading(phase) {
    const heartRate = this.params.heartRate;
    const relaxationFactor = this.getRelaxationFactor(phase, heartRate);
    
    let phaseFactor;
    const systolicDuration = Math.max(0.15, 0.2 - (heartRate - 60) * 0.0005);
    const diastolicDuration = 1 - systolicDuration;
    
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

  getTimeConstant(heartRate) {
    const baseTau = 40;
    if (heartRate <= 100) {
      return baseTau;
    }
    const rateEffect = Math.max(15, (heartRate - 100) * 0.3);
    return baseTau - rateEffect;
  }

  getActiveRelaxationVelocity(phase, heartRate) {
    const tau = this.getTimeConstant(heartRate);
    const relaxationFactor = this.getRelaxationFactor(phase, heartRate);
    
    if (phase < 0.3) {
      return 0;
    }
    
    const t = (phase - 0.3) * 1000;
    return -Math.exp(-t / tau) * relaxationFactor * 0.5;
  }

  getDiastolicFillingRate(phase, heartRate) {
    const relaxationFactor = this.getRelaxationFactor(phase, heartRate);
    const heartRateFactor = Math.min(1.0, 60 / heartRate);
    
    return relaxationFactor * heartRateFactor;
  }

  getFillingPressureGradient(phase, heartRate) {
    const relaxationFactor = this.getRelaxationFactor(phase, heartRate);
    
    if (phase < 0.35) {
      return 0;
    }
    
    const diastolicTime = (phase - 0.35) / 0.3;
    let fillingFactor;
    
    if (diastolicTime < 0.15) {
      fillingFactor = Math.sin(diastolicTime * Math.PI / 0.15) * 0.6;
    } else if (diastolicTime < 0.4) {
      fillingFactor = 0.6 * Math.exp(-(diastolicTime - 0.15) / 0.2);
    } else if (diastolicTime < 0.7) {
      fillingFactor = 0.15;
    } else {
      fillingFactor = 0.15 * Math.sin((diastolicTime - 0.7) * Math.PI / 0.3);
    }
    
    return fillingFactor * relaxationFactor * this.params.pressureDiff;
  }

  getCardiacCyclePhases(heartRate) {
    const cycleDuration = 60 / heartRate;
    const systolicDuration = Math.max(0.15, 0.2 - (heartRate - 60) * 0.0005);
    
    return {
      atrialContraction: { start: 0.85, end: 1.0 },
      isovolumicContraction: { start: 0.0, end: 0.05 },
      ejection: { start: 0.05, end: systolicDuration },
      isovolumicRelaxation: { start: systolicDuration, end: systolicDuration + 0.05 },
      rapidFilling: { start: systolicDuration + 0.05, end: systolicDuration + 0.25 },
      slowFilling: { start: systolicDuration + 0.25, end: 0.85 }
    };
  }

  recordRelaxationData(phase, heartRate) {
    this.relaxationHistory.push({
      time: this.params.time || 0,
      phase,
      heartRate,
      relaxationFactor: this.getRelaxationFactor(phase, heartRate),
      pressureLoading: this.getPressureLoading(phase)
    });
    
    if (this.relaxationHistory.length > 100) {
      this.relaxationHistory.shift();
    }
  }

  getRelaxationTrend() {
    if (this.relaxationHistory.length < 2) return null;
    
    const recent = this.relaxationHistory.slice(-10);
    const avg = recent.reduce((sum, r) => sum + r.relaxationFactor, 0) / recent.length;
    
    return {
      average: avg,
      min: Math.min(...recent.map(r => r.relaxationFactor)),
      max: Math.max(...recent.map(r => r.relaxationFactor))
    };
  }
}
