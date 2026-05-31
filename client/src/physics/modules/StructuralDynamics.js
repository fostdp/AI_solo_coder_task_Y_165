export class StructuralDynamics {
  constructor(params, geometry) {
    this.params = params;
    this.geometry = geometry;
    this.stiffness = params.valveStiffness;
    this.bendingStiffness = params.bendingStiffness || params.valveStiffness * 0.3;
  }

  updateStiffness(stiffness) {
    this.stiffness = stiffness;
    this.bendingStiffness = stiffness * 0.3;
  }

  computeElasticForces(leaflets) {
    for (const leaflet of leaflets) {
      for (let i = 0; i < leaflet.length; i++) {
        if (leaflet[i].fixed) continue;

        let fx = 0;
        let fy = 0;

        if (i > 0) {
          const force = this.computeTensionForce(leaflet[i], leaflet[i-1]);
          fx += force.x;
          fy += force.y;
        }

        if (i < leaflet.length - 1) {
          const force = this.computeTensionForce(leaflet[i], leaflet[i+1]);
          fx += force.x;
          fy += force.y;
        }

        if (i > 0 && i < leaflet.length - 1) {
          const bendingForce = this.computeBendingForce(
            leaflet[i-1], leaflet[i], leaflet[i+1]
          );
          fx += bendingForce.x;
          fy += bendingForce.y;
        }

        leaflet[i].fx = fx;
        leaflet[i].fy = fy;
      }
    }
  }

  computeTensionForce(point, neighbor) {
    const dx = point.x - neighbor.x;
    const dy = point.y - neighbor.y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const restDist = Math.sqrt(
      Math.pow(point.restX - neighbor.restX, 2) +
      Math.pow(point.restY - neighbor.restY, 2)
    );
    const stretch = (dist - restDist) / (restDist || 1);
    
    const forceMag = -this.stiffness * stretch;
    return {
      x: forceMag * dx / (dist || 1),
      y: forceMag * dy / (dist || 1)
    };
  }

  computeBendingForce(prev, curr, next) {
    const cross = (curr.x - prev.x) * (next.y - curr.y) - 
                  (curr.y - prev.y) * (next.x - curr.x);
    const bendAngle = Math.atan2(cross, 1);
    
    return {
      x: -this.bendingStiffness * bendAngle * (next.y - prev.y),
      y: this.bendingStiffness * bendAngle * (next.x - prev.x)
    };
  }

  applyPressureLoading(pressureLoad) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    
    for (const leaflet of this.leaflets || []) {
      for (const point of leaflet) {
        if (point.fixed) continue;
        
        const toCenterX = centerX - point.x;
        const toCenterY = centerY - point.y;
        const distToCenter = Math.sqrt(toCenterX*toCenterX + toCenterY*toCenterY);
        
        if (distToCenter > 5 && distToCenter < 20) {
          const pressureForce = pressureLoad * 0.0001;
          point.fx += pressureForce * toCenterX / (distToCenter || 1);
          point.fy += pressureForce * toCenterY / (distToCenter || 1);
        }
      }
    }
  }

  integrateMotion(leaflets, dt) {
    const centerX = this.params.gridSize / 2;
    const centerY = this.params.gridSize / 2;
    const maxDist = 35;
    const minDist = 5;

    for (const leaflet of leaflets) {
      for (const point of leaflet) {
        if (point.fixed) continue;

        point.vx = isNaN(point.vx) ? 0 : point.vx;
        point.vy = isNaN(point.vy) ? 0 : point.vy;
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
  }

  resolveCollisions(leaflets) {
    if (leaflets.length < 2) return;
    
    const leaflet1 = leaflets[0];
    const leaflet2 = leaflets[1];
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
}
