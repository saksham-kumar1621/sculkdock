import fs from 'fs';
import path from 'path';
import os from 'os';
import { AppSettings } from '../../src/types';

export class SettingsManager {
  private configDir: string;
  private configFilePath: string;
  private defaultSettings: AppSettings = {
    selectedInstanceId: null,
    customInstances: [],
    theme: 'dark',
    maxConcurrentDownloads: 3,
    autoResolveDependencies: true,
    checkUpdatesOnLaunch: true,
    activeGameVersion: '1.20.1',
    activeLoader: 'fabric',
    firstLaunchDone: false,
    ramAllocationMB: 8192,
    keepLauncherOpen: true,
    lowRamMode: 'auto',
  };

  constructor() {
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
    this.configDir = path.join(appData, 'SculkDock');
    this.configFilePath = path.join(this.configDir, 'config.json');

    if (!fs.existsSync(this.configDir)) {
      try {
        fs.mkdirSync(this.configDir, { recursive: true });
      } catch (err) {
        console.error('Failed to create SculkDock config dir:', err);
      }
    }

    // Seamless settings migration from legacy ModVault config if present
    const legacyConfigFile = path.join(appData, 'ModVault', 'config.json');
    if (!fs.existsSync(this.configFilePath) && fs.existsSync(legacyConfigFile)) {
      try {
        fs.copyFileSync(legacyConfigFile, this.configFilePath);
      } catch {
        // Ignore migration copy warning and fall through cleanly
      }
    }
  }

  public getSettings(): AppSettings {
    if (!fs.existsSync(this.configFilePath)) {
      try {
        fs.writeFileSync(this.configFilePath, JSON.stringify(this.defaultSettings, null, 2), 'utf8');
      } catch (err) {
        console.error('Failed to create initial SculkDock config:', err);
      }
      return this.defaultSettings;
    }

    try {
      const data = fs.readFileSync(this.configFilePath, 'utf8');
      const parsed = JSON.parse(data);
      return { ...this.defaultSettings, ...parsed };
    } catch (err) {
      console.error('Failed to read SculkDock settings, resetting:', err);
      return this.defaultSettings;
    }
  }

  public saveSettings(settings: Partial<AppSettings>): AppSettings {
    let current = this.defaultSettings;
    try {
      if (fs.existsSync(this.configFilePath)) {
        const data = fs.readFileSync(this.configFilePath, 'utf8');
        current = { ...this.defaultSettings, ...JSON.parse(data) };
      }
    } catch (err) {
      console.warn('Could not read existing config, using defaults:', err);
    }

    const updated = { ...current, ...settings };
    fs.writeFileSync(this.configFilePath, JSON.stringify(updated, null, 2), 'utf8');
    return updated;
  }
}
