import { SkinViewer, IdleAnimation, WalkingAnimation, RunningAnimation } from 'skinview3d';
import type { QualityTier } from './core';

export type SkinPresetKey = 'sculk-knight' | 'emerald-nomad' | 'classic-steve' | 'alex-slim';

// Generates crisp clean 64x64 Minecraft skin data URLs locally so preview works 100% offline too
export function generateProceduralSkinDataUrl(preset: SkinPresetKey): string {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return '';

  const themes: Record<SkinPresetKey, { skin: string; hair: string; suit: string; trim: string }> = {
    'sculk-knight': { skin: '#c8a98a', hair: '#0d1520', suit: '#0e1924', trim: '#00dc82' },
    'emerald-nomad': { skin: '#d8b496', hair: '#1c2530', suit: '#13302b', trim: '#45f99c' },
    'classic-steve': { skin: '#b98b68', hair: '#3b2416', suit: '#00a8a8', trim: '#3f3f8f' },
    'alex-slim': { skin: '#e0b899', hair: '#c45b25', suit: '#4c7c32', trim: '#6b4728' },
  };
  const p = themes[preset];

  // Clear transparent
  ctx.clearRect(0, 0, 64, 64);

  // Head base (8x8 faces around 0..32, 0..16)
  ctx.fillStyle = p.skin;
  ctx.fillRect(0, 8, 32, 8);
  ctx.fillRect(8, 0, 16, 8);
  // Hair top & back
  ctx.fillStyle = p.hair;
  ctx.fillRect(8, 0, 8, 8);
  ctx.fillRect(24, 8, 8, 8);
  ctx.fillRect(8, 8, 8, 2);
  // Eyes
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(9, 11, 2, 1);
  ctx.fillRect(13, 11, 2, 1);
  ctx.fillStyle = preset === 'sculk-knight' ? '#45f99c' : '#2b6cb0';
  ctx.fillRect(10, 11, 1, 1);
  ctx.fillRect(13, 11, 1, 1);

  // Torso (16..40, 16..32)
  ctx.fillStyle = p.suit;
  ctx.fillRect(16, 20, 24, 12);
  ctx.fillRect(20, 16, 16, 4);
  ctx.fillStyle = p.trim;
  ctx.fillRect(22, 22, 4, 5);

  // Arms (40..56, 16..32 & 32..48, 48..64)
  ctx.fillStyle = p.suit;
  ctx.fillRect(40, 20, 16, 6);
  ctx.fillRect(32, 52, 16, 6);
  ctx.fillStyle = p.skin;
  ctx.fillRect(40, 26, 16, 6);
  ctx.fillRect(32, 58, 16, 6);

  // Legs (0..16, 16..32 & 16..32, 48..64)
  ctx.fillStyle = preset === 'classic-steve' ? '#3f3f8f' : '#121924';
  ctx.fillRect(0, 20, 16, 12);
  ctx.fillRect(16, 52, 16, 12);
  ctx.fillStyle = p.trim;
  ctx.fillRect(4, 29, 4, 2);
  ctx.fillRect(20, 61, 4, 2);

  return c.toDataURL('image/png');
}

export interface SkinStageController {
  setSkinUrl: (url: string, model?: 'default' | 'slim') => Promise<void>;
  setModel: (model: 'default' | 'slim') => void;
  setPose: (pose: 'idle' | 'walk' | 'run') => void;
  setQuality: (tier: QualityTier) => void;
  destroy: () => void;
}

export async function mountSkinStage(
  container: HTMLElement,
  initialUrl: string,
  initialModel: 'default' | 'slim',
  initialQuality: QualityTier
): Promise<SkinStageController | null> {
  if (initialQuality === 'lightweight') return null;

  const canvas = document.createElement('canvas');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  container.innerHTML = '';
  container.appendChild(canvas);

  let viewer: SkinViewer;
  try {
    viewer = new SkinViewer({
      canvas,
      width: container.clientWidth || 320,
      height: container.clientHeight || 300,
      skin: initialUrl,
      model: initialModel,
    });
  } catch {
    container.innerHTML = '';
    return null;
  }

  viewer.fov = 42;
  viewer.zoom = 0.85;
  viewer.autoRotate = true;
  viewer.autoRotateSpeed = 0.45;
  viewer.animation = new WalkingAnimation();

  const ro = new ResizeObserver(() => {
    if (!viewer) return;
    const w = container.clientWidth || 320;
    const h = container.clientHeight || 300;
    viewer.setSize(w, h);
  });
  ro.observe(container);

  const io = new IntersectionObserver((entries) => {
    const visible = Boolean(entries[0]?.isIntersecting);
    viewer.renderPaused = !visible;
  });
  io.observe(container);

  const destroy = () => {
    ro.disconnect();
    io.disconnect();
    viewer.dispose();
    if (canvas.parentNode === container) container.removeChild(canvas);
  };

  return {
    async setSkinUrl(url: string, model?: 'default' | 'slim') {
      await viewer.loadSkin(url, model ? { model } : undefined);
    },
    setModel(model: 'default' | 'slim') {
      viewer.playerObject.skin.modelType = model;
    },
    setPose(pose: 'idle' | 'walk' | 'run') {
      if (pose === 'idle') viewer.animation = new IdleAnimation();
      else if (pose === 'run') viewer.animation = new RunningAnimation();
      else viewer.animation = new WalkingAnimation();
    },
    setQuality(tier: QualityTier) {
      if (tier === 'lightweight') destroy();
    },
    destroy,
  };
}
