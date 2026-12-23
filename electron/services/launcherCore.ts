import path from 'path';

export interface McRule {
  action: 'allow' | 'disallow';
  os?: {
    name?: string;
    arch?: string;
    version?: string;
  };
  features?: Record<string, boolean>;
}

export interface McLibraryArtifact {
  path?: string;
  url?: string;
  sha1?: string;
  size?: number;
}

export interface McLibraryEntry {
  name: string;
  url?: string;
  rules?: McRule[];
  downloads?: {
    artifact?: McLibraryArtifact;
    classifiers?: Record<string, McLibraryArtifact>;
  };
  natives?: Record<string, string>;
}

export type McArgItem =
  | string
  | {
      rules?: McRule[];
      value: string | string[];
    };

export interface RawMinecraftVersionJson {
  id: string;
  inheritsFrom?: string;
  jar?: string;
  type?: string;
  mainClass?: string;
  minecraftArguments?: string;
  arguments?: {
    game?: McArgItem[];
    jvm?: McArgItem[];
  };
  assetIndex?: {
    id: string;
    sha1: string;
    size: number;
    url: string;
  };
  assets?: string;
  downloads?: {
    client?: {
      sha1: string;
      size: number;
      url: string;
    };
  };
  javaVersion?: {
    component?: string;
    majorVersion?: number;
  };
  libraries?: McLibraryEntry[];
}

export interface MergedMinecraftVersionJson extends RawMinecraftVersionJson {
  baseGameVersion: string;
  resolvedJarId: string;
  libraries: McLibraryEntry[];
  resolvedJvmArgs: McArgItem[];
  resolvedGameArgs: McArgItem[];
}

/**
 * Evaluates Mojang `rules` array for the target platform (defaults to Windows x64).
 */
export function isMojangRuleAllowed(
  rules: McRule[] | undefined,
  opts: { osName?: string; osArch?: string; features?: Record<string, boolean> } = {}
): boolean {
  if (!rules || rules.length === 0) return true;

  const targetOs = (opts.osName || 'windows').toLowerCase();
  const targetArch = (opts.osArch || 'x64').toLowerCase();
  const activeFeatures = opts.features || {};

  let allowed = false;
  for (const rule of rules) {
    let matches = true;
    if (rule.os) {
      if (rule.os.name && rule.os.name.toLowerCase() !== targetOs) {
        matches = false;
      }
      if (rule.os.arch && rule.os.arch.toLowerCase() !== targetArch) {
        matches = false;
      }
    }
    if (rule.features) {
      for (const [fKey, fVal] of Object.entries(rule.features)) {
        if (Boolean(activeFeatures[fKey]) !== Boolean(fVal)) {
          matches = false;
          break;
        }
      }
    }
    if (matches) {
      allowed = rule.action === 'allow';
    }
  }
  return allowed;
}

/**
 * Converts a Maven coordinate (`group:artifact:version[:classifier][@ext]`) into a relative POSIX path.
 */
export function mavenCoordinateToRelativePath(coord: string): string {
  const [mainPart, extRaw] = coord.split('@');
  const ext = extRaw || 'jar';
  const parts = mainPart.split(':');
  if (parts.length < 3) {
    throw new Error(`Invalid Maven coordinate: ${coord}`);
  }
  const groupPath = parts[0].replace(/\./g, '/');
  const artifact = parts[1];
  const version = parts[2];
  const classifier = parts[3] ? `-${parts[3]}` : '';
  return `${groupPath}/${artifact}/${version}/${artifact}-${version}${classifier}.${ext}`;
}

/**
 * Merges a child loader JSON (Fabric / Forge / NeoForge / Quilt) onto its parent Vanilla JSON (`inheritsFrom`).
 */
export function mergeVersionJsonChain(chainRootFirst: RawMinecraftVersionJson[]): MergedMinecraftVersionJson {
  if (chainRootFirst.length === 0) {
    throw new Error('Cannot merge empty version JSON chain.');
  }

  let merged: RawMinecraftVersionJson = JSON.parse(JSON.stringify(chainRootFirst[0]));
  for (let i = 1; i < chainRootFirst.length; i++) {
    const child = chainRootFirst[i];
    const combinedLibs = [...(child.libraries || []), ...(merged.libraries || [])];
    const combinedGameArgs = [
      ...(merged.arguments?.game || []),
      ...(child.arguments?.game || []),
    ];
    const combinedJvmArgs = [
      ...(merged.arguments?.jvm || []),
      ...(child.arguments?.jvm || []),
    ];

    merged = {
      ...merged,
      ...child,
      libraries: combinedLibs,
      arguments: {
        game: combinedGameArgs,
        jvm: combinedJvmArgs,
      },
      assetIndex: child.assetIndex || merged.assetIndex,
      downloads: child.downloads || merged.downloads,
      javaVersion: child.javaVersion || merged.javaVersion,
      mainClass: child.mainClass || merged.mainClass,
      minecraftArguments: child.minecraftArguments || merged.minecraftArguments,
    };
  }

  // Deduplicate Maven libraries while keeping highest-priority child overrides
  const seenGroupArtifact = new Map<string, McLibraryEntry>();
  const dedupedLibs: McLibraryEntry[] = [];
  for (const lib of merged.libraries || []) {
    if (!isMojangRuleAllowed(lib.rules)) continue;
    const parts = (lib.name || '').split(':');
    const key =
      parts.length >= 4
        ? `${parts[0]}:${parts[1]}:${parts[3]}`
        : `${parts[0] || ''}:${parts[1] || lib.name}`;
    if (!seenGroupArtifact.has(key)) {
      seenGroupArtifact.set(key, lib);
      dedupedLibs.push(lib);
    }
  }

  const root = chainRootFirst[0];
  const leaf = chainRootFirst[chainRootFirst.length - 1];

  return {
    ...merged,
    baseGameVersion: root.id,
    resolvedJarId: leaf.jar || root.id,
    libraries: dedupedLibs,
    resolvedJvmArgs: merged.arguments?.jvm || [],
    resolvedGameArgs: merged.arguments?.game || [],
  };
}

/**
 * Resolves placeholder variables and OS rules inside JVM and Game CLI argument arrays.
 */
export function buildLaunchCliArguments(params: {
  merged: MergedMinecraftVersionJson;
  librariesDir: string;
  nativesDir: string;
  clientJarPath: string;
  assetsDir: string;
  gameDir: string;
  ramAllocationMB: number;
  username: string;
  uuid: string;
  accessToken: string;
  userType: 'msa' | 'legacy';
  quickPlayServer?: { host: string; port: number };
}): string[] {
  const {
    merged,
    librariesDir,
    nativesDir,
    clientJarPath,
    assetsDir,
    gameDir,
    ramAllocationMB,
    username,
    uuid,
    accessToken,
    userType,
    quickPlayServer,
  } = params;

  const cpEntries: string[] = [];
  for (const lib of merged.libraries) {
    const relPath =
      lib.downloads?.artifact?.path || mavenCoordinateToRelativePath(lib.name);
    const fullPath = path.join(librariesDir, relPath.replace(/\//g, path.sep));
    if (!cpEntries.includes(fullPath)) {
      cpEntries.push(fullPath);
    }
  }
  if (!cpEntries.includes(clientJarPath)) {
    cpEntries.push(clientJarPath);
  }

  const classpath = cpEntries.join(path.delimiter);
  const sep = path.sep;
  const assetIndexId = merged.assetIndex?.id || merged.assets || merged.baseGameVersion;

  const vars: Record<string, string> = {
    auth_player_name: username,
    version_name: merged.id,
    game_directory: gameDir,
    assets_root: assetsDir,
    game_assets: assetsDir,
    assets_index_name: assetIndexId,
    auth_uuid: uuid,
    auth_access_token: accessToken,
    user_type: userType,
    version_type: merged.type || 'release',
    user_properties: '{}',
    natives_directory: nativesDir,
    launcher_name: 'SculkDock',
    launcher_version: '1.0.4',
    classpath,
    library_directory: librariesDir,
    classpath_separator: path.delimiter,
  };

  const replaceVars = (raw: string): string => {
    let out = raw.replace(/\$\{([A-Za-z0-9_]+)\}/g, (_m, k) =>
      vars[k] !== undefined ? vars[k] : _m
    );
    // Normalize Windows library separator quirks in Forge/NeoForge JVM args
    if (sep === '\\' && out.includes('${library_directory}')) {
      out = out.replace(/\$\{library_directory\}/g, librariesDir);
    }
    return out;
  };

  const expandArgItems = (items: McArgItem[]): string[] => {
    const out: string[] = [];
    for (const item of items) {
      if (typeof item === 'string') {
        out.push(replaceVars(item));
      } else if (isMojangRuleAllowed(item.rules)) {
        const vals = Array.isArray(item.value) ? item.value : [item.value];
        for (const v of vals) {
          out.push(replaceVars(v));
        }
      }
    }
    return out;
  };

  const ramMB = Math.max(1024, Math.min(32768, Math.round(ramAllocationMB || 4096)));
  const finalArgs: string[] = [
    `-Xmx${ramMB}M`,
    `-Xms${Math.min(256, ramMB)}M`,
    '-XX:+UnlockExperimentalVMOptions',
    '-XX:+UseG1GC',
    '-XX:G1NewSizePercent=20',
    '-XX:G1ReservePercent=15',
    '-XX:MaxGCPauseMillis=50',
    `-XX:G1HeapRegionSize=${ramMB <= 4096 ? '8M' : ramMB <= 8192 ? '16M' : '32M'}`,
    '-XX:+CompactStrings',
  ];

  const jvmArgs = expandArgItems(merged.resolvedJvmArgs);
  if (jvmArgs.length > 0) {
    finalArgs.push(...jvmArgs);
  } else {
    finalArgs.push(
      `-Djava.library.path=${nativesDir}`,
      '-Dminecraft.launcher.brand=SculkDock',
      '-Dminecraft.launcher.version=1.0.4',
      '-cp',
      classpath
    );
  }

  // Ensure -Djava.library.path & -cp are always set cleanly even on partial loader templates
  if (!finalArgs.some((a) => a.startsWith('-Djava.library.path='))) {
    finalArgs.push(`-Djava.library.path=${nativesDir}`);
  }
  if (!finalArgs.includes('-cp') && !finalArgs.includes('-classpath')) {
    finalArgs.push('-cp', classpath);
  }

  finalArgs.push(merged.mainClass || 'net.minecraft.client.main.Main');

  if (merged.resolvedGameArgs.length > 0) {
    finalArgs.push(...expandArgItems(merged.resolvedGameArgs));
  } else if (merged.minecraftArguments) {
    const legacyTokens = merged.minecraftArguments
      .split(/\s+/)
      .filter(Boolean)
      .map(replaceVars);
    finalArgs.push(...legacyTokens);
  }

  // Direct Co-Op server join support (1.20+ QuickPlay + pre-1.20 --server/--port fallback)
  if (quickPlayServer && quickPlayServer.host) {
    const hostPort = `${quickPlayServer.host}:${quickPlayServer.port || 25565}`;
    const mcMajorMinorMatch = merged.baseGameVersion.match(/^1\.(\d+)/);
    const minor = mcMajorMinorMatch ? Number(mcMajorMinorMatch[1]) : 21;
    if (minor >= 20) {
      finalArgs.push('--quickPlayMultiplayer', hostPort);
    } else {
      finalArgs.push('--server', quickPlayServer.host, '--port', String(quickPlayServer.port || 25565));
    }
  }

  return finalArgs;
}
