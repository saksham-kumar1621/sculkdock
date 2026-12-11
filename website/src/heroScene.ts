import * as THREE from 'three';
import type { QualityTier } from './core';

export interface HeroSceneController {
  setQuality: (tier: QualityTier) => void;
  destroy: () => void;
}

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
  const maxDpr = () => (quality === 'high' ? 1.75 : 1.15);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr()));
  renderer.setSize(container.clientWidth || 520, container.clientHeight || 400, false);
  renderer.setClearColor(0x000000, 0);
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    38,
    (container.clientWidth || 520) / Math.max(1, container.clientHeight || 400),
    0.1,
    100
  );
  camera.position.set(0, 0.25, 6.2);

  // Subtle spatial lighting matching SculkDock logo colors
  const ambient = new THREE.AmbientLight(0x94a3b8, 0.9);
  scene.add(ambient);

  const emeraldLight = new THREE.PointLight(0x45f99c, 6.5, 18);
  emeraldLight.position.set(2.4, 2.2, 3.2);
  scene.add(emeraldLight);

  const cyanLight = new THREE.PointLight(0x06b6d4, 5.2, 18);
  cyanLight.position.set(-2.6, -1.8, 2.8);
  scene.add(cyanLight);

  const root = new THREE.Group();
  scene.add(root);

  // Outer obsidian hexagonal wire prism
  const hexGeo = new THREE.CylinderGeometry(1.68, 1.68, 0.42, 6, 1);
  const hexEdges = new THREE.EdgesGeometry(hexGeo);
  const hexWireMat = new THREE.LineBasicMaterial({
    color: 0x06b6d4,
    transparent: true,
    opacity: 0.65,
  });
  const hexWire = new THREE.LineSegments(hexEdges, hexWireMat);
  hexWire.rotation.x = Math.PI / 2;
  root.add(hexWire);

  // Secondary rotated outer orbital ring
  const orbitRingGeo = new THREE.TorusGeometry(2.15, 0.014, 8, 6);
  const orbitRingMat = new THREE.MeshBasicMaterial({
    color: 0x45f99c,
    transparent: true,
    opacity: 0.35,
  });
  const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
  orbitRing.rotation.x = 0.55;
  orbitRing.rotation.y = -0.3;
  root.add(orbitRing);

  // Central Translucent Obsidian Vault Chamber (allows inner core to gleam through)
  const cubeGeo = new THREE.BoxGeometry(1.42, 1.42, 1.42);
  const cubeMat = new THREE.MeshPhysicalMaterial({
    color: 0x07121b,
    metalness: 0.45,
    roughness: 0.16,
    transparent: true,
    opacity: 0.56,
    clearcoat: 0.85,
  });
  const coreCube = new THREE.Mesh(cubeGeo, cubeMat);
  root.add(coreCube);

  const cubeEdgeGeo = new THREE.EdgesGeometry(cubeGeo);
  const cubeEdgeMat = new THREE.LineBasicMaterial({
    color: 0x45f99c,
    transparent: true,
    opacity: 0.92,
  });
  const coreEdges = new THREE.LineSegments(cubeEdgeGeo, cubeEdgeMat);
  coreCube.add(coreEdges);

  // Inner suspended luminous sculk energy crystal (inside translucent vault)
  const nucleusGeo = new THREE.IcosahedronGeometry(0.46, 0);
  const nucleusMat = new THREE.MeshStandardMaterial({
    color: 0x00dc82,
    emissive: 0x06b6d4,
    emissiveIntensity: 0.95,
    metalness: 0.25,
    roughness: 0.18,
    flatShading: true,
  });
  const nucleus = new THREE.Mesh(nucleusGeo, nucleusMat);
  root.add(nucleus);

  const nucleusWireGeo = new THREE.EdgesGeometry(nucleusGeo);
  const nucleusWireMat = new THREE.LineBasicMaterial({
    color: 0xa7f3d0,
    transparent: true,
    opacity: 0.78,
  });
  nucleus.add(new THREE.LineSegments(nucleusWireGeo, nucleusWireMat));

  // Floating sculk spore particles (adaptive count)
  const maxSpores = 84;
  const positions = new Float32Array(maxSpores * 3);
  for (let i = 0; i < maxSpores; i++) {
    const r = 1.9 + (i % 7) * 0.24;
    const angle = (i / maxSpores) * Math.PI * 2 * 3;
    positions[i * 3] = Math.cos(angle) * r;
    positions[i * 3 + 1] = ((i % 11) - 5) * 0.36;
    positions[i * 3 + 2] = Math.sin(angle) * r * 0.75;
  }
  const sporeGeo = new THREE.BufferGeometry();
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sporeGeo.setDrawRange(0, quality === 'high' ? maxSpores : 34);
  const sporeMat = new THREE.PointsMaterial({
    color: 0x67e8f9,
    size: 0.048,
    transparent: true,
    opacity: 0.72,
  });
  const spores = new THREE.Points(sporeGeo, sporeMat);
  scene.add(spores);

  // Interaction & Lifecycle
  let targetRx = 0.18;
  let targetRy = -0.22;
  let isVisible = true;
  let isDestroyed = false;
  let rafId = 0;

  const onPointerMove = (ev: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
    targetRy = nx * 0.38;
    targetRx = -ny * 0.24 + 0.12;
  };
  container.addEventListener('pointermove', onPointerMove, { passive: true });

  const onResize = () => {
    if (isDestroyed) return;
    const w = container.clientWidth || 520;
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
      if (isVisible && !isDestroyed && !rafId && !document.hidden) {
        rafId = requestAnimationFrame(tick);
      }
    },
    { threshold: 0.05 }
  );
  io.observe(container);

  const onVisibility = () => {
    if (!document.hidden && isVisible && !isDestroyed && !rafId) {
      rafId = requestAnimationFrame(tick);
    }
  };
  document.addEventListener('visibilitychange', onVisibility);

  const clock = new THREE.Clock();
  const tick = () => {
    rafId = 0;
    if (isDestroyed || !isVisible || document.hidden || quality === 'lightweight') return;
    const t = clock.getElapsedTime();

    root.rotation.x += (targetRx - root.rotation.x) * 0.06;
    root.rotation.y += (targetRy + Math.sin(t * 0.45) * 0.18 - root.rotation.y) * 0.05;

    coreCube.rotation.y = t * 0.28;
    coreCube.rotation.x = Math.sin(t * 0.5) * 0.14;
    orbitRing.rotation.z = t * 0.22;
    nucleus.rotation.y = -t * 0.9;
    nucleus.position.y = Math.sin(t * 1.4) * 0.08;
    spores.rotation.y = t * 0.07;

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
    document.removeEventListener('visibilitychange', onVisibility);
    ro.disconnect();
    io.disconnect();

    hexGeo.dispose();
    hexEdges.dispose();
    hexWireMat.dispose();
    orbitRingGeo.dispose();
    orbitRingMat.dispose();
    cubeGeo.dispose();
    cubeMat.dispose();
    cubeEdgeGeo.dispose();
    cubeEdgeMat.dispose();
    nucleusGeo.dispose();
    nucleusMat.dispose();
    nucleusWireGeo.dispose();
    nucleusWireMat.dispose();
    sporeGeo.dispose();
    sporeMat.dispose();
    renderer.dispose();
    if (renderer.domElement.parentNode === container) {
      container.removeChild(renderer.domElement);
    }
  };

  return {
    setQuality(next: QualityTier) {
      if (next === 'lightweight') {
        destroy();
        return;
      }
      quality = next;
      sporeGeo.setDrawRange(0, quality === 'high' ? maxSpores : 34);
      onResize();
    },
    destroy,
  };
}
