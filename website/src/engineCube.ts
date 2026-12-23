import * as THREE from 'three';
import type { QualityTier } from './core';

export type EngineLayerKey = 'ipc' | 'crash' | 'deps' | 'coop';

export interface EngineCubeController {
  setExploded: (exploded: boolean) => void;
  selectLayer: (key: EngineLayerKey) => void;
  setCameraView: (view: 'iso' | 'front' | 'side' | 'back') => void;
  setQuality: (tier: QualityTier) => void;
  destroy: () => void;
}

/**
 * Helper to create a beveled/chamfered extruded slab centered around (0, 0, 0).
 * Eliminates harsh primitive flat box edges so soft highlights catch chamfered bevels.
 */
function createChamferedSlab(width: number, height: number, depth: number, bevel = 0.042): THREE.BufferGeometry {
  const hw = Math.max(0.05, width / 2 - bevel);
  const hd = Math.max(0.05, depth / 2 - bevel);
  const c = Math.min(hw * 0.25, bevel * 1.4);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + c, -hd);
  shape.lineTo(hw - c, -hd);
  shape.lineTo(hw, -hd + c);
  shape.lineTo(hw, hd - c);
  shape.lineTo(hw - c, hd);
  shape.lineTo(-hw + c, hd);
  shape.lineTo(-hw, hd - c);
  shape.lineTo(-hw, -hd + c);
  shape.closePath();

  const extrudeDepth = Math.max(0.04, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.center();
  geo.computeVertexNormals();
  return geo;
}

/**
 * Interactive 3D Mechanical Voxel Engine for Features Lab (/features).
 * Features 4 chamfered metallic strata with recessed chassis collars, louver fins,
 * vertical mechanical guide pistons connecting layers, faceted sculk crystal core,
 * controlled lighting (soft key, subtle fill, cyan rim), and grounded contact shadow.
 */
export function mountEngineCube(
  container: HTMLElement,
  initialQuality: QualityTier,
  onLayerSelect?: (key: EngineLayerKey) => void
): EngineCubeController | null {
  if (initialQuality === 'lightweight') return null;

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: initialQuality === 'high',
      alpha: true,
      powerPreference: 'high-performance',
    });
  } catch {
    return null;
  }

  let quality = initialQuality;
  const maxDpr = () => (quality === 'high' ? 1.5 : 1.0);
  const getW = () => Math.max(260, container.clientWidth || 440);
  const getH = () => Math.max(260, container.clientHeight || 380);
  const prefersReducedMotion =
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr()));
  renderer.setSize(getW(), getH(), false);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.98;

  container.innerHTML = '';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, getW() / getH(), 0.1, 60);
  camera.position.set(6.55, 4.75, 7.35);
  camera.lookAt(0, 0, 0);

  // Calibrated Three-Point Studio Lighting (Zero blown-out white specular highlights)
  const hemi = new THREE.HemisphereLight(0x8bbcb5, 0x090d14, 0.58);
  const keyLight = new THREE.DirectionalLight(0xe4eefb, 1.35);
  keyLight.position.set(6.0, 8.5, 6.5);
  const fillLight = new THREE.DirectionalLight(0x496694, 0.55);
  fillLight.position.set(-7.0, 3.0, 5.0);
  const rimLight = new THREE.DirectionalLight(0x36f1d0, 0.95);
  rimLight.position.set(-6.0, 5.0, -7.5);
  const coreLight = new THREE.PointLight(0x36f1d0, 5.5, 7.2, 1.8);
  coreLight.position.set(0, 0, 0);
  scene.add(hemi, keyLight, fillLight, rimLight, coreLight);

  const root = new THREE.Group();
  scene.add(root);

  const disposables: { dispose: () => void }[] = [];

  // Multi-part Chamfered Voxel Armor Geometries
  const armorPlateGeo = createChamferedSlab(1.1, 0.42, 1.1, 0.045);
  const armorPlateEdge = new THREE.EdgesGeometry(armorPlateGeo, 28);
  const innerCollarGeo = createChamferedSlab(2.38, 0.24, 2.38, 0.028);
  const railRibGeo = createChamferedSlab(0.86, 0.22, 0.28, 0.022);
  const conduitStripGeo = new THREE.BoxGeometry(0.64, 0.08, 0.06);
  const pistonRodGeo = new THREE.CylinderGeometry(0.065, 0.065, 3.35, 10);
  const pistonCollarGeo = new THREE.BoxGeometry(0.24, 0.54, 0.24);
  disposables.push(
    armorPlateGeo,
    armorPlateEdge,
    innerCollarGeo,
    railRibGeo,
    conduitStripGeo,
    pistonRodGeo,
    pistonCollarGeo
  );

  const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x131b26,
    metalness: 0.62,
    roughness: 0.54,
  });
  const pistonMat = new THREE.MeshStandardMaterial({
    color: 0x2c3b4f,
    metalness: 0.68,
    roughness: 0.42,
  });
  disposables.push(chassisMat, pistonMat);

  interface LayerMeta {
    key: EngineLayerKey;
    group: THREE.Group;
    dockY: number;
    explodeY: number;
    armorMat: THREE.MeshStandardMaterial;
    channelMat: THREE.MeshStandardMaterial;
    edgeMat: THREE.LineBasicMaterial;
    quadrants: { mesh: THREE.Object3D; dx: number; dz: number }[];
  }

  const defs: { key: EngineLayerKey; dockY: number; explodeY: number; tint: number }[] = [
    { key: 'coop', dockY: -0.78, explodeY: -1.62, tint: 0x648bff },
    { key: 'deps', dockY: -0.26, explodeY: -0.54, tint: 0x36f1d0 },
    { key: 'crash', dockY: 0.26, explodeY: 0.54, tint: 0x36f1d0 },
    { key: 'ipc', dockY: 0.78, explodeY: 1.62, tint: 0x36f1d0 },
  ];

  const interactiveMeshes: THREE.Object3D[] = [];
  const layers: LayerMeta[] = [];

  for (const def of defs) {
    const g = new THREE.Group();
    g.position.y = def.explodeY;
    root.add(g);

    const isDefaultActive = def.key === 'ipc';
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x1d2938,
      metalness: 0.55,
      roughness: 0.48,
      emissive: def.tint,
      emissiveIntensity: isDefaultActive ? 0.14 : 0.025,
    });
    const channelMat = new THREE.MeshStandardMaterial({
      color: def.tint,
      emissive: def.tint,
      emissiveIntensity: isDefaultActive ? 0.75 : 0.22,
      roughness: 0.32,
      metalness: 0.25,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: def.tint,
      transparent: true,
      opacity: isDefaultActive ? 0.48 : 0.1,
    });
    disposables.push(armorMat, channelMat, edgeMat);

    // Internal recessed metallic chassis layer
    const collar = new THREE.Mesh(innerCollarGeo, chassisMat);
    collar.userData.layerKey = def.key;
    g.add(collar);
    interactiveMeshes.push(collar);

    const quadrants: { mesh: THREE.Object3D; dx: number; dz: number }[] = [];
    const corners: [number, number][] = [
      [-0.72, -0.72],
      [0.72, -0.72],
      [-0.72, 0.72],
      [0.72, 0.72],
    ];

    for (const [cx, cz] of corners) {
      const sub = new THREE.Group();
      sub.position.set(cx, 0, cz);

      const plate = new THREE.Mesh(armorPlateGeo, armorMat);
      plate.userData.layerKey = def.key;
      const edgeWire = new THREE.LineSegments(armorPlateEdge, edgeMat);
      const collarSleeve = new THREE.Mesh(pistonCollarGeo, pistonMat);
      collarSleeve.userData.layerKey = def.key;

      // Controlled outer cyan seam accent bar on each corner module
      const strip = new THREE.Mesh(conduitStripGeo, channelMat);
      strip.position.set(0, 0, cz > 0 ? 0.56 : -0.56);
      strip.userData.layerKey = def.key;

      sub.add(plate, edgeWire, collarSleeve, strip);
      g.add(sub);
      interactiveMeshes.push(plate, collarSleeve, strip);
      quadrants.push({ mesh: sub, dx: cx, dz: cz });
    }

    // Structural louver ribs connecting quadrants along X and Z axes
    const ribSpecs: [number, number, number][] = [
      [0, -0.96, 0],
      [0, 0.96, 0],
      [-0.96, 0, Math.PI / 2],
      [0.96, 0, Math.PI / 2],
    ];
    for (const [rx, rz, rotY] of ribSpecs) {
      const rib = new THREE.Mesh(railRibGeo, chassisMat);
      rib.position.set(rx, 0, rz);
      rib.rotation.y = rotY;
      rib.userData.layerKey = def.key;
      g.add(rib);
      interactiveMeshes.push(rib);
    }

    layers.push({
      key: def.key,
      group: g,
      dockY: def.dockY,
      explodeY: def.explodeY,
      armorMat,
      channelMat,
      edgeMat,
      quadrants,
    });
  }

  // Vertical Mechanical Guide Pistons connecting the 4 strata cleanly (No arbitrary floating bricks)
  const pistonAnchors: [number, number][] = [
    [-0.72, -0.72],
    [0.72, -0.72],
    [-0.72, 0.72],
    [0.72, 0.72],
  ];
  const pistonMeshes: { mesh: THREE.Mesh; ax: number; az: number }[] = [];
  for (const [ax, az] of pistonAnchors) {
    const rod = new THREE.Mesh(pistonRodGeo, pistonMat);
    rod.position.set(ax, 0, az);
    root.add(rod);
    pistonMeshes.push({ mesh: rod, ax, az });
  }

  // Central Illuminated Faceted Energy Core + Precision Metallic Gimbal Rings
  const crystalGeo = new THREE.OctahedronGeometry(0.68, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x26b89e,
    emissive: 0x2ce3c2,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    metalness: 0.25,
    transparent: true,
    opacity: 0.94,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);

  const coreHousingGeo = createChamferedSlab(1.16, 0.14, 1.16, 0.02);
  const housingTop = new THREE.Mesh(coreHousingGeo, chassisMat);
  housingTop.position.y = 0.56;
  const housingBot = new THREE.Mesh(coreHousingGeo, chassisMat);
  housingBot.position.y = -0.56;

  const coreFrameGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.14, 1.14, 1.14));
  const coreFrameMat = new THREE.LineBasicMaterial({ color: 0x67f7df, transparent: true, opacity: 0.45 });
  const coreFrame = new THREE.LineSegments(coreFrameGeo, coreFrameMat);
  root.add(crystal, housingTop, housingBot, coreFrame);
  disposables.push(crystalGeo, crystalMat, coreHousingGeo, coreFrameGeo, coreFrameMat);

  // Ground ambient contact shadow disc
  const shadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
  const sc = document.createElement('canvas');
  sc.width = 128;
  sc.height = 128;
  const sctx = sc.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(3, 6, 10, 0.82)');
    grad.addColorStop(0.55, 'rgba(54, 241, 208, 0.12)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
  }
  const shadowTex = new THREE.CanvasTexture(sc);
  const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
  const shadowFloor = new THREE.Mesh(shadowGeo, shadowMat);
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -2.38;
  root.add(shadowFloor);
  disposables.push(shadowGeo, shadowTex, shadowMat);

  let isExploded = true;
  let explodeMix = 1.0;
  let selectedKey: EngineLayerKey = 'ipc';
  let dragRotY = 0;
  let dragRotX = 0;
  let dragging = false;
  let lastPx = 0;
  let lastPy = 0;
  let movedDist = 0;

  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();

  const applySelectedVisuals = (key: EngineLayerKey) => {
    selectedKey = key;
    for (const l of layers) {
      const active = l.key === key;
      l.armorMat.emissiveIntensity = active ? 0.14 : 0.025;
      l.channelMat.emissiveIntensity = active ? 0.85 : 0.2;
      l.edgeMat.opacity = active ? 0.48 : 0.1;
    }
  };

  const syncGeometryPose = (t = 0) => {
    const rodHeightScale = 0.56 + explodeMix * 0.44;
    for (const p of pistonMeshes) {
      p.mesh.scale.y = rodHeightScale;
      const spread = 1 + explodeMix * 0.1;
      p.mesh.position.set(p.ax * spread, 0, p.az * spread);
    }

    for (const l of layers) {
      const baseY = l.dockY + (l.explodeY - l.dockY) * explodeMix;
      const focusLift = l.key === selectedKey ? 0.05 : 0;
      l.group.position.y = baseY + focusLift;
      const qSpread = 1 + explodeMix * 0.1 + (l.key === selectedKey ? 0.045 : 0);
      for (const q of l.quadrants) {
        q.mesh.position.x = q.dx * qSpread;
        q.mesh.position.z = q.dz * qSpread;
      }
    }

    crystal.rotation.y = t * 0.45;
    crystal.rotation.x = Math.sin(t * 0.65) * 0.18;
    const coreScale = 0.82 + explodeMix * 0.16 + Math.sin(t * 2.0) * 0.02;
    crystal.scale.setScalar(coreScale);
    coreFrame.rotation.y = -t * 0.25;
    coreLight.intensity = 3.2 + explodeMix * 3.8 + Math.sin(t * 2.0) * 0.6;
  };

  const canvas = renderer.domElement;
  const onPointerDown = (ev: PointerEvent) => {
    dragging = true;
    lastPx = ev.clientX;
    lastPy = ev.clientY;
    movedDist = 0;
  };
  const onPointerMove = (ev: PointerEvent) => {
    if (!dragging) return;
    const dx = ev.clientX - lastPx;
    const dy = ev.clientY - lastPy;
    movedDist += Math.hypot(dx, dy);
    lastPx = ev.clientX;
    lastPy = ev.clientY;
    dragRotY += dx * 0.008;
    dragRotX = Math.max(-0.45, Math.min(0.45, dragRotX + dy * 0.006));
  };
  const onPointerUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (movedDist < 6) {
      const rect = canvas.getBoundingClientRect();
      pointerNdc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(interactiveMeshes, false);
      const hitKey = hits[0]?.object?.userData?.layerKey as EngineLayerKey | undefined;
      if (hitKey) {
        applySelectedVisuals(hitKey);
        onLayerSelect?.(hitKey);
      }
    }
  };

  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });

  let isVisible = true;
  let isDestroyed = false;
  let rafId = 0;

  const onResize = () => {
    if (isDestroyed) return;
    const w = getW();
    const h = getH();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr()));
    renderer.setSize(w, h, false);
  };
  const ro = new ResizeObserver(onResize);
  ro.observe(container);

  const io = new IntersectionObserver(
    (entries) => {
      isVisible = Boolean(entries[0]?.isIntersecting);
      if (isVisible && !isDestroyed && !rafId && !document.hidden) rafId = requestAnimationFrame(tick);
    },
    { threshold: 0.02 }
  );
  io.observe(container);

  const onVis = () => {
    if (!document.hidden && isVisible && !isDestroyed && !rafId) rafId = requestAnimationFrame(tick);
  };
  document.addEventListener('visibilitychange', onVis);

  const clock = new THREE.Clock();
  const tick = () => {
    rafId = 0;
    if (isDestroyed || !isVisible || document.hidden || quality === 'lightweight') return;

    const t = clock.getElapsedTime();
    const targetMix = isExploded ? 1.0 : 0.0;
    explodeMix += (targetMix - explodeMix) * 0.1;

    syncGeometryPose(prefersReducedMotion ? 0 : t);

    if (!dragging && !prefersReducedMotion) {
      dragRotY += 0.0022;
    }
    root.rotation.y = dragRotY;
    root.rotation.x = dragRotX;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  };

  syncGeometryPose(0);
  renderer.render(scene, camera);
  rafId = requestAnimationFrame(tick);

  const ctrl: EngineCubeController = {
    setExploded(exploded: boolean) {
      isExploded = exploded;
      if (prefersReducedMotion) {
        explodeMix = exploded ? 1.0 : 0.0;
        syncGeometryPose(0);
        renderer.render(scene, camera);
      }
    },
    selectLayer(key: EngineLayerKey) {
      applySelectedVisuals(key);
      if (prefersReducedMotion) renderer.render(scene, camera);
    },
    setCameraView(view: 'iso' | 'front' | 'side' | 'back') {
      if (view === 'front') {
        dragRotY = 0;
        dragRotX = 0;
        camera.position.set(0, 1.8, 9.6);
      } else if (view === 'side') {
        dragRotY = 0;
        dragRotX = 0;
        camera.position.set(9.6, 1.8, 0);
      } else if (view === 'back') {
        dragRotY = 0;
        dragRotX = 0;
        camera.position.set(0, 1.8, -9.6);
      } else {
        camera.position.set(6.55, 4.75, 7.35);
      }
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    },
    setQuality(next: QualityTier) {
      if (next === 'lightweight') {
        this.destroy();
        return;
      }
      quality = next;
      onResize();
    },
    destroy() {
      if (isDestroyed) return;
      isDestroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      io.disconnect();
      for (const d of disposables) {
        try {
          d.dispose();
        } catch {
          // Safe cleanup
        }
      }
      renderer.dispose();
      if (canvas.parentNode === container) container.removeChild(canvas);
    },
  };
  (window as Window & { __sdEngineCube?: EngineCubeController }).__sdEngineCube = ctrl;
  return ctrl;
}
