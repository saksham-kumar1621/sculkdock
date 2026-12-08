import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import {
  ModLoader,
  ModVersion,
  InstalledMod,
  ConflictIssue,
  CrashLogFinding,
  HealthScanReport,
  CompatibilityCheckResult,
} from '../../src/types';
import { ModrinthClient } from './modrinthClient';

interface ParsedJarMetadata {
  fileName: string;
  filePath: string;
  enabled: boolean;
  corrupted: boolean;
  detectedLoaders: ModLoader[];
  modIds: string[];
  displayName: string;
  version?: string;
  mcConstraint?: string;
  requiredDeps: string[];
  breaksIds: string[];
}

const KNOWN_MODRINTH_DEPENDENCY_SLUGS: Record<string, { slug: string; name: string }> = {
  'fabric-api': { slug: 'fabric-api', name: 'Fabric API' },
  fabric: { slug: 'fabric-api', name: 'Fabric API' },
  'fabric-language-kotlin': { slug: 'fabric-language-kotlin', name: 'Fabric Language Kotlin' },
  'cloth-config': { slug: 'cloth-config', name: 'Cloth Config API' },
  'cloth-config2': { slug: 'cloth-config', name: 'Cloth Config API' },
  architectury: { slug: 'architectury-api', name: 'Architectury API' },
  modmenu: { slug: 'modmenu', name: 'Mod Menu' },
  indium: { slug: 'indium', name: 'Indium' },
  sodium: { slug: 'sodium', name: 'Sodium' },
  yacl: { slug: 'yacl', name: 'YetAnotherConfigLib' },
  yet_another_config_lib_v3: { slug: 'yacl', name: 'YetAnotherConfigLib' },
  geckolib: { slug: 'geckolib', name: 'GeckoLib' },
  curios: { slug: 'curios', name: 'Curios API' },
};

const BUILTIN_PROVIDED_IDS = new Set([
  'minecraft',
  'java',
  'fabricloader',
  'fabric-loader',
  'quilt_loader',
  'forge',
  'neoforge',
  'mixinextras',
]);

const KNOWN_INCOMPATIBLE_PAIRS: Array<[string, string, string]> = [
  ['optifine', 'sodium', 'OptiFine conflicts directly with Sodium rendering engine.'],
  ['optifine', 'iris', 'OptiFine conflicts with Iris Shaders.'],
  ['sodium', 'rubidium', 'Sodium and Rubidium provide duplicate rendering engines.'],
  ['sodium', 'embeddium', 'Sodium and Embeddium provide duplicate rendering engines.'],
];

export class CrashDoctorService {
  private modrinthClient: ModrinthClient;

  constructor(modrinthClient: ModrinthClient) {
    this.modrinthClient = modrinthClient;
  }

  /**
   * Reads inside a .jar (or .jar.disabled) archive to extract mod IDs, loader, and dependency declarations.
   */
  public inspectJarFile(filePath: string): ParsedJarMetadata {
    const fileName = path.basename(filePath);
    const enabled = !fileName.endsWith('.disabled');
    const cleanBaseName = fileName.replace(/(\.jar)(\.disabled)?$/i, '');

    const meta: ParsedJarMetadata = {
      fileName,
      filePath,
      enabled,
      corrupted: false,
      detectedLoaders: [],
      modIds: [],
      displayName: cleanBaseName,
      requiredDeps: [],
      breaksIds: [],
    };

    try {
      const zip = new AdmZip(filePath);
      const entries = zip.getEntries();

      const fabricEntry = entries.find((e) => e.entryName === 'fabric.mod.json');
      const quiltEntry = entries.find((e) => e.entryName === 'quilt.mod.json');
      const neoforgeToml = entries.find((e) => e.entryName === 'META-INF/neoforge.mods.toml');
      const forgeToml = entries.find((e) => e.entryName === 'META-INF/mods.toml');

      if (fabricEntry) {
        meta.detectedLoaders.push('fabric');
        try {
          const json = JSON.parse(fabricEntry.getData().toString('utf8'));
          if (json.id) meta.modIds.push(String(json.id).toLowerCase());
          if (json.name) meta.displayName = String(json.name);
          if (json.version) meta.version = String(json.version);
          if (json.depends && typeof json.depends === 'object') {
            for (const [depId, constraint] of Object.entries(json.depends)) {
              const lowerDep = depId.toLowerCase();
              if (lowerDep === 'minecraft') {
                meta.mcConstraint = Array.isArray(constraint)
                  ? constraint.join(' ')
                  : String(constraint);
              } else if (!BUILTIN_PROVIDED_IDS.has(lowerDep)) {
                meta.requiredDeps.push(lowerDep);
              }
            }
          }
          if (json.breaks && typeof json.breaks === 'object') {
            for (const breakId of Object.keys(json.breaks)) {
              meta.breaksIds.push(breakId.toLowerCase());
            }
          }
        } catch {
          // Malformed JSON inside jar
        }
      }

      if (quiltEntry) {
        if (!meta.detectedLoaders.includes('quilt')) meta.detectedLoaders.push('quilt');
        try {
          const json = JSON.parse(quiltEntry.getData().toString('utf8'));
          const q = json.quilt_loader;
          if (q?.id && !meta.modIds.includes(String(q.id).toLowerCase())) {
            meta.modIds.push(String(q.id).toLowerCase());
          }
          if (q?.metadata?.name) meta.displayName = String(q.metadata.name);
          if (q?.version) meta.version = String(q.version);
        } catch {
          // Ignore
        }
      }

      if (neoforgeToml) {
        meta.detectedLoaders.push('neoforge');
        this.parseModsToml(neoforgeToml.getData().toString('utf8'), meta);
      } else if (forgeToml) {
        meta.detectedLoaders.push('forge');
        this.parseModsToml(forgeToml.getData().toString('utf8'), meta);
      }

      if (meta.modIds.length === 0) {
        const guess = cleanBaseName.toLowerCase().split(/[-_]\d/)[0];
        if (guess) meta.modIds.push(guess);
      }
    } catch {
      meta.corrupted = true;
    }

    return meta;
  }

  private parseModsToml(tomlText: string, meta: ParsedJarMetadata) {
    const modIdMatch = tomlText.match(/modId\s*=\s*["']([^"']+)["']/i);
    if (modIdMatch && !meta.modIds.includes(modIdMatch[1].toLowerCase())) {
      meta.modIds.push(modIdMatch[1].toLowerCase());
    }
    const displayMatch = tomlText.match(/displayName\s*=\s*["']([^"']+)["']/i);
    if (displayMatch) {
      meta.displayName = displayMatch[1];
    }
    const verMatch = tomlText.match(/version\s*=\s*["']([^"'$]+)["']/i);
    if (verMatch) {
      meta.version = verMatch[1];
    }
    if (tomlText.toLowerCase().includes('neoforge') && !meta.detectedLoaders.includes('neoforge')) {
      meta.detectedLoaders = meta.detectedLoaders.filter((l) => l !== 'forge');
      meta.detectedLoaders.push('neoforge');
    }
  }

  /**
   * Matches a Fabric/Minecraft version constraint such as `>=1.20.1 <1.21` or `1.19.x` or `~1.20`.
   */
  public matchesVersionConstraint(targetVersion: string, constraint?: string): boolean {
    if (!constraint || !targetVersion) return true;
    const cleanTarget = targetVersion.replace(/\s*\(.*?\)/g, '').trim();
    if (!/^\d+\.\d+/.test(cleanTarget)) return true;

    const targetParts = cleanTarget.split('.').map((n) => parseInt(n, 10) || 0);
    const tokens = constraint.split(/\s+/).filter(Boolean);

    const compare = (a: number[], b: number[]) => {
      const len = Math.max(a.length, b.length, 3);
      for (let i = 0; i < len; i++) {
        const av = a[i] || 0;
        const bv = b[i] || 0;
        if (av !== bv) return av - bv;
      }
      return 0;
    };

    for (const token of tokens) {
      if (token === '*') continue;
      if (token.startsWith('~')) {
        const raw = token.slice(1).replace(/\.x/gi, '.0');
        const parts = raw.split('.').map((n) => parseInt(n, 10) || 0);
        if (targetParts[0] !== parts[0] || targetParts[1] !== parts[1]) return false;
      } else if (token.startsWith('^')) {
        const parts = token.slice(1).split('.').map((n) => parseInt(n, 10) || 0);
        if (targetParts[0] !== parts[0]) return false;
      } else if (token.startsWith('>=')) {
        const parts = token.slice(2).split('.').map((n) => parseInt(n, 10) || 0);
        if (compare(targetParts, parts) < 0) return false;
      } else if (token.startsWith('<=')) {
        const parts = token.slice(2).split('.').map((n) => parseInt(n, 10) || 0);
        if (compare(targetParts, parts) > 0) return false;
      } else if (token.startsWith('>')) {
        const parts = token.slice(1).split('.').map((n) => parseInt(n, 10) || 0);
        if (compare(targetParts, parts) <= 0) return false;
      } else if (token.startsWith('<')) {
        const parts = token.slice(1).split('.').map((n) => parseInt(n, 10) || 0);
        if (compare(targetParts, parts) >= 0) return false;
      } else if (/^\d+\.\d+/.test(token)) {
        const cleanTok = token.replace(/\.x/gi, '');
        if (!cleanTarget.startsWith(cleanTok)) return false;
      }
    }
    return true;
  }

  /**
   * Scans the active instance directory (`mods/`, `shaderpacks/`, `logs/latest.log`, `crash-reports/`),
   * checks JAR compatibility + Modrinth required dependencies, and returns an actionable HealthScanReport.
   */
  public async runHealthScan(
    rootPath: string,
    targetLoader: ModLoader,
    targetGameVersion: string,
    installedMods?: InstalledMod[]
  ): Promise<HealthScanReport> {
    const cleanVersion = targetGameVersion.replace(/\s*\(.*?\)/g, '').trim() || '1.20.1';
    const effectiveLoader: ModLoader = targetLoader === 'all' ? 'fabric' : targetLoader;
    const modsDir = path.join(rootPath, 'mods');
    const issues: ConflictIssue[] = [];

    const jarMetas: ParsedJarMetadata[] = [];
    if (fs.existsSync(modsDir)) {
      const files = fs.readdirSync(modsDir).filter((f) => {
        const lower = f.toLowerCase();
        return lower.endsWith('.jar') || lower.endsWith('.jar.disabled');
      });
      for (const file of files) {
        const fullPath = path.join(modsDir, file);
        const stat = fs.statSync(fullPath);
        if (!stat.isFile()) continue;
        jarMetas.push(this.inspectJarFile(fullPath));
      }
    }

    const activeJars = jarMetas.filter((m) => m.enabled);
    const activeModIdToFiles = new Map<string, ParsedJarMetadata[]>();

    // 1. Inspect corrupted archives, loader mismatches, and MC version mismatches
    for (const jar of activeJars) {
      if (jar.corrupted) {
        issues.push({
          id: `corrupt:${jar.fileName}`,
          type: 'corrupted_archive',
          severity: 'critical',
          title: `Corrupted JAR Archive: ${jar.fileName}`,
          description: 'This archive failed ZIP signature inspection and may crash Minecraft on launch.',
          affectedFiles: [jar.filePath],
          recommendedFix: {
            id: `fix:corrupt:${jar.fileName}`,
            label: `Disable ${jar.fileName}`,
            kind: 'disable_file',
            targetFilePath: jar.filePath,
          },
        });
        continue;
      }

      // Track active IDs for duplicate & dependency checks
      for (const id of jar.modIds) {
        const existing = activeModIdToFiles.get(id) || [];
        existing.push(jar);
        activeModIdToFiles.set(id, existing);
      }

      // Check Loader Compatibility
      if (
        jar.detectedLoaders.length > 0 &&
        !jar.detectedLoaders.includes(effectiveLoader) &&
        !(effectiveLoader === 'quilt' && jar.detectedLoaders.includes('fabric'))
      ) {
        issues.push({
          id: `loader:${jar.fileName}`,
          type: 'loader_mismatch',
          severity: 'critical',
          title: `Loader Mismatch: ${jar.displayName}`,
          description: `Built for ${jar.detectedLoaders.join('/').toUpperCase()}, but active instance runs ${effectiveLoader.toUpperCase()}.`,
          affectedFiles: [jar.filePath],
          recommendedFix: {
            id: `fix:loader:${jar.fileName}`,
            label: `Disable ${jar.displayName}`,
            kind: 'disable_file',
            targetFilePath: jar.filePath,
          },
        });
      }

      // Check Minecraft Version Constraint
      if (jar.mcConstraint && !this.matchesVersionConstraint(cleanVersion, jar.mcConstraint)) {
        issues.push({
          id: `mcver:${jar.fileName}`,
          type: 'mc_version_mismatch',
          severity: 'critical',
          title: `Version Mismatch: ${jar.displayName}`,
          description: `Requires Minecraft ${jar.mcConstraint}, whereas instance targets MC ${cleanVersion}.`,
          affectedFiles: [jar.filePath],
          recommendedFix: {
            id: `fix:mcver:${jar.fileName}`,
            label: `Disable ${jar.displayName}`,
            kind: 'disable_file',
            targetFilePath: jar.filePath,
          },
        });
      }
    }

    // 2. Duplicate Mod IDs
    for (const [modId, list] of activeModIdToFiles.entries()) {
      if (list.length > 1) {
        // Ignore shared Fabric sub-modules from standard API jars unless actual mod duplicate
        if (modId.startsWith('fabric-') && modId !== 'fabric-api') continue;
        const duplicateTarget = list[list.length - 1];
        issues.push({
          id: `dup:${modId}`,
          type: 'duplicate_mod',
          severity: 'critical',
          title: `Duplicate Mod Installed: ${modId}`,
          description: `${list.length} active archives declare mod ID "${modId}": ${list.map((l) => l.fileName).join(', ')}.`,
          affectedFiles: list.map((l) => l.filePath),
          recommendedFix: {
            id: `fix:dup:${modId}`,
            label: `Disable duplicate (${duplicateTarget.fileName})`,
            kind: 'disable_file',
            targetFilePath: duplicateTarget.filePath,
          },
        });
      }
    }

    // 3. Incompatible Mod Pairs
    for (const [a, b, reason] of KNOWN_INCOMPATIBLE_PAIRS) {
      if (activeModIdToFiles.has(a) && activeModIdToFiles.has(b)) {
        const filesA = activeModIdToFiles.get(a)!;
        const filesB = activeModIdToFiles.get(b)!;
        issues.push({
          id: `pair:${a}:${b}`,
          type: 'incompatible_pair',
          severity: 'critical',
          title: `Incompatible Mods: ${a.toUpperCase()} + ${b.toUpperCase()}`,
          description: reason,
          affectedFiles: [...filesA.map((f) => f.filePath), ...filesB.map((f) => f.filePath)],
          recommendedFix: {
            id: `fix:pair:${a}:${b}`,
            label: `Disable ${filesB[0].displayName}`,
            kind: 'disable_file',
            targetFilePath: filesB[0].filePath,
          },
        });
      }
    }

    // 4. Declared Required Dependencies in fabric.mod.json + installedMods metadata
    const activeIdsSet = new Set(activeModIdToFiles.keys());
    const missingDepsDetected = new Map<string, string[]>();

    for (const jar of activeJars) {
      for (const depId of jar.requiredDeps) {
        if (activeIdsSet.has(depId)) continue;
        // Skip internal nested JIJ dependencies often bundled inside Fabric API
        if (depId.startsWith('fabric-') && activeIdsSet.has('fabric-api')) continue;
        const consumers = missingDepsDetected.get(depId) || [];
        consumers.push(jar.displayName);
        missingDepsDetected.set(depId, consumers);
      }
    }

    for (const [depId, consumers] of missingDepsDetected.entries()) {
      const known = KNOWN_MODRINTH_DEPENDENCY_SLUGS[depId];
      if (!known) continue;

      let suggestedVersion: ModVersion | undefined;
      try {
        const candidates = await this.modrinthClient.getProjectVersions(
          known.slug,
          [effectiveLoader],
          [cleanVersion]
        );
        if (candidates.length > 0) suggestedVersion = candidates[0];
      } catch {
        // Offline tolerance
      }

      issues.push({
        id: `missing-dep:${depId}`,
        type: 'missing_dependency',
        severity: 'critical',
        title: `Missing Dependency: ${known.name}`,
        description: `Required by ${consumers.slice(0, 3).join(', ')}${consumers.length > 3 ? ` (+${consumers.length - 3} more)` : ''}. Launching without it causes Exit Code 1.`,
        affectedFiles: [],
        recommendedFix: suggestedVersion
          ? {
              id: `fix:install:${known.slug}`,
              label: `Install ${known.name} (${suggestedVersion.version_number})`,
              kind: 'install_mod',
              projectId: known.slug,
              projectName: known.name,
              suggestedVersion,
            }
          : undefined,
      });
    }

    // 5. Shaderpacks without Shader Loader (Iris / Oculus / OptiFine)
    const shadersDir = path.join(rootPath, 'shaderpacks');
    if (fs.existsSync(shadersDir)) {
      const shaderEntries = fs
        .readdirSync(shadersDir)
        .filter((f) => !f.startsWith('.') && (f.endsWith('.zip') || fs.statSync(path.join(shadersDir, f)).isDirectory()));
      const hasShaderEngine =
        activeIdsSet.has('iris') ||
        activeIdsSet.has('oculus') ||
        activeIdsSet.has('optifine') ||
        (installedMods || []).some((m) =>
          m.enabled && /(iris|oculus|optifine)/i.test(`${m.name} ${m.fileName}`)
        );

      if (shaderEntries.length > 0 && !hasShaderEngine) {
        const shaderModSlug = effectiveLoader === 'forge' || effectiveLoader === 'neoforge' ? 'oculus' : 'iris';
        const shaderModName = shaderModSlug === 'oculus' ? 'Oculus' : 'Iris Shaders';
        let suggestedVersion: ModVersion | undefined;
        try {
          const versions = await this.modrinthClient.getProjectVersions(
            shaderModSlug,
            [effectiveLoader],
            [cleanVersion]
          );
          if (versions.length > 0) suggestedVersion = versions[0];
        } catch {
          // Ignore offline
        }
        issues.push({
          id: 'missing-shader-loader',
          type: 'missing_shader_loader',
          severity: 'warning',
          title: `Shader Packs Installed Without ${shaderModName}`,
          description: `Detected ${shaderEntries.length} shader pack(s) in shaderpacks/, but no active Iris/Oculus shader loader was found.`,
          affectedFiles: [],
          recommendedFix: suggestedVersion
            ? {
                id: `fix:install:${shaderModSlug}`,
                label: `Install ${shaderModName}`,
                kind: 'install_mod',
                projectId: shaderModSlug,
                projectName: shaderModName,
                suggestedVersion,
              }
            : undefined,
        });
      }
    }

    // 5b. Vanilla instance with active mods but zero installed mod loader profiles in versions/
    if (activeJars.length > 0 && targetLoader === 'all') {
      const versionsDir = path.join(rootPath, 'versions');
      let hasAnyModdedProfile = false;
      if (fs.existsSync(versionsDir)) {
        try {
          hasAnyModdedProfile = fs
            .readdirSync(versionsDir)
            .some((d) => /(fabric|quilt|neoforge|forge)/i.test(d));
        } catch {
          hasAnyModdedProfile = false;
        }
      }
      if (!hasAnyModdedProfile) {
        const inferredLoader: Exclude<ModLoader, 'all'> = activeJars.some((j) =>
          j.detectedLoaders.includes('neoforge')
        )
          ? 'neoforge'
          : activeJars.some((j) => j.detectedLoaders.includes('forge'))
          ? 'forge'
          : 'fabric';
        issues.push({
          id: 'missing-mod-loader',
          type: 'loader_mismatch',
          severity: 'critical',
          title: `No Mod Loader Installed (${inferredLoader.toUpperCase()} Required)`,
          description: `You have ${activeJars.length} mod JAR(s) staged, but no ${inferredLoader.toUpperCase()} profile was detected in versions/. Vanilla Minecraft ignores mods/.`,
          affectedFiles: [],
          recommendedFix: {
            id: `fix:install-loader:${inferredLoader}:${cleanVersion}`,
            label: `Install ${inferredLoader.toUpperCase()} ${cleanVersion}`,
            kind: 'install_loader',
            loaderTarget: inferredLoader,
            gameVersion: cleanVersion,
          },
        });
      }
    }

    // 6. Inspect latest.log & crash-reports/
    const crashFindings = await this.inspectCrashLogs(rootPath, effectiveLoader, cleanVersion);

    const hasCritical =
      issues.some((i) => i.severity === 'critical') ||
      crashFindings.some((c) => c.severity === 'critical');
    const hasWarning =
      issues.some((i) => i.severity === 'warning') ||
      crashFindings.some((c) => c.severity === 'warning');

    return {
      scannedAt: new Date().toISOString(),
      instanceRoot: rootPath,
      detectedLoader: effectiveLoader,
      detectedVersion: cleanVersion,
      scannedModsCount: jarMetas.length,
      status: hasCritical ? 'critical' : hasWarning ? 'warning' : 'healthy',
      issues,
      crashFindings,
    };
  }

  /**
   * Parses `logs/latest.log` and newest file in `crash-reports/` for concrete Minecraft Java failure patterns.
   */
  public async inspectCrashLogs(
    rootPath: string,
    effectiveLoader: ModLoader,
    cleanVersion: string
  ): Promise<CrashLogFinding[]> {
    const findings: CrashLogFinding[] = [];
    const filesToRead: string[] = [];

    const latestLog = path.join(rootPath, 'logs', 'latest.log');
    if (fs.existsSync(latestLog)) filesToRead.push(latestLog);

    const crashReportsDir = path.join(rootPath, 'crash-reports');
    if (fs.existsSync(crashReportsDir)) {
      try {
        const reports = fs
          .readdirSync(crashReportsDir)
          .filter((f) => f.endsWith('.txt') || f.endsWith('.log'))
          .map((f) => ({
            path: path.join(crashReportsDir, f),
            mtime: fs.statSync(path.join(crashReportsDir, f)).mtimeMs,
          }))
          .sort((a, b) => b.mtime - a.mtime);
        if (reports.length > 0) filesToRead.push(reports[0].path);
      } catch {
        // ignore unreadable crash-reports dir
      }
    }

    for (const filePath of filesToRead) {
      let text = '';
      try {
        // Read up to last 250KB so huge logs stay snappy
        const stat = fs.statSync(filePath);
        const start = Math.max(0, stat.size - 256 * 1024);
        const fd = fs.openSync(filePath, 'r');
        const buf = Buffer.alloc(stat.size - start);
        fs.readSync(fd, buf, 0, buf.length, start);
        fs.closeSync(fd);
        text = buf.toString('utf8');
      } catch {
        continue;
      }

      const sourceName = path.basename(filePath);

      // Pattern 1: Missing mod dependency in Fabric/Forge log
      const fabricDepMatch = text.match(/Mod '([^']+)' \(([^)]+)\) \S+ requires (?:any version|version \S+) of ([^,\n\r]+)/i);
      if (fabricDepMatch) {
        const reqMod = fabricDepMatch[3].replace(/[{}]/g, '').trim();
        const slugKey = reqMod.toLowerCase().replace(/[^a-z0-9_-]/g, '');
        const known = KNOWN_MODRINTH_DEPENDENCY_SLUGS[slugKey];
        let suggestedVersion: ModVersion | undefined;
        if (known) {
          try {
            const v = await this.modrinthClient.getProjectVersions(
              known.slug,
              [effectiveLoader],
              [cleanVersion]
            );
            if (v.length > 0) suggestedVersion = v[0];
          } catch {
            // ignore
          }
        }
        findings.push({
          id: `log:missing-dep:${sourceName}`,
          sourceFile: sourceName,
          patternType: 'missing_dependency',
          severity: 'critical',
          title: `Missing Dependency Logged for ${fabricDepMatch[1]}`,
          summary: `${fabricDepMatch[1]} refused to boot because "${reqMod}" is missing or incompatible.`,
          rawExcerpt: fabricDepMatch[0],
          suggestedAction: known
            ? `Install ${known.name} for ${effectiveLoader.toUpperCase()} ${cleanVersion}.`
            : `Install the required dependency "${reqMod}" matching MC ${cleanVersion}.`,
          fixAction: suggestedVersion
            ? {
                id: `fix:log:${known.slug}`,
                label: `Install ${known.name}`,
                kind: 'install_mod',
                projectId: known.slug,
                projectName: known.name,
                suggestedVersion,
              }
            : undefined,
        });
      }

      // Pattern 2: Unsupported Java Class File Version
      const javaMatch = text.match(/UnsupportedClassVersionError.*class file version (\d+)\.0/i);
      if (javaMatch) {
        const classVer = Number(javaMatch[1]);
        const javaNeedMajor: 17 | 21 = classVer >= 65 ? 21 : 17;
        const javaNeed = `Java ${javaNeedMajor}`;
        findings.push({
          id: `log:java:${sourceName}`,
          sourceFile: sourceName,
          patternType: 'java_version',
          severity: 'critical',
          title: `Java Runtime Too Old (${javaNeed} Required)`,
          summary: `One or more mods were compiled for ${javaNeed} (class version ${classVer}.0), causing JVM startup crash.`,
          rawExcerpt: javaMatch[0],
          suggestedAction: `Install and bind portable Eclipse Temurin ${javaNeed} cleanly to your launcher profile.`,
          fixAction: {
            id: `fix:install-java:${javaNeedMajor}`,
            label: `Install & Bind ${javaNeed}`,
            kind: 'install_java',
            javaMajor: javaNeedMajor,
          },
        });
      }

      // Pattern 3: Mixin Apply Error
      const mixinMatch = text.match(/(MixinApplyError|Critical injection failure):[^\r\n]{0,180}/i);
      if (mixinMatch) {
        findings.push({
          id: `log:mixin:${sourceName}`,
          sourceFile: sourceName,
          patternType: 'mixin_failure',
          severity: 'warning',
          title: 'Mod Mixin Bytecode Collision',
          summary: 'Two mods modified the same Minecraft game class inconsistently during boot.',
          rawExcerpt: mixinMatch[0],
          suggestedAction: 'Disable recently added or mismatched-version mods in Installed Library and re-test.',
        });
      }

      // Pattern 4: OutOfMemoryError
      const oomMatch = text.match(/java\.lang\.OutOfMemoryError:[^\r\n]{0,120}/i);
      if (oomMatch) {
        findings.push({
          id: `log:oom:${sourceName}`,
          sourceFile: sourceName,
          patternType: 'out_of_memory',
          severity: 'warning',
          title: 'JVM Out Of Memory Crash Detected',
          summary: 'Minecraft exceeded its allocated Java heap limit.',
          rawExcerpt: oomMatch[0],
          suggestedAction: 'Raise JVM Heap (-Xmx) in Overview or Preferences -> Launcher & JVM (6 GB–8 GB recommended).',
        });
      }
    }

    return findings;
  }

  /**
   * Pre-install & pre-update compatibility gate:
   * Blocks confirmed incompatible loader/game-version binaries and suggests closest valid release.
   */
  public async checkModCompatibility(
    version: ModVersion,
    modId: string,
    modTitle: string,
    targetModsDir: string,
    targetLoader: ModLoader,
    targetGameVersion: string
  ): Promise<CompatibilityCheckResult> {
    const reasons: string[] = [];
    const effectiveLoader = targetLoader === 'all' ? 'fabric' : targetLoader;
    const cleanVersion = targetGameVersion.replace(/\s*\(.*?\)/g, '').trim();

    let blocked = false;
    let warning = false;

    const verLoaders = (version.loaders || []).map((l) => l.toLowerCase());
    if (
      verLoaders.length > 0 &&
      !verLoaders.includes(effectiveLoader) &&
      !(effectiveLoader === 'quilt' && verLoaders.includes('fabric')) &&
      !verLoaders.includes('minecraft') // resourcepacks / some packs don't use fabric/forge
    ) {
      blocked = true;
      reasons.push(
        `${modTitle} (${version.version_number}) targets ${verLoaders.join(', ').toUpperCase()}, not your ${effectiveLoader.toUpperCase()} instance.`
      );
    }

    const verGames = version.game_versions || [];
    if (cleanVersion && cleanVersion !== 'all' && verGames.length > 0 && !verGames.includes(cleanVersion)) {
      blocked = true;
      reasons.push(
        `${modTitle} (${version.version_number}) only supports MC ${verGames.slice(0, 4).join(', ')}, not MC ${cleanVersion}.`
      );
    }

    // Check incompatible existing JARs in targetModsDir
    if (fs.existsSync(targetModsDir)) {
      const activeNames = fs
        .readdirSync(targetModsDir)
        .filter((f) => f.endsWith('.jar'))
        .map((f) => f.toLowerCase());
      const titleLower = modTitle.toLowerCase();
      for (const [a, b, msg] of KNOWN_INCOMPATIBLE_PAIRS) {
        if (titleLower.includes(a) && activeNames.some((n) => n.includes(b))) {
          warning = true;
          reasons.push(msg);
        } else if (titleLower.includes(b) && activeNames.some((n) => n.includes(a))) {
          warning = true;
          reasons.push(msg);
        }
      }
    }

    let alternativeVersion: ModVersion | undefined;
    if (blocked && modId) {
      try {
        const candidates = await this.modrinthClient.getProjectVersions(
          modId,
          effectiveLoader ? [effectiveLoader] : undefined,
          cleanVersion && cleanVersion !== 'all' ? [cleanVersion] : undefined
        );
        if (candidates.length > 0) {
          alternativeVersion = candidates[0];
        }
      } catch {
        // Ignore network error
      }
    }

    return {
      allowed: !blocked,
      requiresConfirmation: !blocked && warning,
      severity: blocked ? 'blocked' : warning ? 'warning' : 'ok',
      reasons,
      alternativeVersion,
    };
  }
}
