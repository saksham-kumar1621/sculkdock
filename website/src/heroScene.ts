import * as THREE from 'three';
import type { QualityTier } from './core';

export interface HeroSceneController {
  setQuality: (tier: QualityTier) => void;
  destroy: () => void;
}

/**
 * Procedural Underground Deep Dark Voxel Environment
 * Renders stepped deepslate-inspired obsidian strata, restrained sculk-cyan
 * atmospheric lighting, and suspended dust spores behind the central Hero.
 */
export function mountHeroCore(container: HTMLElement, initialQuality: QualityTier): HeroSceneController | null {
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
  const getWidth = () => Math.max(320, container.clientWidth || window.innerWidth || 1280);
  const getHeight = () => Math.max(320, container.clientHeight || 680);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr()));
  renderer.setSize(getWidth(), getHeight(), false);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070a0f, 0.055);

  const camera = new THREE.PerspectiveCamera(42, getWidth() / getHeight(), 0.1, 80);
  camera.position.set(0, 1.4, 14);
  camera.lookAt(0, -0.3, 0);

  const world = new THREE.Group();
  scene.add(world);

  // Subtle Deep Dark directional lighting
  const ambientLight = new THREE.AmbientLight(0x162230, 1.4);
  const sculkKeyLight = new THREE.PointLight(0x36f1d0, 22, 28, 1.6);
  sculkKeyLight.position.set(0, 4.2, 4.5);
  const cobaltRimLight = new THREE.PointLight(0x648bff, 14, 26, 1.8);
  cobaltRimLight.position.set(-7.5, 2.5, -2.5);
  scene.add(ambientLight, sculkKeyLight, cobaltRimLight);

  // Stepped Deepslate Voxel Cavern Strata (low-poly instanced blocks)
  const blockGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
  const blockMat = new THREE.MeshStandardMaterial({
    color: 0x0e141d,
    roughness: 0.85,
    metalness: 0.18,
  });

  const placements: [number, number, number, number][] = [];
  for (let gx = -9; gx <= 9; gx++) {
    for (let gz = -6; gz <= 1; gz++) {
      const distCenter = Math.abs(gx);
      if (distCenter < 2 && gz > -2) continue; // keep center open for hero luminance
      const ridge = Math.sin(gx * 0.48) * 1.1 + Math.cos(gz * 0.62) * 0.9;
      const height = Math.max(0.5, 1.2 + distCenter * 0.34 + ridge);
      const y = -4.2 + height * 0.55;
      placements.push([gx * 1.22, y, gz * 1.25 - 1.5, height]);
    }
  }

  const strataMesh = new THREE.InstancedMesh(blockGeo, blockMat, placements.length);
  const dummy = new THREE.Object3D();
  placements.forEach(([x, y, z, h], idx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(1, h, 1);
    dummy.updateMatrix();
    strataMesh.setMatrixAt(idx, dummy.matrix);
  });
  strataMesh.instanceMatrix.needsUpdate = true;
  world.add(strataMesh);

  // Restrained cyan wireframe sculk crystals flanking the chamber
  const cBoxGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
  const crystalGeo = new THREE.EdgesGeometry(cBoxGeo);
  cBoxGeo.dispose();
  const crystalMat = new THREE.LineBasicMaterial({ color: 0x36f1d0, transparent: true, opacity: 0.28 });
  const cobaltCrystalMat = new THREE.LineBasicMaterial({ color: 0x648bff, transparent: true, opacity: 0.22 });
  const crystalCoords: [number, number, number, boolean][] = [
    [-6.2, 2.2, -2.2, true],
    [6.4, 1.9, -2.8, false],
    [-4.8, -1.2, 1.1, false],
    [5.2, -0.9, 0.8, true],
  ];
  const crystals: THREE.LineSegments[] = crystalCoords.map(([x, y, z, isCyan]) => {
    const seg = new THREE.LineSegments(crystalGeo, isCyan ? crystalMat : cobaltCrystalMat);
    seg.position.set(x, y, z);
    world.add(seg);
    return seg;
  });

  // Underground drifting dust particles
  const maxDust = 110;
  const dustPos = new Float32Array(maxDust * 3);
  for (let i = 0; i < maxDust; i++) {
    dustPos[i * 3] = (((i * 41) % 100) / 100 - 0.5) * 22;
    dustPos[i * 3 + 1] = (((i * 67) % 100) / 100 - 0.5) * 10;
    dustPos[i * 3 + 2] = -7 + ((i * 23) % 100) / 10;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setDrawRange(0, quality === 'high' ? maxDust : 48);
  const dustMat = new THREE.PointsMaterial({
    color: 0x36f1d0,
    size: 0.075,
    transparent: true,
    opacity: 0.42,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  scene.add(dustPoints);

  let targetX = 0;
  let targetY = 0;
  let isVisible = true;
  let isDestroyed = false;
  let rafId = 0;

  const onPointerMove = (ev: PointerEvent) => {
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    targetX = ((ev.clientX - r.left) / r.width - 0.5) * 0.65;
    targetY = ((ev.clientY - r.top) / r.height - 0.5) * 0.4;
  };
  window.addEventListener('pointermove', onPointerMove, { passive: true });

  const onResize = () => {
    if (isDestroyed) return;
    const w = getWidth();
    const h = getHeight();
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

    world.rotation.y += (targetX * 0.14 - world.rotation.y) * 0.05;
    world.rotation.x += (targetY * 0.08 - world.rotation.x) * 0.05;

    sculkKeyLight.intensity = 20 + Math.sin(t * 1.15) * 3.5;

    crystals.forEach((c, idx) => {
      c.rotation.x = t * 0.12 + idx;
      c.rotation.y = t * 0.16 - idx;
      c.position.y += Math.sin(t * 0.8 + idx) * 0.0014;
    });

    dustPoints.position.y = Math.sin(t * 0.35) * 0.32;
    dustPoints.rotation.y = t * 0.015;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(tick);
  };

  container.setAttribute('data-webgl', 'ready');
  rafId = requestAnimationFrame(tick);

  const destroy = () => {
    if (isDestroyed) return;
    isDestroyed = true;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
    container.removeAttribute('data-webgl');
    window.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVis);
    ro.disconnect();
    io.disconnect();

    blockGeo.dispose();
    blockMat.dispose();
    crystalGeo.dispose();
    crystalMat.dispose();
    cobaltCrystalMat.dispose();
    dustGeo.dispose();
    dustMat.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
  };

  return {
    setQuality(next: QualityTier) {
      if (next === 'lightweight') {
        destroy();
        return;
      }
      quality = next;
      dustGeo.setDrawRange(0, quality === 'high' ? maxDust : 48);
      onResize();
    },
    destroy,
  };
}
