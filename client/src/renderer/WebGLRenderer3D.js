import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class WebGLRenderer3D {
  constructor(container, engine) {
    this.container = container;
    this.engine = engine;
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.controls = null;
    this.clock = new THREE.Clock();
    
    this.heartMesh = null;
    this.valveMeshes = [];
    this.bloodParticles = null;
    this.velocityTexture = null;
    
    this.animationId = null;
    this.isRunning = false;
    
    this.particleCount = 5000;
    this.particlePositions = null;
    this.particleVelocities = null;
    
    this.init();
  }

  init() {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a0a1a);
    this.scene.fog = new THREE.Fog(0x0a0a1a, 50, 200);

    this.camera = new THREE.PerspectiveCamera(60, width / height, 0.1, 1000);
    this.camera.position.set(0, 10, 40);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.maxPolarAngle = Math.PI / 2 + 0.3;
    this.controls.minDistance = 15;
    this.controls.maxDistance = 80;

    this.setupLighting();
    this.createHeartModel();
    this.createValveModel();
    this.createBloodParticles();
    this.createBoundingBox();

    window.addEventListener('resize', () => this.onResize());
    
    this.animate();
  }

  setupLighting() {
    const ambientLight = new THREE.AmbientLight(0x404060, 0.4);
    this.scene.add(ambientLight);

    const mainLight = new THREE.DirectionalLight(0xffffff, 1.0);
    mainLight.position.set(20, 30, 20);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.width = 2048;
    mainLight.shadow.mapSize.height = 2048;
    this.scene.add(mainLight);

    const fillLight = new THREE.DirectionalLight(0x6666ff, 0.3);
    fillLight.position.set(-20, 10, -20);
    this.scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xff6666, 0.2);
    rimLight.position.set(0, -10, -20);
    this.scene.add(rimLight);

    const pointLight = new THREE.PointLight(0xff0000, 0.5, 50);
    pointLight.position.set(0, 0, 0);
    this.scene.add(pointLight);
  }

  createHeartModel() {
    const heartGroup = new THREE.Group();

    const ventricleShape = new THREE.Shape();
    ventricleShape.moveTo(0, 0);
    ventricleShape.bezierCurveTo(8, 2, 12, 8, 10, 18);
    ventricleShape.bezierCurveTo(8, 25, 5, 28, 0, 30);
    ventricleShape.bezierCurveTo(-5, 28, -8, 25, -10, 18);
    ventricleShape.bezierCurveTo(-12, 8, -8, 2, 0, 0);

    const ventricleExtrudeSettings = {
      steps: 32,
      depth: 4,
      bevelEnabled: true,
      bevelThickness: 2,
      bevelSize: 2,
      bevelSegments: 8
    };

    const ventricleGeometry = new THREE.ExtrudeGeometry(ventricleShape, ventricleExtrudeSettings);
    ventricleGeometry.center();
    ventricleGeometry.rotateX(Math.PI / 2);
    ventricleGeometry.scale(1, 0.8, 0.8);

    const ventricleMaterial = new THREE.MeshStandardMaterial({
      color: 0x8b0000,
      roughness: 0.7,
      metalness: 0.1,
      transparent: true,
      opacity: 0.9
    });

    const ventricle = new THREE.Mesh(ventricleGeometry, ventricleMaterial);
    ventricle.position.y = -5;
    ventricle.castShadow = true;
    ventricle.receiveShadow = true;
    heartGroup.add(ventricle);

    const atriumGeometry = new THREE.SphereGeometry(7, 32, 32, 0, Math.PI * 2, 0, Math.PI / 2);
    const atriumMaterial = new THREE.MeshStandardMaterial({
      color: 0xaa0000,
      roughness: 0.6,
      metalness: 0.15
    });
    const atrium = new THREE.Mesh(atriumGeometry, atriumMaterial);
    atrium.scale.set(1.2, 0.6, 1.2);
    atrium.position.y = 8;
    atrium.castShadow = true;
    heartGroup.add(atrium);

    const aortaGeometry = new THREE.CylinderGeometry(2, 3, 15, 32);
    const aortaMaterial = new THREE.MeshStandardMaterial({
      color: 0x660000,
      roughness: 0.8,
      metalness: 0.1
    });
    const aorta = new THREE.Mesh(aortaGeometry, aortaMaterial);
    aorta.position.set(0, 18, 0);
    aorta.castShadow = true;
    heartGroup.add(aorta);

    this.heartMesh = heartGroup;
    this.scene.add(heartGroup);
  }

  createValveModel() {
    const valveGroup = new THREE.Group();

    for (let i = 0; i < 2; i++) {
      const leafletGeometry = new THREE.PlaneGeometry(8, 12, 8, 4);
      const leafletMaterial = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.3,
        metalness: 0.5,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8
      });

      const leaflet = new THREE.Mesh(leafletGeometry, leafletMaterial);
      leaflet.rotation.y = i === 0 ? -Math.PI / 6 : Math.PI / 6;
      leaflet.position.x = i === 0 ? -3 : 3;
      leaflet.position.z = 0;
      leaflet.castShadow = true;
      leaflet.receiveShadow = true;
      
      this.valveMeshes.push(leaflet);
      valveGroup.add(leaflet);
    }

    const annulusGeometry = new THREE.TorusGeometry(5, 0.4, 16, 32);
    const annulusMaterial = new THREE.MeshStandardMaterial({
      color: 0xffcccc,
      roughness: 0.4,
      metalness: 0.6
    });
    const annulus = new THREE.Mesh(annulusGeometry, annulusMaterial);
    annulus.rotation.x = Math.PI / 2;
    annulus.position.y = 2;
    valveGroup.add(annulus);

    valveGroup.position.y = 3;
    this.scene.add(valveGroup);
  }

  createBloodParticles() {
    const particleCount = this.particleCount;
    
    this.particlePositions = new Float32Array(particleCount * 3);
    this.particleVelocities = new Float32Array(particleCount * 3);
    const colors = new Float32Array(particleCount * 3);
    
    for (let i = 0; i < particleCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 3 + Math.random() * 8;
      
      const i3 = i * 3;
      this.particlePositions[i3] = r * Math.sin(phi) * Math.cos(theta);
      this.particlePositions[i3 + 1] = -10 + Math.random() * 25;
      this.particlePositions[i3 + 2] = r * Math.sin(phi) * Math.sin(theta);
      
      this.particleVelocities[i3] = (Math.random() - 0.5) * 0.1;
      this.particleVelocities[i3 + 1] = Math.random() * 0.2;
      this.particleVelocities[i3 + 2] = (Math.random() - 0.5) * 0.1;
      
      colors[i3] = 1.0;
      colors[i3 + 1] = 0.2 + Math.random() * 0.2;
      colors[i3 + 2] = 0.2;
    }
    
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(this.particlePositions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
      size: 0.2,
      vertexColors: true,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true
    });
    
    this.bloodParticles = new THREE.Points(geometry, material);
    this.scene.add(this.bloodParticles);
  }

  createBoundingBox() {
    const boxGeometry = new THREE.BoxGeometry(40, 40, 40);
    const edges = new THREE.EdgesGeometry(boxGeometry);
    const lineMaterial = new THREE.LineBasicMaterial({ 
      color: 0x333366, 
      transparent: true, 
      opacity: 0.3 
    });
    const boundingBox = new THREE.LineSegments(edges, lineMaterial);
    this.scene.add(boundingBox);
  }

  updateParticles() {
    if (!this.bloodParticles || !this.particlePositions) return;
    
    const positions = this.bloodParticles.geometry.attributes.position.array;
    const engineState = this.engine.getState();
    const phase = engineState.phase;
    
    const phaseModifier = Math.sin(phase * Math.PI * 2) * 0.5 + 0.5;
    const upFlowSpeed = 0.05 + phaseModifier * 0.15;
    
    for (let i = 0; i < this.particleCount; i++) {
      const i3 = i * 3;
      
      positions[i3 + 1] += upFlowSpeed + this.particleVelocities[i3 + 1];
      positions[i3] += this.particleVelocities[i3];
      positions[i3 + 2] += this.particleVelocities[i3 + 2];
      
      positions[i3] += (Math.random() - 0.5) * 0.02;
      positions[i3 + 2] += (Math.random() - 0.5) * 0.02;
      
      if (positions[i3 + 1] > 20) {
        positions[i3 + 1] = -15;
        positions[i3] = (Math.random() - 0.5) * 10;
        positions[i3 + 2] = (Math.random() - 0.5) * 10;
      }
      
      const distFromCenter = Math.sqrt(
        positions[i3] * positions[i3] + 
        positions[i3 + 2] * positions[i3 + 2]
      );
      if (distFromCenter > 18) {
        positions[i3] *= 0.95;
        positions[i3 + 2] *= 0.95;
      }
    }
    
    this.bloodParticles.geometry.attributes.position.needsUpdate = true;
  }

  updateValveAnimation() {
    if (!this.engine.leaflets.length < 2) return;
    
    const engineState = this.engine.getState();
    const phase = engineState.phase;
    
    const leaflet1 = this.engine.leaflets[0];
    const leaflet2 = this.engine.leaflets[1];
    
    if (leaflet1 && leaflet2 && this.valveMeshes.length >= 2) {
      const tip1 = leaflet1[leaflet1.length - 1];
      const tip2 = leaflet2[leaflet2.length - 1];
      
      const opening = Math.sqrt(
        Math.pow(tip1.x - tip2.x, 2) + 
        Math.pow(tip1.y - tip2.y, 2)
      );
      
      const maxOpening = 20;
      const openingRatio = Math.min(opening / maxOpening, 1.0);
      
      const baseAngle = Math.PI / 6;
      const openAngle = Math.PI / 3;
      const currentAngle = baseAngle + openingRatio * openAngle;
      
      this.valveMeshes[0].rotation.y = -currentAngle;
      this.valveMeshes[1].rotation.y = currentAngle;
    }
  }

  updateHeartPulse() {
    if (!this.heartMesh) return;
    
    const engineState = this.engine.getState();
    const phase = engineState.phase;
    
    const pulseScale = 1 + Math.sin(phase * Math.PI * 2) * 0.05;
    
    this.heartMesh.scale.set(pulseScale, pulseScale, pulseScale);
  }

  render() {
    this.updateParticles();
    this.updateValveAnimation();
    this.updateHeartPulse();
    
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  animate() {
    this.animationId = requestAnimationFrame(() => this.animate());
    this.render();
  }

  onResize() {
    const width = this.container.clientWidth || 800;
    const height = this.container.clientHeight || 600;
    
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    
    this.renderer.setSize(width, height);
  }

  dispose() {
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    
    this.renderer.dispose();
    this.controls.dispose();
    
    if (this.bloodParticles) {
      this.bloodParticles.geometry.dispose();
      this.bloodParticles.material.dispose();
    }
    
    this.valveMeshes.forEach(mesh => {
      mesh.geometry.dispose();
      mesh.material.dispose();
    });
    
    if (this.container.contains(this.renderer.domElement)) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
