export class ValveGeometry {
  constructor(params) {
    this.params = params;
    this.leaflets = this.initLeaflets(params.prolapseLevel);
  }

  initLeaflets(prolapseLevel = 0) {
    const leafletCount = 2;
    const leaflets = [];
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const baseValveRadius = 12;
    const prolapseExtension = prolapseLevel * 2;
    const valveRadius = baseValveRadius + prolapseExtension;

    for (let i = 0; i < leafletCount; i++) {
      const baseAngle = i === 0 ? Math.PI : 0;
      const points = [];
      const pointCount = 15;

      for (let j = 0; j < pointCount; j++) {
        const t = j / (pointCount - 1);
        const r = valveRadius * (1 - t * 0.3);
        const openingAngle = 0.4 * (1 - t);
        const prolapseCurve = prolapseLevel * t * t * 0.12;
        const prolapseGap = prolapseLevel * t * 0.25;
        
        let leafletAngle;
        if (i === 0) {
          leafletAngle = baseAngle + openingAngle - prolapseCurve + prolapseGap;
        } else {
          leafletAngle = baseAngle - openingAngle + prolapseCurve - prolapseGap;
        }
        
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

  updateProlapse(prolapseLevel) {
    this.leaflets = this.initLeaflets(prolapseLevel);
  }

  updateDeformation(leaflets, prolapseLevel) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    
    for (let i = 0; i < leaflets.length; i++) {
      for (let j = 0; j < leaflets[i].length; j++) {
        const point = leaflets[i][j];
        const dx = point.x - centerX;
        const dy = point.y - centerY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        const baseDist = point.naturalLength;
        
        const stretch = (dist - baseDist) / baseDist;
        point.stretch = stretch;
        
        if (j > 0 && j < leaflets[i].length - 1) {
          const prev = leaflets[i][j-1];
          const next = leaflets[i][j+1];
          const cross = (point.x - prev.x) * (next.y - point.y) - 
                        (point.y - prev.y) * (next.x - point.x);
          point.bendingAngle = Math.atan2(cross, 1);
        }
      }
    }
  }

  getValveOpening(leaflets) {
    const tip1 = leaflets[0][leaflets[0].length - 1];
    const tip2 = leaflets[1][leaflets[1].length - 1];
    return Math.sqrt(
      Math.pow(tip1.x - tip2.x, 2) + Math.pow(tip1.y - tip2.y, 2)
    );
  }

  getLeafletLength(leaflet) {
    let length = 0;
    for (let j = 1; j < leaflet.length; j++) {
      const dx = leaflet[j].x - leaflet[j-1].x;
      const dy = leaflet[j].y - leaflet[j-1].y;
      length += Math.sqrt(dx*dx + dy*dy);
    }
    return length;
  }
}
