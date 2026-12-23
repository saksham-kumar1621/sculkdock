import { SkinViewer, IdleAnimation, WalkingAnimation, RunningAnimation } from 'skinview3d';
import {
  BoxGeometry,
  CanvasTexture,
  DirectionalLight,
  EdgesGeometry,
  GridHelper,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
} from 'three';
import type { QualityTier } from './core';

export type SkinPresetKey = 'sculk-knight' | 'emerald-nomad' | 'classic-steve' | 'alex-slim';

/**
 * Generates crisp, complete 64x64 Minecraft skin data URLs locally.
 * Covers all 6 faces of every limb (Head, Torso, Right/Left Arms, Right/Left Legs)
 * plus outer jacket, sleeve, trouser, and hat layers so zero faces render blank/black.
 */
export function generateProceduralSkinDataUrl(preset: SkinPresetKey): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const themes: Record<
    SkinPresetKey,
    {
      skin: string;
      skinShade: string;
      skinHi: string;
      hair: string;
      hairShade: string;
      suit: string;
      suitLight: string;
      suitDark: string;
      trim: string;
      trimDark: string;
      eye: string;
      pants: string;
      pantsShade: string;
      boot: string;
    }
  > = {
    'sculk-knight': {
      skin: '#d6b696',
      skinShade: '#b8906e',
      skinHi: '#e3c7ab',
      hair: '#223346',
      hairShade: '#192636',
      suit: '#1d2d3d',
      suitLight: '#2a4158',
      suitDark: '#121d29',
      trim: '#36f1d0',
      trimDark: '#179b87',
      eye: '#36f1d0',
      pants: '#162331',
      pantsShade: '#0f1924',
      boot: '#0b1017',
    },
    'emerald-nomad': {
      skin: '#deb998',
      skinShade: '#be926e',
      skinHi: '#eac9ab',
      hair: '#222f3e',
      hairShade: '#17202b',
      suit: '#1b473e',
      suitLight: '#276558',
      suitDark: '#12312a',
      trim: '#45f99c',
      trimDark: '#239e5f',
      eye: '#3ad987',
      pants: '#182b29',
      pantsShade: '#101e1c',
      boot: '#10161d',
    },
    'classic-steve': {
      skin: '#be8f6c',
      skinShade: '#9f7252',
      skinHi: '#cc9d7b',
      hair: '#3b2416',
      hairShade: '#28170d',
      suit: '#00a6a6',
      suitLight: '#17bfbf',
      suitDark: '#007d7d',
      trim: '#3f3f8f',
      trimDark: '#2c2c6b',
      eye: '#2b6cb0',
      pants: '#3b3b8c',
      pantsShade: '#2c2c6a',
      boot: '#5a5a66',
    },
    'alex-slim': {
      skin: '#e4be9e',
      skinShade: '#c79976',
      skinHi: '#efd0b5',
      hair: '#c85e27',
      hairShade: '#9c4316',
      suit: '#4c7c32',
      suitLight: '#609940',
      suitDark: '#385d24',
      trim: '#7d5430',
      trimDark: '#59391e',
      eye: '#3d7a37',
      pants: '#44372d',
      pantsShade: '#312720',
      boot: '#271e18',
    },
  };
  const p = themes[preset];
  const px = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  ctx.clearRect(0, 0, 64, 64);

  // =========================================================================
  // 1. HEAD BASE (0..32, 0..16) — All 6 faces (Top, Bottom, Right, Front, Left, Back)
  // =========================================================================
  px(8, 0, 8, 8, p.hair); // Top
  px(9, 1, 6, 5, p.hairShade); // Crown texture detail
  px(16, 0, 8, 8, p.skinShade); // Bottom (chin under)
  px(0, 8, 32, 8, p.skin); // Fill 4 vertical walls base
  px(10, 9, 4, 2, p.skinHi); // Forehead light bridge
  px(8, 14, 8, 2, p.skinShade); // Jawline shadow
  px(11, 12, 2, 1, p.skinShade); // Nose bridge
  px(11, 13, 2, 1, p.skinHi); // Mouth/chin highlight
  // Hair sides & back (top row of sides + full back)
  px(0, 8, 8, 3, p.hair); // Right side hair
  px(0, 11, 2, 2, p.hairShade); // Right temple
  px(16, 8, 8, 3, p.hair); // Left side hair
  px(22, 11, 2, 2, p.hairShade); // Left temple
  px(24, 8, 8, 8, p.hair); // Back of head
  px(25, 10, 6, 5, p.hairShade); // Back nape texture
  px(8, 8, 8, 2, p.hair); // Bangs top
  px(9, 9, 2, 1, p.hairShade);
  px(13, 9, 2, 1, p.hairShade);
  // Crisp Eyes
  px(9, 11, 2, 1, '#ffffff');
  px(13, 11, 2, 1, '#ffffff');
  px(10, 11, 1, 1, p.eye);
  px(13, 11, 1, 1, p.eye);

  // Head Outer Layer (32..64, 0..16) — Subtle tactical headband crest / hair volume
  px(40, 0, 8, 2, p.hairShade);
  px(40, 8, 8, 1, p.suitLight);
  px(32, 8, 8, 2, p.suitLight);
  px(48, 8, 8, 2, p.suitLight);
  px(56, 8, 8, 2, p.suitLight);
  if (preset === 'sculk-knight') {
    px(43, 8, 2, 1, p.trim); // Subtle cyan sensor pip above forehead
    px(32, 9, 3, 1, p.trimDark);
    px(53, 9, 3, 1, p.trimDark);
  }

  // =========================================================================
  // 2. TORSO BASE (16..40, 16..32) — Top, Bottom, Sides, Front & Backplate
  // =========================================================================
  px(20, 16, 8, 4, p.suitDark); // Top collar cap
  px(28, 16, 8, 4, p.suitDark); // Bottom waist cap
  px(16, 20, 24, 12, p.suit); // All 4 torso walls base
  px(20, 20, 8, 5, p.suitLight); // Chestplate upper bevel
  px(21, 21, 6, 3, p.suitDark); // Recessed chest cavity
  px(22, 21, 4, 3, p.trimDark); // Core frame
  px(23, 22, 2, 1, p.trim); // Bright sculk core center
  px(20, 27, 8, 2, p.suitDark); // Waist belt
  px(23, 27, 2, 2, p.trim); // Belt clasp
  px(16, 21, 4, 10, p.suitDark); // Right torso rib armor
  px(28, 21, 4, 10, p.suitDark); // Left torso rib armor
  px(33, 21, 6, 9, p.suitDark); // Backplate armor
  px(35, 22, 2, 6, p.suitLight); // Spine rib accent
  px(35, 23, 2, 2, p.trimDark); // Back core vent

  // Torso Jacket Outer Layer (16..40, 32..48)
  px(20, 32, 8, 4, p.suitLight); // Jacket shoulders top
  px(20, 36, 2, 10, p.suitLight); // Left lapel
  px(26, 36, 2, 10, p.suitLight); // Right lapel
  px(20, 36, 8, 1, p.trim); // Collar rim accent
  px(20, 46, 8, 2, p.suitDark); // Hem trim
  px(32, 36, 8, 2, p.trimDark); // Upper back trim

  // =========================================================================
  // 3. RIGHT ARM (40..56, 16..32) + OUTER SLEEVE (40..56, 32..48)
  // Paint full 16px span across U so both Classic (4px) and Slim (3px) cover all 6 faces!
  // =========================================================================
  px(44, 16, 4, 4, p.suitLight); // Top shoulder cap (Classic & Slim)
  px(48, 16, 4, 4, p.skinShade); // Bottom fist/palm cap
  px(47, 16, 1, 4, p.suitLight); // Ensures Slim top/bottom boundary stays opaque
  px(40, 20, 16, 6, p.suitLight); // Upper sleeve across all 4 sides
  px(40, 20, 16, 2, p.suitDark); // Shoulder shadow seam
  px(40, 25, 16, 1, p.trim); // Gauntlet trim ring
  px(40, 26, 16, 6, p.skin); // Lower arm & hand
  px(40, 30, 16, 2, p.skinShade); // Fingers/knuckle shading
  // Outer Sleeve layer
  px(44, 32, 4, 4, p.suitLight);
  px(40, 36, 16, 3, p.suitDark);
  px(40, 38, 16, 1, p.trimDark);

  // =========================================================================
  // 4. LEFT ARM (32..48, 48..64) + OUTER SLEEVE (48..64, 48..64)
  // =========================================================================
  px(36, 48, 4, 4, p.suitLight); // Top shoulder cap
  px(40, 48, 4, 4, p.skinShade); // Bottom fist/palm cap
  px(32, 52, 16, 6, p.suitLight); // Upper sleeve all 4 sides
  px(32, 52, 16, 2, p.suitDark); // Shoulder seam
  px(32, 57, 16, 1, p.trim); // Gauntlet ring
  px(32, 58, 16, 6, p.skin); // Forearm & hand
  px(32, 62, 16, 2, p.skinShade); // Knuckle shade
  // Outer Sleeve layer
  px(52, 48, 4, 4, p.suitLight);
  px(48, 52, 16, 3, p.suitDark);
  px(48, 54, 16, 1, p.trimDark);

  // =========================================================================
  // 5. RIGHT LEG (0..16, 16..32) & LEFT LEG (16..32, 48..64) + TROUSER OUTER LAYERS
  // =========================================================================
  // Right Leg Base
  px(4, 16, 4, 4, p.pantsShade); // Hip top cap
  px(8, 16, 4, 4, p.boot); // Boot sole bottom cap
  px(0, 20, 16, 9, p.pants);
  px(4, 24, 4, 2, p.pantsShade); // Knee shading
  px(0, 29, 16, 3, p.boot); // Armored boot
  px(4, 29, 4, 1, p.trim); // Boot front ankle glow
  px(12, 29, 4, 1, p.trimDark); // Heel stripe
  // Right Leg Outer Trousers
  px(0, 36, 16, 3, p.suitDark); // Thigh armor belt
  px(0, 45, 16, 2, p.boot); // Boot cuff outer
  px(4, 45, 4, 1, p.trimDark);

  // Left Leg Base
  px(20, 48, 4, 4, p.pantsShade); // Hip top cap
  px(24, 48, 4, 4, p.boot); // Boot sole bottom cap
  px(16, 52, 16, 9, p.pants);
  px(20, 56, 4, 2, p.pantsShade); // Knee shading
  px(16, 61, 16, 3, p.boot); // Armored boot
  px(20, 61, 4, 1, p.trim); // Boot front ankle glow
  px(28, 61, 4, 1, p.trimDark); // Heel stripe
  // Left Leg Outer Trousers
  px(0, 52, 16, 3, p.suitDark);
  px(0, 61, 16, 2, p.boot);
  px(4, 61, 4, 1, p.trimDark);

  return c.toDataURL('image/png');
}

/**
 * Renders crisp nearest-neighbor front-face thumbnail preview (8x8 head + outer hat overlay)
 * without altering the source skin PNG pixels.
 */
export function renderSkinFaceThumbnail(skinUrl: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 32;
      c.height = 32;
      const ctx = c.getContext('2d');
      if (!ctx) {
        resolve('');
        return;
      }
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 8, 8, 8, 8, 0, 0, 32, 32);
      if (img.naturalHeight >= 64) {
        ctx.drawImage(img, 40, 8, 8, 8, 0, 0, 32, 32);
      }
      try {
        resolve(c.toDataURL('image/png'));
      } catch {
        resolve('');
      }
    };
    img.onerror = () => resolve('');
    img.src = skinUrl;
  });
}

export interface SkinStageOptions {
  studioEnvironment?: boolean;
  initialPose?: 'idle' | 'walk' | 'run';
  initialAutoRotate?: boolean;
}

export interface SkinStageController {
  setSkinUrl: (url: string, model?: 'default' | 'slim') => Promise<void>;
  setModel: (model: 'default' | 'slim') => void;
  setPose: (pose: 'idle' | 'walk' | 'run') => void;
  setQuality: (tier: QualityTier) => void;
  setAutoRotate: (enabled: boolean) => void;
  setZoomDelta: (delta: number) => number;
  setCameraPreset: (preset: 'front' | 'side' | 'back' | 'three-quarter') => void;
  resetCamera: () => void;
  setGridVisible: (visible: boolean) => void;
  setOuterLayerVisible: (visible: boolean) => void;
  setRimLightVisible: (visible: boolean) => void;
  exportPngDataUrl: () => string | null;
  destroy: () => void;
}

function createContactShadowTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(3, 5, 9, 0.85)');
    grad.addColorStop(0.55, 'rgba(54, 241, 208, 0.14)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(c);
}

export async function mountSkinStage(
  container: HTMLElement,
  initialUrl: string,
  initialModel: 'default' | 'slim',
  initialQuality: QualityTier = 'high',
  options: SkinStageOptions = {}
): Promise<SkinStageController | null> {
  if (initialQuality === 'lightweight') return null;

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(canvas);

  let viewer: SkinViewer;
  const w = container.clientWidth || 340;
  const h = container.clientHeight || 360;
  const isCompactPortrait = w < 560;
  let mobileInteracted = !isCompactPortrait;
  const startPose = options.initialPose || 'idle';
  const startAutoRotate = options.initialAutoRotate ?? false;

  try {
    viewer = new SkinViewer({
      canvas,
      width: w,
      height: h,
      model: initialModel,
      renderPaused: isCompactPortrait,
      pixelRatio: w < 520 || initialQuality === 'balanced' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    });
  } catch {
    container.innerHTML = '';
    return null;
  }

  // Wait for skin image decode before initial frame so WebGL buffer is immediately textured
  try {
    await viewer.loadSkin(initialUrl, { model: initialModel });
  } catch {
    // Allow fallback handling cleanly if texture fails
  }

  const TARGET_Y = -1.0;
  const applyCameraAngle = (dx: number, dy: number, dz: number) => {
    viewer.controls.target.set(0, TARGET_Y, 0);
    const baseDist = 4.5 + 16.5 / Math.tan(((viewer.fov / 180) * Math.PI) / 2) / viewer.zoom;
    const len = Math.hypot(dx, dy, dz) || 1;
    viewer.camera.position.set(
      (dx / len) * baseDist,
      TARGET_Y + (dy / len) * baseDist,
      (dz / len) * baseDist
    );
    viewer.camera.lookAt(0, TARGET_Y, 0);
    viewer.controls.update();
  };

  viewer.fov = 38;
  viewer.zoom = 0.76;
  applyCameraAngle(0.46, 0.14, 0.87); // Flattering front 3/4 view with full head & pedestal margin
  viewer.autoRotate = startAutoRotate;
  viewer.autoRotateSpeed = 0.42;
  if (startPose === 'walk') viewer.animation = new WalkingAnimation();
  else if (startPose === 'run') viewer.animation = new RunningAnimation();
  else viewer.animation = new IdleAnimation();

  viewer.controls.enableDamping = true;
  viewer.controls.dampingFactor = 0.08;
  viewer.controls.minDistance = 26;
  viewer.controls.maxDistance = 105;

  const disposables: { dispose: () => void }[] = [];
  let gridHelper: GridHelper | null = null;
  let rimLight: DirectionalLight | null = null;
  let studioGroup: Group | null = null;

  if (options.studioEnvironment) {
    // Soft calibrated studio lighting — removes washed-out glare on face/arms while keeping Back & Sides readable
    viewer.globalLight.intensity = 0.56;
    viewer.cameraLight.intensity = 0.14;

    studioGroup = new Group();

    const hemiLight = new HemisphereLight(0xd7e8f5, 0x16202e, 0.58);
    const keyLight = new DirectionalLight(0xfff7ec, 0.92);
    keyLight.position.set(16, 22, 24);
    const fillLight = new DirectionalLight(0x7ca2ff, 0.44);
    fillLight.position.set(-20, 12, 16);
    const backFillLight = new DirectionalLight(0xa5c0e3, 0.6);
    backFillLight.position.set(10, 12, -24);
    rimLight = new DirectionalLight(0x36f1d0, 0.88);
    rimLight.position.set(-14, 14, -26);
    studioGroup.add(hemiLight, keyLight, fillLight, backFillLight, rimLight);

    // 3-Tier Deep Dark Voxel Shrine Pedestal aligned right beneath feet Y = -16.25 (skin.y=8 - leg=24 - outer=0.25)
    const baseGeo = new BoxGeometry(23, 1.15, 23);
    const baseMat = new MeshStandardMaterial({ color: 0x0c131d, roughness: 0.78, metalness: 0.25 });
    const baseMesh = new Mesh(baseGeo, baseMat);
    baseMesh.position.y = -18.37;
    studioGroup.add(baseMesh);
    disposables.push(baseGeo, baseMat);

    const ringGeo = new BoxGeometry(18.6, 0.36, 18.6);
    const ringMat = new MeshStandardMaterial({
      color: 0x123e3e,
      emissive: 0x168074,
      emissiveIntensity: 0.82,
      roughness: 0.38,
    });
    const ringMesh = new Mesh(ringGeo, ringMat);
    ringMesh.position.y = -17.61;
    studioGroup.add(ringMesh);
    disposables.push(ringGeo, ringMat);

    const pedestalGeo = new BoxGeometry(16, 1.15, 16);
    const pedestalMat = new MeshStandardMaterial({
      color: 0x141f2d,
      roughness: 0.65,
      metalness: 0.28,
    });
    const pedestal = new Mesh(pedestalGeo, pedestalMat);
    pedestal.position.y = -16.86;
    studioGroup.add(pedestal);
    disposables.push(pedestalGeo, pedestalMat);

    const edgeGeo = new EdgesGeometry(pedestalGeo);
    const edgeMat = new LineBasicMaterial({ color: 0x36f1d0, transparent: true, opacity: 0.55 });
    const edgeWire = new LineSegments(edgeGeo, edgeMat);
    edgeWire.position.y = -16.86;
    studioGroup.add(edgeWire);
    disposables.push(edgeGeo, edgeMat);

    const pylonGeo = new BoxGeometry(1.5, 1.5, 1.5);
    const pylonEdges = new EdgesGeometry(pylonGeo);
    const pylonMat = new MeshStandardMaterial({ color: 0x12262e, roughness: 0.55, metalness: 0.35 });
    const pylonCoords: [number, number, number][] = [
      [-10.2, -16.95, -10.2],
      [10.2, -16.95, -10.2],
      [-10.2, -16.95, 10.2],
      [10.2, -16.95, 10.2],
    ];
    pylonCoords.forEach(([px, py, pz]) => {
      const m = new Mesh(pylonGeo, pylonMat);
      m.position.set(px, py, pz);
      const wWire = new LineSegments(pylonEdges, edgeMat);
      wWire.position.set(px, py, pz);
      studioGroup?.add(m, wWire);
    });
    disposables.push(pylonGeo, pylonEdges, pylonMat);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new PlaneGeometry(14.8, 14.8);
    const shadowMat = new MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -16.27;
    studioGroup.add(shadowPlane);
    disposables.push(shadowTex, shadowGeo, shadowMat);

    gridHelper = new GridHelper(68, 18, 0x264b52, 0x121d2a);
    gridHelper.position.y = -18.96;
    studioGroup.add(gridHelper);
    if (Array.isArray(gridHelper.material)) {
      gridHelper.material.forEach((m) => disposables.push(m));
    } else {
      disposables.push(gridHelper.material);
    }
    disposables.push(gridHelper.geometry);

    viewer.scene.add(studioGroup);
  }

  viewer.render();

  let inViewport = true;

  const wakeCompactViewer = () => {
    if (mobileInteracted || viewer.disposed) return;
    mobileInteracted = true;
    viewer.renderPaused = !inViewport || document.hidden;
  };
  container.addEventListener('pointerdown', wakeCompactViewer, { passive: true, once: true });

  const syncPauseState = () => {
    if (viewer.disposed) return;
    if (!mobileInteracted) {
      viewer.render();
      viewer.renderPaused = true;
      return;
    }
    const shouldPause = !inViewport || document.hidden;
    if (shouldPause && !viewer.renderPaused) {
      viewer.render();
    }
    viewer.renderPaused = shouldPause;
  };

  const ro = new ResizeObserver(() => {
    if (viewer.disposed) return;
    const nw = container.clientWidth || 340;
    const nh = container.clientHeight || 360;
    viewer.setSize(nw, nh);
  });
  ro.observe(container);

  const io = new IntersectionObserver((entries) => {
    inViewport = Boolean(entries[0]?.isIntersecting);
    syncPauseState();
  });
  io.observe(container);
  document.addEventListener('visibilitychange', syncPauseState);

  const destroy = () => {
    ro.disconnect();
    io.disconnect();
    document.removeEventListener('visibilitychange', syncPauseState);
    container.removeEventListener('pointerdown', wakeCompactViewer);
    if (studioGroup) {
      viewer.scene.remove(studioGroup);
      studioGroup = null;
    }
    for (const d of disposables) {
      try {
        d.dispose();
      } catch {
        // Ignore duplicate dispose calls
      }
    }
    if (!viewer.disposed) viewer.dispose();
    if (canvas.parentNode === container) container.removeChild(canvas);
  };

  const ctrl: SkinStageController = {
    async setSkinUrl(url: string, model?: 'default' | 'slim') {
      wakeCompactViewer();
      await viewer.loadSkin(url, model ? { model } : undefined);
      viewer.render();
    },
    setModel(model: 'default' | 'slim') {
      wakeCompactViewer();
      viewer.playerObject.skin.modelType = model;
      viewer.render();
    },
    setPose(pose: 'idle' | 'walk' | 'run') {
      wakeCompactViewer();
      if (pose === 'idle') viewer.animation = new IdleAnimation();
      else if (pose === 'run') viewer.animation = new RunningAnimation();
      else viewer.animation = new WalkingAnimation();
      // Advance a beat on Walk/Run so mid-stride poses are visibly distinct even on paused captures
      if (pose === 'walk') {
        viewer.animation.update(viewer.playerObject, 0.22);
      } else if (pose === 'run') {
        viewer.animation.update(viewer.playerObject, 0.08);
      }
      viewer.render();
    },
    setQuality(next: QualityTier) {
      if (next === 'lightweight') destroy();
      else if (next === 'balanced') viewer.pixelRatio = 1;
      else viewer.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    },
    setAutoRotate(enabled: boolean) {
      wakeCompactViewer();
      viewer.autoRotate = enabled;
    },
    setZoomDelta(delta: number) {
      wakeCompactViewer();
      const next = Math.min(1.45, Math.max(0.55, Number((viewer.zoom + delta).toFixed(2))));
      viewer.zoom = next;
      viewer.render();
      return next;
    },
    setCameraPreset(preset: 'front' | 'side' | 'back' | 'three-quarter') {
      wakeCompactViewer();
      viewer.playerWrapper.rotation.y = 0;
      if (preset === 'back') applyCameraAngle(0, 0.14, -1);
      else if (preset === 'side') applyCameraAngle(1, 0.12, 0);
      else if (preset === 'three-quarter') applyCameraAngle(0.46, 0.14, 0.87);
      else applyCameraAngle(0, 0.14, 1);
      viewer.render();
    },
    resetCamera() {
      wakeCompactViewer();
      viewer.playerWrapper.rotation.y = 0;
      viewer.zoom = 0.76;
      applyCameraAngle(0.46, 0.14, 0.87);
      viewer.render();
    },
    setGridVisible(visible: boolean) {
      wakeCompactViewer();
      if (gridHelper) gridHelper.visible = visible;
      viewer.render();
    },
    setOuterLayerVisible(visible: boolean) {
      wakeCompactViewer();
      viewer.playerObject.skin.setOuterLayerVisible(visible);
      viewer.render();
    },
    setRimLightVisible(visible: boolean) {
      wakeCompactViewer();
      if (rimLight) rimLight.visible = visible;
      viewer.render();
    },
    exportPngDataUrl(): string | null {
      try {
        return viewer.skinCanvas.toDataURL('image/png');
      } catch {
        return null;
      }
    },
    destroy,
  };

  (window as Window & { __sdSkinStage?: SkinStageController }).__sdSkinStage = ctrl;
  return ctrl;
}
