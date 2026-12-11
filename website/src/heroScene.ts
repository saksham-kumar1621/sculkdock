import * as THREE from 'three';
import type { QualityTier } from './core';

export interface HeroSceneController {
  setQuality: (tier: QualityTier) => void;
  destroy: () => void;
}

/**
 * Ambient 3D Deepslate Voxel & Sculk Particle Field rendered cleanly behind the
 * interactive desktop showcase window, giving tactile spatial depth without competing
 * with the real product UI foreground.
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
  const maxDpr = () => (quality === 'high' ? 1.5 : 1.1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr()));
  renderer.setSize(container.clientWidth || 560, container.clientHeight || 400, false);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    45,
    (container.clientWidth || 560) / Math.max(1, container.clientHeight || 400),
    0.1,
    100
  );
  camera.position.set(0, 0, 7.5);

  const group = new THREE.Group();
  scene.add(group);

  // Subtle floating wireframe deepslate voxel prisms at corners for depth parallax
  const boxGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
  const edgeGeo = new THREE.EdgesGeometry(boxGeo);
  const emeraldMat = new THREE.LineBasicMaterial({ color: 0x3c8527, transparent: true, opacity: 0.45 });
  const cyanMat = new THREE.LineBasicMaterial({ color: 0x269fa9, transparent: true, opacity: 0.4 });

  const voxels: THREE.LineSegments[] = [];
  const coords: [number, number, number, boolean][] = [
    [-3.1, 1.9, -1.6, true],
    [3.2, -1.7, -1.4, false],
    [2.9, 2.0, -2.5, true],
    [-2.8, -1.8, -2.2, false],
  ];
  for (const [x, y, z, useGreen] of coords) {
    const m = new THREE.LineSegments(edgeGeo, useGreen ? emeraldMat : cyanMat);
    m.position.set(x, y, z);
    group.add(m);
    voxels.push(m);
  }

  // Rising sculk energy particles
  const maxSpores = 72;
  const pos = new Float32Array(maxSpores * 3);
  for (let i = 0; i < maxSpores; i++) {
    pos[i * 3] = (((i * 37) % 100) / 100 - 0.5) * 9.5;
    pos[i * 3 + 1] = (((i * 53) % 100) / 100 - 0.5) * 5.8;
    pos[i * 3 + 2] = -0.8 - (i % 5) * 0.65;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sporeGeo.setDrawRange(0, quality === 'high' ? maxSpores : 30);
  const sporeMat = new THREE.PointsMaterial({
    color: 0x56f2e2,
    size: 0.065,
    transparent: true,
    opacity: 0.55,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  scene.add(spores);

  let targetX = 0;
  let targetY = 0;
  let isVisible = true;
  let isDestroyed = false;
  let rafId = 0;

  const onPointerMove = (ev: PointerEvent) => {
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    targetX = ((ev.clientX - r.left) / r.width - 0.5) * 0.45;
    targetY = ((ev.clientY - r.top) / r.height - 0.5) * 0.35;
  };
  container.addEventListener('pointermove', onPointerMove, { passive: true });

  const onResize = () => {
    if (isDestroyed) return;
    const w = container.clientWidth || 560;
    const h = Math.max(1, container.clientHeight || 400);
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
    { threshold: 0.05 }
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

    group.rotation.y += (targetX * 0.25 - group.rotation.y) * 0.06;
    group.rotation.x += (targetY * 0.2 - group.rotation.x) * 0.06;

    voxels.forEach((v, idx) => {
      v.rotation.x = t * 0.18 + idx;
      v.rotation.y = t * 0.24 - idx;
    });
    spores.position.y = Math.sin(t * 0.45) * 0.22;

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
    container.removeEventListener('pointermove', onPointerMove);
    document.removeEventListener('visibilitychange', onVis);
    ro.disconnect();
    io.disconnect();

    boxGeo.dispose();
    edgeGeo.dispose();
    emeraldMat.dispose();
    cyanMat.dispose();
    sporeGeo.dispose();
    sporeMat.dispose();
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
      sporeGeo.setDrawRange(0, quality === 'high' ? maxSpores : 30);
      onResize();
    },
    destroy,
  };
}
