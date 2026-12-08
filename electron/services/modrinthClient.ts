import { ModSearchResult, ModVersion, ModSearchFilter } from '../../src/types';

export class ModrinthClient {
  private baseUrl = 'https://api.modrinth.com/v2';
  private userAgent = 'SculkDock-Desktop/1.0.0 (https://sculkdock.vercel.app)';

  private async fetchJson<T>(url: string): Promise<T> {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(15000),
      headers: {
        'User-Agent': this.userAgent,
        'Accept': 'application/json',
      },
    });

    if (!res.ok) {
      throw new Error(`Modrinth API error: ${res.status} ${res.statusText}`);
    }

    return (await res.json()) as T;
  }

  public async searchMods(filter: ModSearchFilter): Promise<{ hits: ModSearchResult[]; total_hits: number }> {
    const projectType = filter.projectType || 'mod';
    const facets: string[][] = [
      [`project_type:${projectType}`],
    ];

    // Shaders and resource packs are loader-agnostic on Modrinth (shaders use iris/optifine tags instead of fabric/forge)
    const loaderRelevant = projectType === 'mod' || projectType === 'modpack';
    if (loaderRelevant && filter.loader && filter.loader !== 'all') {
      facets.push([`categories:${filter.loader}`]);
    }

    if (filter.version && filter.version !== 'all') {
      // Strip parenthetical loader tags or whitespace to satisfy Modrinth facet parser
      const cleanVer = filter.version.replace(/\s*\(.*?\)/g, '').trim();
      if (cleanVer) {
        facets.push([`versions:${cleanVer}`]);
      }
    }

    if (filter.category && filter.category !== 'all') {
      facets.push([`categories:${filter.category.toLowerCase()}`]);
    }

    const params = new URLSearchParams({
      query: filter.query || '',
      index: filter.sort || 'downloads',
      offset: String(filter.offset || 0),
      limit: String(filter.limit || 20),
      facets: JSON.stringify(facets),
    });

    const url = `${this.baseUrl}/search?${params.toString()}`;
    return this.fetchJson<{ hits: ModSearchResult[]; total_hits: number }>(url);
  }

  public async lookupVersionFilesBySha1(hashes: string[]): Promise<Record<string, any>> {
    if (!hashes || hashes.length === 0) return {};
    const res = await fetch(`${this.baseUrl}/version_files`, {
      method: 'POST',
      signal: AbortSignal.timeout(15000),
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': this.userAgent,
      },
      body: JSON.stringify({ hashes, algorithm: 'sha1' }),
    });
    if (!res.ok) return {};
    return (await res.json()) as Record<string, any>;
  }

  public async getProject(slugOrId: string): Promise<any> {
    const url = `${this.baseUrl}/project/${encodeURIComponent(slugOrId)}`;
    return this.fetchJson<any>(url);
  }

  public async getProjectVersions(
    projectId: string,
    loaders?: string[],
    gameVersions?: string[]
  ): Promise<ModVersion[]> {
    const params = new URLSearchParams();
    if (loaders && loaders.length > 0) {
      params.append('loaders', JSON.stringify(loaders));
    }
    if (gameVersions && gameVersions.length > 0) {
      params.append('game_versions', JSON.stringify(gameVersions));
    }

    const query = params.toString();
    const url = `${this.baseUrl}/project/${encodeURIComponent(projectId)}/version${query ? `?${query}` : ''}`;
    return this.fetchJson<ModVersion[]>(url);
  }

  public async getVersion(versionId: string): Promise<ModVersion> {
    const url = `${this.baseUrl}/version/${encodeURIComponent(versionId)}`;
    return this.fetchJson<ModVersion>(url);
  }

  public async resolveDependencies(
    version: ModVersion,
    targetLoader: string,
    targetGameVersion: string
  ): Promise<{ projectId: string; version: ModVersion; title?: string }[]> {
    const resolved: { projectId: string; version: ModVersion; title?: string }[] = [];
    const visitedVersions = new Set<string>([version.id]);
    const visitedProjects = new Set<string>([version.project_id]);
    const cleanVer = targetGameVersion.replace(/\s*\(.*?\)/g, '').trim();

    const traverse = async (currentVer: ModVersion) => {
      if (!currentVer.dependencies) return;

      for (const dep of currentVer.dependencies) {
        if (dep.dependency_type !== 'required') continue;

        let depVersion: ModVersion | null = null;
        let depProjectId = dep.project_id;

        if (depProjectId && visitedProjects.has(depProjectId)) {
          continue;
        }

        if (dep.version_id && !visitedVersions.has(dep.version_id)) {
          visitedVersions.add(dep.version_id);
          try {
            depVersion = await this.getVersion(dep.version_id);
            depProjectId = depVersion.project_id || depProjectId;
          } catch (err) {
            console.error(`Failed resolving version id ${dep.version_id}:`, err);
          }
        } else if (depProjectId) {
          visitedProjects.add(depProjectId);
          try {
            const loaders = targetLoader && targetLoader !== 'all' ? [targetLoader] : undefined;
            const gameVersions = cleanVer && cleanVer !== 'all' ? [cleanVer] : undefined;
            const versions = await this.getProjectVersions(depProjectId, loaders, gameVersions);
            if (versions.length > 0) {
              depVersion = versions[0];
              visitedVersions.add(depVersion.id);
            }
          } catch (err) {
            console.error(`Failed resolving project id ${depProjectId}:`, err);
          }
        }

        if (depVersion && depProjectId) {
          if (!visitedProjects.has(depProjectId)) {
            visitedProjects.add(depProjectId);
          }
          resolved.push({
            projectId: depProjectId,
            version: depVersion,
          });
          // Recurse for nested dependencies
          await traverse(depVersion);
        }
      }
    };

    await traverse(version);
    return resolved;
  }
}

