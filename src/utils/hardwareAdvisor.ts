import {
  ModLoader,
  ModSearchResult,
  ModpackFitBadge,
  ModpackPlaystyle,
  PresetBundle,
  ScoredModpackHit,
  SystemBundleRecommendation,
  SystemHardwareProfile,
  SystemModpackFit,
  SystemTier,
} from '../types';

export interface RawHardwareInput {
  totalRamBytes: number;
  freeRamBytes: number;
  cpuModel: string;
  cpuCores: number;
  cpuThreads: number;
  gpuName: string;
  gpuVendor?: string;
  estimatedVramGB?: number;
  osPlatform: string;
  arch: string;
}

const INTEGRATED_GPU_RE =
  /\b(uhd|hd graphics|iris xe|iris plus|vega\s*[3678]?|radeon\s*\(tm\)\s*graphics|apple\s*m[1-4]|microsoft basic|llvmpipe|swiftshader|virtio|virtualbox)\b/i;

const DEDICATED_GPU_RE =
  /\b(nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|arc\s*a\d+|rx\s*\d{3,4}|xt\b)/i;

const ULTRA_GPU_RE =
  /\b(rtx\s*(3080|3090|4070|4080|4090|5070|5080|5090)|rx\s*(6800|6900|6950|7800|7900|9070)|m[234]\s*(pro|max|ultra))\b/i;

const HIGH_GPU_RE =
  /\b(rtx\s*(2060|2070|2080|3060|3070|4050|4060)|gtx\s*(1660|1070|1080)|rx\s*(5700|6600|6700|7600|7700)|arc\s*a7\d0)\b/i;

const TIER_ORDER: Record<SystemTier, number> = {
  potato: 0,
  low: 1,
  mid: 2,
  high: 3,
  ultra: 4,
};

/**
 * Normalizes raw OS/CPU/GPU readings into a deterministic SystemHardwareProfile
 * with safe -Xmx JVM allocation bounds and shader capability classification.
 */
export function buildHardwareProfile(raw: RawHardwareInput): SystemHardwareProfile {
  const totalRamGB = Math.max(2, Math.round((raw.totalRamBytes / (1024 * 1024 * 1024)) * 10) / 10);
  const freeRamGB = Math.max(0.5, Math.round((raw.freeRamBytes / (1024 * 1024 * 1024)) * 10) / 10);
  const cleanGpu = (raw.gpuName || 'Standard Display Adapter').trim();
  const gpuVendor =
    raw.gpuVendor ||
    (/nvidia/i.test(cleanGpu)
      ? 'NVIDIA'
      : /amd|radeon/i.test(cleanGpu)
      ? 'AMD'
      : /intel/i.test(cleanGpu)
      ? 'Intel'
      : /apple/i.test(cleanGpu)
      ? 'Apple'
      : 'System');

  const isDedicatedGpu =
    DEDICATED_GPU_RE.test(cleanGpu) ||
    (!INTEGRATED_GPU_RE.test(cleanGpu) && (raw.estimatedVramGB || 0) >= 3);

  const isUltraGpu = ULTRA_GPU_RE.test(cleanGpu) || (raw.estimatedVramGB || 0) >= 10;
  const isHighGpu = isUltraGpu || HIGH_GPU_RE.test(cleanGpu) || (raw.estimatedVramGB || 0) >= 6;

  let tier: SystemTier = 'mid';
  if (totalRamGB <= 5 || raw.cpuThreads <= 2) {
    tier = 'potato';
  } else if (totalRamGB <= 9 || (!isDedicatedGpu && totalRamGB < 15)) {
    tier = 'low';
  } else if (totalRamGB >= 30 && raw.cpuThreads >= 12 && isUltraGpu) {
    tier = 'ultra';
  } else if (totalRamGB >= 15 && raw.cpuThreads >= 8 && isHighGpu) {
    tier = 'high';
  } else if (totalRamGB >= 15 || (totalRamGB >= 11 && isDedicatedGpu)) {
    tier = 'mid';
  } else {
    tier = 'low';
  }

  const tierLabels: Record<SystemTier, string> = {
    potato: 'Potato / Entry Legacy',
    low: 'Budget / Integrated GPU',
    mid: 'Mid-Range Balanced',
    high: 'High-End Gaming PC',
    ultra: 'Enthusiast RTX / Heavy Rig',
  };

  // Safe JVM heap formula: never starve OS (leave at least 2.5-4 GB headroom)
  const rawSafeMb = Math.max(1536, Math.floor((totalRamGB - (totalRamGB <= 8 ? 2.5 : 4)) * 1024));
  const clampedSafeMb = Math.min(12288, Math.floor(rawSafeMb / 512) * 512);
  const recommendedByTier: Record<SystemTier, number> = {
    potato: 2048,
    low: 3584,
    mid: 6144,
    high: 8192,
    ultra: 10240,
  };
  const recommendedJvmRamMB = Math.min(clampedSafeMb, recommendedByTier[tier]);

  const supportsShaders = tier !== 'potato' && (isDedicatedGpu || tier === 'mid' || tier === 'high' || tier === 'ultra');
  const recommendedShaderTier: SystemHardwareProfile['recommendedShaderTier'] =
    tier === 'ultra' || tier === 'high'
      ? 'heavy'
      : tier === 'mid' && isDedicatedGpu
      ? 'medium'
      : tier !== 'potato'
      ? 'light'
      : 'none';

  const highlights: string[] = [
    `${totalRamGB.toFixed(0)} GB system RAM (${recommendedJvmRamMB / 1024} GB safe -Xmx target)`,
    `${raw.cpuThreads} CPU threads detected`,
    isDedicatedGpu ? `Dedicated GPU ready (${cleanGpu})` : `Integrated graphics (${cleanGpu})`,
  ];

  const warnings: string[] = [];
  if (totalRamGB <= 6) {
    warnings.push('Low system RAM: avoid heavy 150+ mod kitchen-sink packs and high-res resource packs.');
  }
  if (!isDedicatedGpu) {
    warnings.push('Integrated GPU detected: stick to Sodium/Iris light shaders or pure FPS optimization.');
  }
  if (freeRamGB < 2.2) {
    warnings.push(`Only ${freeRamGB.toFixed(1)} GB RAM currently free — close background browser tabs before launching heavy packs.`);
  }

  return {
    totalRamGB,
    freeRamGB,
    cpuModel: raw.cpuModel || 'Desktop Processor',
    cpuCores: Math.max(1, raw.cpuCores),
    cpuThreads: Math.max(1, raw.cpuThreads),
    gpuName: cleanGpu,
    gpuVendor,
    isDedicatedGpu,
    estimatedVramGB: raw.estimatedVramGB,
    osPlatform: raw.osPlatform,
    arch: raw.arch,
    tier,
    tierLabel: tierLabels[tier],
    recommendedJvmRamMB,
    maxSafeJvmRamMB: Math.max(recommendedJvmRamMB, clampedSafeMb),
    supportsShaders,
    recommendedShaderTier,
    highlights,
    warnings,
    detectedAt: new Date().toISOString(),
  };
}

export interface ModpackScoreInput {
  title: string;
  description?: string;
  categories?: string[];
  modCount?: number;
  explicitMinRamMB?: number;
  hasShaders?: boolean;
}

/**
 * Classifies playstyle & scores compatibility of a modpack or preset against a SystemHardwareProfile.
 */
export function classifyModpackPlaystyle(input: ModpackScoreInput): ModpackPlaystyle {
  const hay = `${input.title} ${input.description || ''} ${(input.categories || []).join(' ')}`.toLowerCase();
  if (
    /\b(shader|iris|complementary|bsl|seus|photoreal|visuals|rtx|graphics|fabulously)\b/.test(hay) ||
    input.hasShaders
  ) {
    return 'shaders';
  }
  if (
    /\b(all the mods|kitchen|heavy|quests|tech|magic|create|rpg|rlcraft|dawncraft|prominence|cobblemon|atm\d*|better mc)\b/.test(
      hay
    ) ||
    (input.modCount || 0) >= 120
  ) {
    return 'heavy_modded';
  }
  if (/\b(optimization|fps|performance|potato|boost|simply optimized|additive|sop|smooth)\b/.test(hay)) {
    return 'fps';
  }
  return 'vanilla_plus';
}

export function scoreModpackFit(
  hw: SystemHardwareProfile,
  input: ModpackScoreInput
): SystemModpackFit {
  const hay = `${input.title} ${input.description || ''} ${(input.categories || []).join(' ')}`.toLowerCase();
  const playstyle = classifyModpackPlaystyle(input);

  // Estimate RAM requirement from mod count + pack keywords
  let estimatedRamMB = input.explicitMinRamMB || 0;
  if (!estimatedRamMB) {
    if (typeof input.modCount === 'number' && input.modCount > 0) {
      if (input.modCount <= 25) estimatedRamMB = 2048;
      else if (input.modCount <= 80) estimatedRamMB = 4096;
      else if (input.modCount <= 170) estimatedRamMB = 6144;
      else if (input.modCount <= 280) estimatedRamMB = 8192;
      else estimatedRamMB = 10240;
    } else if (/\b(potato|ultra.?light|minimal|fps|simply optimized|additive|performance)\b/.test(hay)) {
      estimatedRamMB = 2048;
    } else if (/\b(all the mods|atm\d+|rlcraft|dawncraft|prominence|kitchen.?sink|heavy|250\+|300\+|400\+)\b/.test(hay)) {
      estimatedRamMB = 8192;
    } else if (/\b(create|cobblemon|rpg|magic|adventure|better mc|bmc\d*)\b/.test(hay)) {
      estimatedRamMB = 6144;
    } else if (playstyle === 'shaders' || /\b(fabulously optimized|complementary|bsl)\b/.test(hay)) {
      estimatedRamMB = 4096;
    } else {
      estimatedRamMB = 3072;
    }
  }

  const reasons: string[] = [];
  let fitScore = 92;

  // Compare against user's safe JVM headroom
  const ramRatio = estimatedRamMB / Math.max(1536, hw.maxSafeJvmRamMB);
  if (ramRatio > 1.25) {
    fitScore -= 55;
    reasons.push(
      `Needs ~${(estimatedRamMB / 1024).toFixed(0)} GB heap, exceeding your ${Math.round(
        hw.maxSafeJvmRamMB / 1024
      )} GB safe headroom.`
    );
  } else if (ramRatio > 0.98) {
    fitScore -= 24;
    reasons.push(
      `Pushes close to your ${Math.round(hw.maxSafeJvmRamMB / 1024)} GB max safe -Xmx RAM.`
    );
  } else {
    reasons.push(`Comfortable RAM headroom (${(estimatedRamMB / 1024).toFixed(1)} GB est. vs ${hw.totalRamGB.toFixed(0)} GB PC).`);
  }

  // GPU & shader penalty
  const isHeavyShaderPack =
    playstyle === 'shaders' && /\b(heavy|ultra|seus|ptgi|distant horizons|photoreal)\b/.test(hay);
  if (isHeavyShaderPack && !hw.isDedicatedGpu) {
    fitScore -= 35;
    reasons.push('Heavy shader pipeline needs a dedicated GPU for smooth 60+ FPS.');
  } else if (playstyle === 'shaders' && hw.tier === 'potato') {
    fitScore -= 40;
    reasons.push('Potato/entry specs perform better with pure Sodium FPS optimization.');
  } else if (playstyle === 'shaders' && hw.isDedicatedGpu) {
    fitScore = Math.min(100, fitScore + 5);
    reasons.push(`Dedicated ${hw.gpuVendor} GPU handles shaders cleanly.`);
  }

  // Heavy CPU thread demand check
  if (playstyle === 'heavy_modded' && hw.cpuThreads <= 4) {
    fitScore -= 18;
    reasons.push(`Dense worldgen & AI ticks may dip on ${hw.cpuThreads} CPU threads.`);
  }

  // Bonus when lightweight FPS pack runs on lower specs
  if (playstyle === 'fps' && (hw.tier === 'potato' || hw.tier === 'low')) {
    fitScore = Math.min(100, fitScore + 6);
    reasons.push('Designed specifically to maximize FPS on entry/mid hardware.');
  }

  fitScore = Math.max(15, Math.min(100, fitScore));

  let fitBadge: ModpackFitBadge = 'perfect';
  let fitLabel = `Ideal for ${hw.tierLabel.split('/')[0].trim()}`;

  if (fitScore < 48) {
    fitBadge = 'not_recommended';
    fitLabel = `Too Heavy (${(estimatedRamMB / 1024).toFixed(0)}GB+ Needed)`;
  } else if (fitScore < 68) {
    fitBadge = 'heavy';
    fitLabel = `Heavy · Lower Render/Shadows`;
  } else if (fitScore < 82) {
    fitBadge = 'playable';
    fitLabel = `Playable · ~${(estimatedRamMB / 1024).toFixed(0)}GB RAM`;
  } else {
    fitBadge = 'perfect';
    fitLabel = `Fits Your ${hw.totalRamGB.toFixed(0)}GB PC (${(estimatedRamMB / 1024).toFixed(0)}GB)`;
  }

  return {
    fitScore,
    fitBadge,
    fitLabel,
    estimatedRamMB,
    estimatedModCount: input.modCount,
    reasons,
  };
}

/**
 * Generates system-ranked curated bundles tailored to the user's detected tier and chosen playstyle.
 */
export function buildCuratedRecommendations(
  hw: SystemHardwareProfile,
  activeLoader: ModLoader
): SystemBundleRecommendation[] {
  const effectiveLoader: Exclude<ModLoader, 'all'> =
    activeLoader === 'all' ? 'fabric' : activeLoader;

  const catalog: Array<{
    bundle: PresetBundle;
    playstyle: ModpackPlaystyle;
    targetTiers: SystemTier[];
    minRamMB: number;
    recommendedRamMB: number;
    shaderHint?: string;
    hasShaders?: boolean;
  }> = [
    {
      bundle: {
        id: 'ultra-potato-fps',
        title: 'Potato & Laptop FPS Rescue',
        subtitle: 'Maximum FPS gain · Minimal memory footprint (~2 GB RAM)',
        description:
          'Aggressive rendering, entity culling, and RAM deduplication engineered for 4–8 GB laptops and integrated graphics.',
        targetLoader: effectiveLoader,
        modSlugs: ['sodium', 'lithium', 'ferrite-core', 'entityculling', 'immediatelyfast'],
        modNames: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling', 'ImmediatelyFast'],
        badge: 'Max FPS',
      },
      playstyle: 'fps',
      targetTiers: ['potato', 'low', 'mid'],
      minRamMB: 2048,
      recommendedRamMB: 2560,
      shaderHint: 'Shaders disabled by default for maximum FPS stability.',
    },
    {
      bundle: {
        id: 'fps-booster',
        title: 'Balanced FPS Booster Stack',
        subtitle: 'Smooth chunk loading & zero micro-stutters',
        description:
          'Battle-tested Sodium + Lithium + FerriteCore + Entity Culling stack replacing vanilla rendering without changing gameplay.',
        targetLoader: effectiveLoader,
        modSlugs: ['sodium', 'lithium', 'ferrite-core', 'entityculling'],
        modNames: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling'],
        badge: 'Optimization',
      },
      playstyle: 'fps',
      targetTiers: ['low', 'mid', 'high', 'ultra'],
      minRamMB: 2048,
      recommendedRamMB: 4096,
    },
    {
      bundle: {
        id: 'shaders-ready',
        title: hw.isDedicatedGpu ? 'RTX / GPU Shaders Ready' : 'Lightweight Shaders Starter',
        subtitle: hw.isDedicatedGpu
          ? 'Iris + Sodium tuned for Complementary / BSL shaders'
          : 'Iris + Sodium tuned for low-overhead shaders on iGPU',
        description: hw.isDedicatedGpu
          ? 'Full Sodium + Iris + Lithium pipeline ready for crisp water reflections, volumetric clouds, and dynamic shadows.'
          : 'Lightweight Iris + Sodium + FerriteCore base tuned for low-preset shaders like MakeUp or Miniature.',
        targetLoader: effectiveLoader,
        modSlugs: ['sodium', 'iris', 'lithium', 'ferrite-core'],
        modNames: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore'],
        badge: 'Shaders',
      },
      playstyle: 'shaders',
      targetTiers: ['mid', 'high', 'ultra'],
      minRamMB: 4096,
      recommendedRamMB: hw.isDedicatedGpu ? 6144 : 4096,
      shaderHint:
        hw.recommendedShaderTier === 'heavy'
          ? 'Pairs well with Complementary Unbound / BSL Ultra'
          : hw.recommendedShaderTier === 'medium'
          ? 'Pairs best with Complementary Reimagined (Medium)'
          : 'Use Lightweight shader presets (MakeUp UltraFast · Low)',
      hasShaders: true,
    },
    {
      bundle: {
        id: 'essential-qol',
        title: 'Vanilla+ QoL Essentials',
        subtitle: 'Clean survival UI, saturation & inventory speed',
        description:
          'Preserves classic Minecraft feel while adding Sodium speed, AppleSkin hunger overlays, Mod Menu, and Mouse Tweaks.',
        targetLoader: effectiveLoader,
        modSlugs: ['sodium', 'lithium', 'appleskin', 'modmenu', 'mouse-tweaks'],
        modNames: ['Sodium', 'Lithium', 'AppleSkin', 'Mod Menu', 'Mouse Tweaks'],
        badge: 'Vanilla+',
      },
      playstyle: 'vanilla_plus',
      targetTiers: ['low', 'mid', 'high', 'ultra'],
      minRamMB: 3072,
      recommendedRamMB: 4096,
    },
    {
      bundle: {
        id: 'heavy-explorer',
        title: 'High-End World & Visual Overhaul',
        subtitle: 'Built for 16 GB+ PCs & dedicated GPUs (~8 GB Heap)',
        description:
          'Expansive world polish with Iris shaders support, Cloth Config, Mod Menu, Lithium, and Entity Culling for powerhouse rigs.',
        targetLoader: effectiveLoader,
        modSlugs: ['sodium', 'iris', 'lithium', 'ferrite-core', 'entityculling', 'cloth-config', 'modmenu'],
        modNames: ['Sodium', 'Iris Shaders', 'Lithium', 'FerriteCore', 'Entity Culling', 'Cloth Config', 'Mod Menu'],
        badge: 'High-End',
      },
      playstyle: 'heavy_modded',
      targetTiers: ['high', 'ultra'],
      minRamMB: 6144,
      recommendedRamMB: 8192,
      shaderHint: 'Includes Iris Shaders pipeline + Cloth Config for modpack expansion',
      hasShaders: true,
    },
  ];

  const scored = catalog.map((item) => {
    const fit = scoreModpackFit(hw, {
      title: item.bundle.title,
      description: item.bundle.description,
      modCount: item.bundle.modSlugs.length,
      explicitMinRamMB: item.minRamMB,
      hasShaders: item.hasShaders,
    });
    const tierHit = item.targetTiers.includes(hw.tier);
    return {
      bundle: item.bundle,
      playstyle: item.playstyle,
      targetTiers: item.targetTiers,
      recommendedRamMB: Math.min(hw.maxSafeJvmRamMB, item.recommendedRamMB),
      shaderHint: item.shaderHint,
      fit,
      isTopPickForPc: tierHit && fit.fitBadge === 'perfect',
      _sortRank: (tierHit ? 100 : 0) + fit.fitScore - Math.abs(TIER_ORDER[hw.tier] - TIER_ORDER[item.targetTiers[0]]),
    };
  });

  scored.sort((a, b) => b._sortRank - a._sortRank);

  // Guarantee exactly one highlighted top pick first
  let topAssigned = false;
  return scored.map(({ _sortRank, ...rest }) => {
    const pick = !topAssigned && (rest.isTopPickForPc || rest.fit.fitBadge !== 'not_recommended');
    if (pick) topAssigned = true;
    return {
      ...rest,
      isTopPickForPc: pick,
    };
  });
}

/**
 * Scores & ranks live Modrinth modpack search hits according to the user's PC specs.
 */
export function scoreLiveModpacks(
  hw: SystemHardwareProfile,
  hits: ModSearchResult[]
): ScoredModpackHit[] {
  return hits
    .map((mod) => {
      const playstyleTag = classifyModpackPlaystyle({
        title: mod.title,
        description: mod.description,
        categories: mod.categories,
      });
      const fit = scoreModpackFit(hw, {
        title: mod.title,
        description: mod.description,
        categories: mod.categories,
      });
      return { mod, fit, playstyleTag };
    })
    .sort((a, b) => b.fit.fitScore - a.fit.fitScore || b.mod.downloads - a.mod.downloads);
}

export function getFitBadgeClasses(badge: ModpackFitBadge): string {
  switch (badge) {
    case 'perfect':
      return 'bg-[#193b14]/95 text-[#55ff55] border-[#3d7a31]';
    case 'playable':
      return 'bg-[#102935]/95 text-[#55ffff] border-[#266075]';
    case 'heavy':
      return 'bg-[#36290c]/95 text-[#ffaa00] border-[#8c6419]';
    case 'not_recommended':
      return 'bg-[#3d1414]/95 text-[#ff5555] border-[#8b2b2b]';
  }
}
