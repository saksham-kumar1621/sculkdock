import React, { useState, useEffect, useCallback, useRef, useMemo, Suspense, lazy } from 'react';
import { MotionConfig, AnimatePresence, motion } from 'framer-motion';
import {
  McGrassBlockIcon,
  McCompassIcon,
  McChestIcon,
  McAnvilIcon,
  McRedstoneIcon,
  McSkinIcon,
  McLanIcon,
  McEmeraldIcon,
} from './components/McIcons';
import { Sidebar, NavTab } from './components/Sidebar';
import { WindowTitleBar } from './components/WindowTitleBar';
import { Header } from './components/Header';
import { DashboardView } from './components/DashboardView';
import { FeaturedHero } from './components/FeaturedHero';
import { ModGrid } from './components/ModGrid';
import { InstanceModal } from './components/InstanceModal';
import { ConfirmModal } from './components/ConfirmModal';
import { DownloadManagerModal } from './components/DownloadManagerModal';
import { OnboardingModal } from './components/OnboardingModal';
import { AppUpdateBanner, AppUpdateModal } from './components/AppUpdateModal';
import { ToastContainer, ToastMessage } from './components/ToastContainer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BottomPlayBar } from './components/BottomPlayBar';
import { AccountModal } from './components/AccountModal';
import { GameConsoleModal } from './components/GameConsoleModal';
import { StartupSplash } from './components/StartupSplash';

// Module-level fresh-launch guard: never replays on navigation, window restore, or profile switch
let hasPlayedStartupSplash = false;

const loadModDetailDrawer = () =>
  import('./components/ModDetailDrawer').then((m) => ({ default: m.ModDetailDrawer }));
const loadQuickPresets = () =>
  import('./components/QuickPresets').then((m) => ({ default: m.QuickPresets }));
const loadInstalledModsView = () =>
  import('./components/InstalledModsView').then((m) => ({ default: m.InstalledModsView }));
const loadLauncherSettings = () =>
  import('./components/LauncherSettings').then((m) => ({ default: m.LauncherSettings }));
const loadCrashDoctorModal = () =>
  import('./components/CrashDoctorModal').then((m) => ({ default: m.CrashDoctorModal }));
const loadModpackModal = () =>
  import('./components/ModpackModal').then((m) => ({ default: m.ModpackModal }));
const loadUpdatesMigratorModal = () =>
  import('./components/UpdatesMigratorModal').then((m) => ({ default: m.UpdatesMigratorModal }));
const loadTutorialModal = () =>
  import('./components/TutorialModal').then((m) => ({ default: m.TutorialModal }));
const loadSkinLibraryView = () =>
  import('./components/SkinLibraryView').then((m) => ({ default: m.SkinLibraryView }));
const loadCoopHostView = () =>
  import('./components/CoopHostView').then((m) => ({ default: m.CoopHostView }));
const loadFreeGamesView = () =>
  import('./components/FreeGamesView').then((m) => ({ default: m.FreeGamesView }));

const ModDetailDrawer = lazy(loadModDetailDrawer);
const QuickPresets = lazy(loadQuickPresets);
const InstalledModsView = lazy(loadInstalledModsView);
const LauncherSettings = lazy(loadLauncherSettings);
const CrashDoctorModal = lazy(loadCrashDoctorModal);
const ModpackModal = lazy(loadModpackModal);
const UpdatesMigratorModal = lazy(loadUpdatesMigratorModal);
const TutorialModal = lazy(loadTutorialModal);
const SkinLibraryView = lazy(loadSkinLibraryView);
const CoopHostView = lazy(loadCoopHostView);
const FreeGamesView = lazy(loadFreeGamesView);
import { sanitizeMcVersion } from './utils/format';
import {
  MinecraftInstance,
  AppSettings,
  ModLoader,
  ModSearchFilter,
  ModSearchResult,
  InstalledMod,
  DownloadItem,
  DownloadStatus,
  ModVersion,
  PresetBundle,
  ContentType,
  HealthScanReport,
  ConflictFixAction,
  VaultProfileState,
  InstalledPackItem,
  ShaderConfigStatus,
  MrpackPreview,
  MigrationPlanPreview,
  MigrationExecuteResult,
  SystemHardwareProfile,
  AppUpdateInfo,
  AccountsState,
  LaunchableVersionEntry,
  LauncherProgressState,
  GameFlavorId,
  DetectedExternalLauncher,
} from './types';

export const App: React.FC = () => {
  const [isAppReady, setIsAppReady] = useState(false);
  const [bootStatus, setBootStatus] = useState<string>('Starting engine...');
  const [showSplash, setShowSplash] = useState<boolean>(() => {
    if (hasPlayedStartupSplash) return false;
    try {
      return window.localStorage.getItem('sculkdock-startup-animation') !== 'false';
    } catch {
      return true;
    }
  });
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [mcTheme, setMcTheme] = useState<'dark' | 'classic'>(() => {
    try {
      const saved =
        window.localStorage.getItem('sculkdock-mc-theme') ||
        window.localStorage.getItem('modvault-mc-theme');
      return saved === 'classic' ? 'classic' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-mc-theme', mcTheme);
    try {
      window.localStorage.setItem('sculkdock-mc-theme', mcTheme);
    } catch {
      // ignore storage failure in restricted environments
    }
  }, [mcTheme]);

  const handleToggleMcTheme = useCallback(() => {
    setMcTheme((prev) => (prev === 'dark' ? 'classic' : 'dark'));
  }, []);

  // Instances & Settings
  const [instances, setInstances] = useState<MinecraftInstance[]>([]);
  const [activeInstance, setActiveInstance] = useState<MinecraftInstance | null>(null);
  const [settings, setSettings] = useState<AppSettings>({
    selectedInstanceId: null,
    customInstances: [],
    theme: 'dark',
    maxConcurrentDownloads: 3,
    autoResolveDependencies: true,
    checkUpdatesOnLaunch: true,
    activeGameVersion: '1.20.1',
    activeLoader: 'fabric',
    ramAllocationMB: 8192,
    keepLauncherOpen: true,
    maxSnapshots: 10,
  });

  // Search & Filters
  const [filter, setFilter] = useState<ModSearchFilter>({
    query: '',
    loader: 'fabric',
    version: '1.20.1',
    category: 'all',
    projectType: 'mod',
    sort: 'downloads',
    offset: 0,
    limit: 21,
  });

  // Mod Data & Error States
  const [mods, setMods] = useState<ModSearchResult[]>([]);
  const [totalModsCount, setTotalModsCount] = useState(0);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [installedMods, setInstalledMods] = useState<InstalledMod[]>([]);
  const [installedModSlugs, setInstalledModSlugs] = useState<Set<string>>(new Set());
  const [downloadItems, setDownloadItems] = useState<Map<string, DownloadItem>>(new Map());
  const [engineState, setEngineState] = useState<DownloadStatus | 'idle' | 'searching'>('idle');

  // UI Modals & Drawers
  const [selectedModForDetail, setSelectedModForDetail] = useState<ModSearchResult | null>(null);
  const [isInstanceModalOpen, setIsInstanceModalOpen] = useState(false);
  const [isDownloadManagerOpen, setIsDownloadManagerOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isScanningInstances, setIsScanningInstances] = useState(false);
  const [isLoadingMods, setIsLoadingMods] = useState(false);
  const [isLoadingInstalled, setIsLoadingInstalled] = useState(false);

  // Bundles State
  const [installingBundleId, setInstallingBundleId] = useState<string | null>(null);
  const [installedBundleIds, setInstalledBundleIds] = useState<Set<string>>(new Set());

  // 4-Pillar Ecosystem State: Crash Doctor, Vault Profiles, Shaders/Resource Packs, Modpacks
  const [healthReport, setHealthReport] = useState<HealthScanReport | null>(null);
  const [isScanningHealth, setIsScanningHealth] = useState(false);
  const [isCrashDoctorOpen, setIsCrashDoctorOpen] = useState(false);

  const [profileState, setProfileState] = useState<VaultProfileState | null>(null);
  const [isProfileBusy, setIsProfileBusy] = useState(false);

  const [installedShaders, setInstalledShaders] = useState<InstalledPackItem[]>([]);
  const [installedResourcePacks, setInstalledResourcePacks] = useState<InstalledPackItem[]>([]);
  const [shaderStatus, setShaderStatus] = useState<ShaderConfigStatus | null>(null);

  const [isModpackModalOpen, setIsModpackModalOpen] = useState(false);
  const [modpackModalInitialTab, setModpackModalInitialTab] = useState<'import' | 'export'>('import');
  const [modpackInitialPreview, setModpackInitialPreview] = useState<
    (MrpackPreview & { resolvedFilePath?: string; sourceCode?: string }) | null
  >(null);

  // Priority 5: Loader & Java Runtime Setup
  const [isRuntimeBusy, setIsRuntimeBusy] = useState(false);
  const [runtimeRefreshTrigger, setRuntimeRefreshTrigger] = useState(0);

  // Priority 6: Safe Bulk Mod Updater & MC Version Migrator
  const [isUpdaterModalOpen, setIsUpdaterModalOpen] = useState(false);
  const [updaterModalMode, setUpdaterModalMode] = useState<'update' | 'migrate'>('update');
  const [pendingUpdatePlan, setPendingUpdatePlan] = useState<MigrationPlanPreview | null>(null);

  // Priority 7: System-Aware Modpack & Hardware Advisor
  const [hardwareProfile, setHardwareProfile] = useState<SystemHardwareProfile | null>(null);

  // Priority 9: App Self-Update Notifier (GitHub Releases)
  const [appCurrentVersion, setAppCurrentVersion] = useState<string>('1.2.3');
  const [appUpdateInfo, setAppUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isCheckingAppUpdate, setIsCheckingAppUpdate] = useState(false);
  const [appUpdateError, setAppUpdateError] = useState<string | null>(null);
  const [isInstallingAppUpdate, setIsInstallingAppUpdate] = useState(false);
  const [appUpdateProgress, setAppUpdateProgress] = useState<{
    status: 'downloading' | 'verifying' | 'launching' | 'error';
    downloadedBytes: number;
    totalBytes: number;
    progressPercentage: number;
    error?: string;
  } | null>(null);
  const [accountsState, setAccountsState] = useState<AccountsState>({
    activeAccountId: null,
    accounts: [],
  });
  const [launchableVersions, setLaunchableVersions] = useState<LaunchableVersionEntry[]>([]);
  const [selectedLaunchVersionId, setSelectedLaunchVersionId] = useState<string>('');
  const [selectedFlavor, setSelectedFlavor] = useState<GameFlavorId>('fabric-iris');
  const [launchProgress, setLaunchProgress] = useState<LauncherProgressState>({
    phase: 'idle',
    message: 'Ready to launch Minecraft',
    completedFiles: 0,
    totalFiles: 0,
    percentage: 0,
    versionId: null,
    instanceRoot: null,
    pid: null,
    lastExitCode: null,
    error: null,
  });

  // Compute effective Ultra-Low RAM mode ('auto' turns ON automatically on <= 8 GB RAM PCs)
  const isLowRamActive = useMemo(() => {
    const mode = settings.lowRamMode || 'auto';
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    if (hardwareProfile?.totalRamGB && hardwareProfile.totalRamGB <= 8) return true;
    const navMem = typeof navigator !== 'undefined' ? (navigator as any).deviceMemory : undefined;
    return typeof navMem === 'number' && navMem <= 8;
  }, [settings.lowRamMode, hardwareProfile?.totalRamGB]);

  useEffect(() => {
    document.documentElement.setAttribute('data-low-ram', isLowRamActive ? 'true' : 'false');
  }, [isLowRamActive]);

  // Pause CSS animations & drop GPU churn whenever minimized, hidden, or while Minecraft is running
  useEffect(() => {
    const syncIdle = () => {
      const idle = document.hidden || launchProgress.phase === 'running';
      document.documentElement.setAttribute('data-app-idle', idle ? 'true' : 'false');
    };
    syncIdle();
    document.addEventListener('visibilitychange', syncIdle);
    return () => document.removeEventListener('visibilitychange', syncIdle);
  }, [launchProgress.phase]);
  const [launchConsoleLogs, setLaunchConsoleLogs] = useState<string[]>([]);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [isConsoleModalOpen, setIsConsoleModalOpen] = useState(false);
  const [externalLaunchers, setExternalLaunchers] = useState<DetectedExternalLauncher[]>([]);
  const [dismissedUpdateVersion, setDismissedUpdateVersion] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('sculkdock-dismissed-update-version');
    } catch {
      return null;
    }
  });

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    isDestructive?: boolean;
    onConfirm: () => void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'Confirm',
    isDestructive: true,
    onConfirm: () => { },
  });

  // Preload secondary lazy view chunks after initial mount so route switches never flash skeletons
  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadInstalledModsView();
      loadQuickPresets();
      loadLauncherSettings();
      loadModDetailDrawer();
      loadCrashDoctorModal();
      loadModpackModal();
      loadUpdatesMigratorModal();
      loadTutorialModal();
      loadSkinLibraryView();
      loadCoopHostView();
    }, 350);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    const handleF1 = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setIsTutorialOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', handleF1);
    return () => window.removeEventListener('keydown', handleF1);
  }, []);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const toastTimersRef = useRef<Map<string, number>>(new Map());

  const addToast = useCallback(
    (type: 'success' | 'error' | 'info', title: string, description?: string) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev, { id, type, title, description }]);
      const timer = window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
        toastTimersRef.current.delete(id);
      }, 4500);
      toastTimersRef.current.set(id, timer);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    const timer = toastTimersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleCheckAppUpdates = useCallback(
    async (notifyResult = true) => {
      setIsCheckingAppUpdate(true);
      setAppUpdateError(null);
      try {
        const info = await window.api.appUpdate.check(true);
        setAppUpdateInfo(info);
        setAppCurrentVersion(info.currentVersion);
        if (info.hasUpdate) {
          setDismissedUpdateVersion(null);
          try {
            window.localStorage.removeItem('sculkdock-dismissed-update-version');
          } catch {
            // ignore storage errors
          }
          if (notifyResult) {
            setIsUpdateModalOpen(true);
            addToast('info', `Update v${info.latestVersion} Ready`, info.releaseName);
          }
        } else if (notifyResult) {
          addToast('success', 'Up to Date', `SculkDock v${info.currentVersion} is already the latest version.`);
        }
      } catch (err: any) {
        const msg = err?.message || 'GitHub Releases check failed.';
        setAppUpdateError(msg);
        if (notifyResult) {
          addToast('error', 'Update Check Failed', msg);
        }
      } finally {
        setIsCheckingAppUpdate(false);
      }
    },
    [addToast]
  );

  const handleInstallAppUpdate = useCallback(async () => {
    if (!appUpdateInfo?.downloadUrl || isInstallingAppUpdate) return;
    setIsInstallingAppUpdate(true);
    setAppUpdateProgress({
      status: 'downloading',
      downloadedBytes: 0,
      totalBytes: appUpdateInfo.assetSizeBytes || 0,
      progressPercentage: 0,
    });
    const unsub = window.api.appUpdate.onInstallProgress((progress) => {
      setAppUpdateProgress(progress);
    });
    try {
      const res = await window.api.appUpdate.installUpdate(
        appUpdateInfo.downloadUrl,
        appUpdateInfo.sha256,
        appUpdateInfo.assetName
      );
      if (res.launched) {
        addToast(
          'success',
          'Updating SculkDock',
          res.sha256Verified
            ? 'SHA-256 verified! Launching installer and closing app...'
            : 'Launching installer and closing app...'
        );
      } else {
        setIsInstallingAppUpdate(false);
        setAppUpdateProgress(null);
      }
    } catch (err: any) {
      const msg = err?.message || 'Could not download or verify installer.';
      setAppUpdateProgress({
        status: 'error',
        downloadedBytes: 0,
        totalBytes: 0,
        progressPercentage: 0,
        error: msg,
      });
      addToast('error', 'Update Failed', msg);
      setIsInstallingAppUpdate(false);
    } finally {
      unsub();
    }
  }, [appUpdateInfo, isInstallingAppUpdate, addToast]);

  useEffect(() => {
    return () => {
      for (const timer of toastTimersRef.current.values()) {
        clearTimeout(timer);
      }
      toastTimersRef.current.clear();
    };
  }, []);

  // Derive lookup map keyed by modId so ModCard & DashboardView track progress cleanly
  // while downloadItems itself stays keyed by item.id for DownloadManagerModal cancellation.
  const activeDownloadsByModId = useMemo(() => {
    const map = new Map<string, DownloadItem>();
    for (const item of downloadItems.values()) {
      map.set(item.modId, item);
    }
    return map;
  }, [downloadItems]);

  const activeDownloadsCount = useMemo(
    () =>
      Array.from(downloadItems.values()).filter(
        (i) => i.status === 'downloading' || i.status === 'verifying' || i.status === 'installing'
      ).length,
    [downloadItems]
  );

  const ecosystemSeqRef = useRef<number>(0);
  const updateScanSeqRef = useRef<number>(0);
  const settingsRef = useRef<AppSettings>(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const refreshInstanceEcosystem = useCallback(
    async (
      inst: MinecraftInstance,
      targetLoader: ModSearchFilter['loader'],
      targetVersion: string,
      modsOverride?: InstalledMod[]
    ) => {
      const seq = ++ecosystemSeqRef.current;
      setIsScanningHealth(true);

      try {
        const [doctorRes, profilesRes, shaderStatusRes, shadersRes, rpRes] =
          await Promise.allSettled([
            window.api.doctor.scanHealth(inst.rootPath, targetLoader, targetVersion, modsOverride),
            window.api.profiles.getState(inst.rootPath, targetLoader, targetVersion),
            window.api.content.getShaderStatus(inst.rootPath),
            window.api.content.getInstalledPacks(inst.rootPath, 'shader'),
            window.api.content.getInstalledPacks(inst.rootPath, 'resourcepack'),
          ]);

        if (seq !== ecosystemSeqRef.current) return;

        if (doctorRes.status === 'fulfilled') setHealthReport(doctorRes.value);
        if (profilesRes.status === 'fulfilled') setProfileState(profilesRes.value);
        if (shaderStatusRes.status === 'fulfilled') setShaderStatus(shaderStatusRes.value);
        if (shadersRes.status === 'fulfilled') setInstalledShaders(shadersRes.value);
        if (rpRes.status === 'fulfilled') setInstalledResourcePacks(rpRes.value);

        // Non-blocking launch/sync update check when checkUpdatesOnLaunch is enabled
        if (settingsRef.current.checkUpdatesOnLaunch && targetLoader !== 'all') {
          const updateSeq = ++updateScanSeqRef.current;
          window.api.updater
            .plan(inst.rootPath, targetLoader, targetVersion, targetLoader, targetVersion, modsOverride)
            .then((plan) => {
              if (updateSeq === updateScanSeqRef.current) {
                setPendingUpdatePlan(plan);
              }
            })
            .catch(() => {
              // Silent background scan failure (network offline / rate-limited)
            });
        } else {
          setPendingUpdatePlan(null);
        }
      } catch (err) {
        console.error('Failed refreshing instance ecosystem:', err);
      } finally {
        if (seq === ecosystemSeqRef.current) {
          setIsScanningHealth(false);
        }
      }
    },
    []
  );

  const loadInstalledMods = useCallback(async (modsDir: string): Promise<InstalledMod[]> => {
    setIsLoadingInstalled(true);
    try {
      const list = await window.api.mods.getInstalled(modsDir);
      setInstalledMods(list);

      const slugs = new Set<string>();
      for (const m of list) {
        slugs.add(m.name.toLowerCase());
        slugs.add(m.fileName.toLowerCase());
        if (m.modId) slugs.add(m.modId.toLowerCase());
      }
      setInstalledModSlugs(slugs);
      return list;
    } catch (err) {
      console.error('Failed reading installed mods:', err);
      return [];
    } finally {
      setIsLoadingInstalled(false);
    }
  }, []);

  const syncInstanceFull = useCallback(
    async (
      inst: MinecraftInstance,
      targetLoader: ModSearchFilter['loader'],
      targetVersion: string
    ) => {
      const modsList = await loadInstalledMods(inst.modsPath);
      await refreshInstanceEcosystem(inst, targetLoader, targetVersion, modsList);
    },
    [loadInstalledMods, refreshInstanceEcosystem]
  );

  const discoverInstalledSlugs = useMemo(() => {
    const pType = filter.projectType || 'mod';
    if (pType === 'shader') {
      const set = new Set<string>();
      for (const s of installedShaders) {
        set.add(s.name.toLowerCase());
        set.add(s.fileName.toLowerCase());
      }
      return set;
    }
    if (pType === 'resourcepack') {
      const set = new Set<string>();
      for (const rp of installedResourcePacks) {
        set.add(rp.name.toLowerCase());
        set.add(rp.fileName.toLowerCase());
      }
      return set;
    }
    return installedModSlugs;
  }, [filter.projectType, installedShaders, installedResourcePacks, installedModSlugs]);

  // 1. Initial Load: Instances, Settings, Progress Listener
  useEffect(() => {
    const initApp = async () => {
      try {
        setBootStatus('Loading settings & instances...');
        const [loadedSettings, detectedInstances] = await Promise.all([
          window.api.settings.get(),
          window.api.instances.getAll(),
        ]);

        setSettings(loadedSettings);
        settingsRef.current = loadedSettings;
        setInstances(detectedInstances);
        if (typeof loadedSettings.startupAnimation === 'boolean') {
          try {
            window.localStorage.setItem(
              'sculkdock-startup-animation',
              String(loadedSettings.startupAnimation)
            );
          } catch {
            // ignore storage restriction
          }
          if (!loadedSettings.startupAnimation) {
            setShowSplash(false);
          }
        }

        if (!loadedSettings.firstLaunchDone) {
          setIsOnboardingOpen(true);
        }

        let selected = detectedInstances.find(
          (i) => i.id === loadedSettings.selectedInstanceId && i.id !== 'fallback-default'
        );
        if (!selected && detectedInstances.length > 0) {
          selected = detectedInstances.find((i) => i.isDefault) || detectedInstances[0];
          if (selected) {
            window.api.settings.save({ selectedInstanceId: selected.id });
          }
        }

        // Run local hydration tasks in parallel and WAIT until they finish so the app opens fully loaded!
        const localReadyTasks: Promise<unknown>[] = [];

        if (selected) {
          setActiveInstance(selected);
          const detectedVer = sanitizeMcVersion(selected.detectedVersion, '1.20.1');
          const detectedLdr = selected.detectedLoader || 'fabric';

          setFilter((prev) => ({
            ...prev,
            version: detectedVer,
            loader: detectedLdr,
          }));

          setBootStatus('Scanning mods, Vault & Crash Doctor...');
          localReadyTasks.push(
            loadInstalledMods(selected.modsPath)
              .then((modsList) =>
                refreshInstanceEcosystem(selected!, detectedLdr, detectedVer, modsList)
              )
              .catch(() => {})
          );
        }

        localReadyTasks.push(
          window.api.hardware
            .getProfile(false)
            .then((hw) => setHardwareProfile(hw))
            .catch(() => {})
        );

        localReadyTasks.push(
          window.api.appUpdate
            .getCurrentVersion()
            .then((v) => {
              if (v) setAppCurrentVersion(v);
            })
            .catch(() => {})
        );

        // Cap font wait at 1s so offline systems never stall boot
        if (typeof document !== 'undefined' && document.fonts?.ready) {
          localReadyTasks.push(
            Promise.race([
              document.fonts.ready.catch(() => {}),
              new Promise((r) => window.setTimeout(r, 1000)),
            ])
          );
        }

        // Wait for all local initialization steps before opening the main UI
        await Promise.allSettled(localReadyTasks);
        setBootStatus('Ready');

        // Keep online GitHub release check strictly non-blocking (never stalls offline boot)
        if (loadedSettings.checkUpdatesOnLaunch !== false) {
          window.api.appUpdate
            .check(false)
            .then((info) => {
              setAppUpdateInfo(info);
              setAppCurrentVersion(info.currentVersion);
              const skipped = window.localStorage.getItem('sculkdock-dismissed-update-version');
              if (info.hasUpdate && skipped !== info.latestVersion) {
                addToast(
                  'info',
                  `SculkDock v${info.latestVersion} Available!`,
                  'Click Update in the top banner or header to view changelog & download.'
                );
              }
            })
            .catch(() => {
              // Silent background release check on offline environments
            });
        }
      } catch (err) {
        console.error('Initialization error:', err);
        addToast('error', 'Initialization Failed', 'Could not detect Minecraft instances.');
      } finally {
        setIsAppReady(true);
      }
    };

    initApp();

    const cleanup = window.api.installer.onDownloadProgress((item: DownloadItem) => {
      setDownloadItems((prev) => {
        const next = new Map(prev);
        next.set(item.id, item);
        return next;
      });

      if (item.status === 'downloading' || item.status === 'verifying' || item.status === 'installing') {
        setEngineState(item.status);
      } else if (item.status === 'completed' || item.status === 'error') {
        setTimeout(() => setEngineState('idle'), 1200);
      }
    });

    return () => {
      cleanup();
    };
  }, [addToast, loadInstalledMods, refreshInstanceEcosystem]);

  // Load Accounts, Launcher Progress & Streamed Console Logs
  useEffect(() => {
    window.api.accounts
      .getState()
      .then((s) => setAccountsState(s))
      .catch(() => { });

    window.api.launcher
      .getProgress()
      .then((p) => setLaunchProgress(p))
      .catch(() => { });

    window.api.launcher
      .getLogs()
      .then((logs) => setLaunchConsoleLogs(logs))
      .catch(() => { });

    window.api.externalLauncher
      .detect()
      .then((list) => setExternalLaunchers(list))
      .catch(() => { });

    const unsubProgress = window.api.launcher.onProgressChange((next) => {
      setLaunchProgress((prev) => {
        if (next.phase === 'running' && prev.phase !== 'running') {
          window.api.system.trimMemory().catch(() => { });
        }
        if (prev.phase === 'running' && next.phase === 'error' && next.lastExitCode) {
          addToast(
            'error',
            `Minecraft Crashed (Exit ${next.lastExitCode})`,
            'Open Console or Crash Doctor to inspect what caused the crash.'
          );
        } else if (prev.phase !== 'error' && next.phase === 'error' && next.error) {
          addToast('error', 'Launch Failed', next.error);
        }
        return next;
      });
    });

    const unsubLog = window.api.launcher.onConsoleLog((line) => {
      setLaunchConsoleLogs((prev) => [...prev.slice(-399), line]);
    });

    return () => {
      unsubProgress();
      unsubLog();
    };
  }, [addToast]);

  // Refresh Launchable Versions for the Active Instance
  useEffect(() => {
    if (!activeInstance) {
      setLaunchableVersions([]);
      setSelectedLaunchVersionId('');
      return;
    }
    let cancelled = false;
    window.api.launcher
      .getVersions(activeInstance.rootPath)
      .then((list) => {
        if (cancelled) return;
        setLaunchableVersions(list);
        const preferredModded = list.find(
          (v) =>
            v.isInstalledLocally &&
            v.loader === filter.loader &&
            v.gameVersion === filter.version
        );
        const firstLocal = list.find((v) => v.isInstalledLocally);
        const fallback = preferredModded || firstLocal || list[0];
        if (fallback) {
          setSelectedLaunchVersionId((prev) => {
            if (prev && list.some((x) => x.id === prev)) return prev;
            if (fallback.isInstalledLocally && fallback.releaseType === 'modded') {
              setSelectedFlavor('installed_profile');
            } else {
              setSelectedFlavor('fabric-iris');
            }
            return fallback.id;
          });
        }
      })
      .catch(() => {
        if (!cancelled) setLaunchableVersions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [activeInstance, filter.loader, filter.version, runtimeRefreshTrigger]);

  const activeAccount = useMemo(
    () =>
      accountsState.accounts.find((a) => a.id === accountsState.activeAccountId) ||
      accountsState.accounts[0] ||
      null,
    [accountsState]
  );

  const handleLaunchMinecraft = useCallback(
    async (quickPlayServer?: { host: string; port: number }) => {
      if (!activeInstance) {
        addToast('info', 'Select Instance First', 'Pick a target Minecraft instance before launching.');
        setIsInstanceModalOpen(true);
        return;
      }
      const targetVer = selectedLaunchVersionId || launchableVersions[0]?.id;
      if (!targetVer) {
        addToast('error', 'No Version Selected', 'Pick a Minecraft or modded profile from the Play Bar.');
        return;
      }

      try {
        await window.api.launcher.launch({
          instanceRoot: activeInstance.rootPath,
          versionId: targetVer,
          flavor: selectedFlavor,
          ramAllocationMB: settings.ramAllocationMB || 8192,
          quickPlayServer,
        });
        addToast(
          'success',
          quickPlayServer ? 'Launching & Joining Co-Op...' : 'Preparing Minecraft...',
          `Launching ${targetVer} (${activeAccount?.username || 'Player'})`
        );
      } catch (err: any) {
        addToast('error', 'Launch Failed', err?.message || 'Unable to launch Minecraft.');
      }
    },
    [
      activeInstance,
      activeAccount,
      selectedLaunchVersionId,
      selectedFlavor,
      launchableVersions,
      settings.ramAllocationMB,
      addToast,
    ]
  );

  const handleStopMinecraft = useCallback(async () => {
    try {
      await window.api.launcher.stop();
      addToast('info', 'Game Stopped', 'Minecraft process terminated.');
    } catch (err: any) {
      addToast('error', 'Stop Failed', err?.message || 'Could not stop process cleanly.');
    }
  }, [addToast]);

  const handleLaunchExternalLauncher = useCallback(
    async (exePath: string) => {
      try {
        const res = await window.api.externalLauncher.launch(exePath);
        addToast('success', 'Opening Launcher App', `Started ${res.name}`);
      } catch (err: any) {
        addToast('error', 'Could Not Open Launcher', err?.message || 'Launcher .exe failed to start.');
      }
    },
    [addToast]
  );

  const handlePickExternalLauncher = useCallback(async () => {
    try {
      const picked = await window.api.externalLauncher.pickExe();
      if (!picked) return;
      const updated = await window.api.externalLauncher.detect();
      setExternalLaunchers(updated);
      addToast('success', 'Launcher Linked', `${picked.name} saved cleanly.`);
    } catch (err: any) {
      addToast('error', 'Link Failed', err?.message || 'Could not link .exe file.');
    }
  }, [addToast]);

  // 2. Search Mods from Modrinth with Sequence Guard & Debounce
  const searchTimeoutRef = useRef<number | null>(null);
  const searchRequestIdRef = useRef<number>(0);
  const isFetchingMoreRef = useRef<boolean>(false);

  const fetchMods = useCallback(
    async (currentFilter: ModSearchFilter) => {
      const reqId = ++searchRequestIdRef.current;
      setIsLoadingMods(true);
      setSearchError(null);
      setEngineState('searching');

      try {
        const res = await window.api.modrinth.search(currentFilter);
        if (reqId !== searchRequestIdRef.current) return;

        if (res && Array.isArray(res.hits)) {
          setTotalModsCount(res.total_hits);
          setMods(res.hits);
        }
      } catch (err: any) {
        if (reqId !== searchRequestIdRef.current) return;
        console.error('Modrinth search failed:', err);
        const msg = err?.message || 'Could not reach Modrinth API v2.';
        setSearchError(msg);
        addToast('error', 'Network Error', 'Could not fetch mods from Modrinth.');
      } finally {
        if (reqId === searchRequestIdRef.current) {
          setIsLoadingMods(false);
          setEngineState('idle');
        }
      }
    },
    [addToast]
  );

  useEffect(() => {
    if (searchTimeoutRef.current !== null) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = window.setTimeout(() => {
      fetchMods({ ...filter, offset: 0 });
    }, 260);

    return () => {
      if (searchTimeoutRef.current !== null) clearTimeout(searchTimeoutRef.current);
    };
  }, [
    filter.query,
    filter.loader,
    filter.version,
    filter.category,
    filter.sort,
    filter.projectType,
    fetchMods,
  ]);

  // Re-evaluate Crash Doctor & Profile metadata when target loader or game version changes
  useEffect(() => {
    if (!activeInstance) return;
    const timer = window.setTimeout(() => {
      refreshInstanceEcosystem(activeInstance, filter.loader, filter.version);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [activeInstance?.id, filter.loader, filter.version, refreshInstanceEcosystem]);

  const handleFilterChange = (updates: Partial<ModSearchFilter>) => {
    setFilter((prev) => {
      const switchingType = updates.projectType && updates.projectType !== prev.projectType;
      return {
        ...prev,
        offset: 0,
        ...(switchingType ? { category: 'all' } : {}),
        ...updates,
      };
    });
  };

  // Immediate locked infinite scroll pagination
  const handleLoadMore = useCallback(async () => {
    if (isLoadingMods || isFetchingMoreRef.current) return;
    if (totalModsCount > 0 && mods.length >= totalModsCount) return;

    isFetchingMoreRef.current = true;
    setIsLoadingMods(true);
    setEngineState('searching');
    const reqId = searchRequestIdRef.current;

    try {
      const nextFilter: ModSearchFilter = {
        ...filter,
        offset: mods.length,
        limit: filter.limit || 21,
      };
      const res = await window.api.modrinth.search(nextFilter);
      if (reqId !== searchRequestIdRef.current) return;

      if (res && Array.isArray(res.hits)) {
        setTotalModsCount(res.total_hits);
        if (res.hits.length === 0) {
          setTotalModsCount(mods.length);
        } else {
          setMods((prev) => {
            const existingIds = new Set(prev.map((m) => m.project_id));
            const newHits = res.hits.filter((m) => !existingIds.has(m.project_id));
            return [...prev, ...newHits];
          });
        }
      }
    } catch (err: any) {
      console.error('Failed streaming next batch of mods:', err);
      setSearchError(err?.message || 'Failed loading additional results.');
    } finally {
      setIsLoadingMods(false);
      setEngineState('idle');
      isFetchingMoreRef.current = false;
    }
  }, [isLoadingMods, mods.length, totalModsCount, filter]);

  // Helper: execute verified mod download + refresh
  const performModInstall = useCallback(
    async (targetVersion: ModVersion, mod: ModSearchResult) => {
      if (!activeInstance) return;
      setEngineState('downloading');
      try {
        const result = await window.api.installer.installMod(
          targetVersion,
          mod.project_id,
          mod.title,
          activeInstance.modsPath,
          filter.loader,
          filter.version,
          settings.autoResolveDependencies
        );

        addToast(
          'success',
          'Mod Installed',
          `${mod.title} is ready.${result.dependenciesInstalled > 0
            ? ` (${result.dependenciesInstalled} required mod${result.dependenciesInstalled === 1 ? '' : 's'} included)`
            : ''
          }`
        );

        await syncInstanceFull(activeInstance, filter.loader, filter.version);
      } catch (err: any) {
        console.error('Failed installing mod:', err);
        addToast('error', 'Installation Failed', err.message || 'File download was interrupted.');
      } finally {
        setEngineState('idle');
      }
    },
    [activeInstance, filter.loader, filter.version, settings.autoResolveDependencies, addToast, syncInstanceFull]
  );

  // Helper: 1-click Iris + Sodium shader loader setup
  const handleInstallShaderLoader = useCallback(async () => {
    if (!activeInstance) return;
    if (filter.loader !== 'fabric' && filter.loader !== 'quilt' && filter.loader !== 'neoforge') {
      addToast(
        'info',
        'Shader Loader Info',
        `For ${filter.loader.toUpperCase()}, install Oculus (Forge) or Iris directly from Discover.`
      );
      return;
    }

    setEngineState('downloading');
    const verQuery = filter.version && filter.version !== 'all' ? [filter.version] : undefined;
    let installedCount = 0;

    try {
      for (const slug of ['sodium', 'iris']) {
        const versions = await window.api.modrinth.getVersions(slug, [filter.loader], verQuery);
        if (versions.length > 0) {
          await window.api.installer.installMod(
            versions[0],
            slug,
            slug === 'sodium' ? 'Sodium' : 'Iris Shaders',
            activeInstance.modsPath,
            filter.loader,
            filter.version,
            true
          );
          installedCount++;
        }
      }

      if (installedCount > 0) {
        addToast(
          'success',
          'Iris + Sodium Installed',
          `Installed shader pipeline for ${filter.loader.toUpperCase()} ${filter.version}.`
        );
        await syncInstanceFull(activeInstance, filter.loader, filter.version);
      } else {
        addToast('error', 'No Compatible Iris Build', `No Iris release found for ${filter.loader} ${filter.version}.`);
      }
    } catch (err: any) {
      addToast('error', 'Shader Loader Failed', err.message || 'Could not install Iris + Sodium.');
    } finally {
      setEngineState('idle');
    }
  }, [activeInstance, filter.loader, filter.version, addToast, syncInstanceFull]);

  // 3. Install Mod / Shader / Resource Pack / Modpack with Crash Doctor Compatibility Gate
  const handleInstallMod = async (mod: ModSearchResult, chosenVersion?: ModVersion) => {
    if (!activeInstance) {
      addToast('error', 'No Target Instance', 'Please select a Minecraft instance first.');
      return;
    }

    const activeType = (mod.project_type || filter.projectType || 'mod') as ContentType;

    try {
      let targetVersion: ModVersion | null = chosenVersion || null;

      if (!targetVersion) {
        const isPack = activeType === 'shader' || activeType === 'resourcepack';
        const loaderQuery = isPack ? undefined : filter.loader !== 'all' ? [filter.loader] : undefined;
        const verQuery = filter.version && filter.version !== 'all' ? [filter.version] : undefined;
        let available = await window.api.modrinth.getVersions(mod.project_id, loaderQuery, verQuery);

        if (available.length === 0 && activeType === 'modpack' && loaderQuery) {
          available = await window.api.modrinth.getVersions(mod.project_id, undefined, verQuery);
        }

        if (available.length === 0) {
          addToast(
            'error',
            'Incompatible Mod Version',
            `This mod doesn't have a build for ${filter.loader.toUpperCase()} ${filter.version}.`
          );
          return;
        }
        targetVersion = available[0];
      }

      // Modpack (.mrpack): inspect & open preview modal instead of blind download
      if (activeType === 'modpack') {
        setEngineState('searching');
        try {
          const preview = await window.api.modpacks.inspectModrinthVersion(
            targetVersion,
            activeInstance.rootPath,
            filter.loader,
            filter.version
          );
          setModpackInitialPreview(preview);
          setModpackModalInitialTab('import');
          setIsModpackModalOpen(true);
        } finally {
          setEngineState('idle');
        }
        return;
      }

      // Shaders & Resource Packs: install to shaderpacks/ or resourcepacks/ with SHA-512 verification
      if (activeType === 'shader' || activeType === 'resourcepack') {
        setEngineState('downloading');
        try {
          await window.api.content.installPack(
            targetVersion,
            mod.project_id,
            mod.title,
            activeInstance.rootPath,
            activeType
          );

          await syncInstanceFull(activeInstance, filter.loader, filter.version);

          const hasShaderPipeline =
            shaderStatus && (shaderStatus.hasIris || shaderStatus.hasOculus || shaderStatus.hasOptifine);
          if (activeType === 'shader' && shaderStatus && !hasShaderPipeline) {
            addToast(
              'info',
              'Shader Installed (Iris Needed)',
              `${mod.title} added to shaderpacks/. Open Library -> Shaders to install Iris + Sodium.`
            );
          } else {
            addToast(
              'success',
              activeType === 'shader' ? 'Shaderpack Installed' : 'Resource Pack Installed',
              `${mod.title} is ready in your ${activeType === 'shader' ? 'shaderpacks' : 'resourcepacks'} folder.`
            );
          }
        } finally {
          setEngineState('idle');
        }
        return;
      }

      // Mods: Mandatory Crash Doctor pre-install compatibility gate
      const compat = await window.api.doctor.checkCompatibility(
        targetVersion,
        mod.project_id,
        mod.title,
        activeInstance.modsPath,
        filter.loader,
        filter.version
      );

      if (!compat.allowed) {
        if (compat.alternativeVersion) {
          const alt = compat.alternativeVersion;
          setConfirmModal({
            isOpen: true,
            isDestructive: false,
            confirmLabel: `Install ${alt.version_number}`,
            title: `Incompatible Version Blocked`,
            message: `${compat.reasons.join(' ')} Install compatible release ${alt.version_number} instead?`,
            onConfirm: () => {
              setConfirmModal((prev) => ({ ...prev, isOpen: false }));
              performModInstall(alt, mod);
            },
          });
        } else {
          addToast(
            'error',
            'Incompatible Mod Blocked',
            compat.reasons[0] || `${mod.title} is incompatible with ${filter.loader.toUpperCase()} ${filter.version}.`
          );
        }
        return;
      }

      if (compat.requiresConfirmation) {
        setConfirmModal({
          isOpen: true,
          isDestructive: true,
          confirmLabel: 'Install Anyway',
          title: `Compatibility Warning: ${mod.title}`,
          message: `${compat.reasons.join(' ')} Continue installing anyway?`,
          onConfirm: () => {
            setConfirmModal((prev) => ({ ...prev, isOpen: false }));
            performModInstall(targetVersion!, mod);
          },
        });
        return;
      }

      await performModInstall(targetVersion, mod);
    } catch (err: any) {
      console.error('Failed installing mod:', err);
      addToast('error', 'Installation Failed', err.message || 'File download was interrupted.');
      setEngineState('idle');
    }
  };

  // 4. Uninstall a Mod
  const handleUninstallMod = (mod: ModSearchResult) => {
    const installed = installedMods.find(
      (m) =>
        (m.modId && m.modId.toLowerCase() === mod.project_id.toLowerCase()) ||
        m.name.toLowerCase() === mod.title.toLowerCase() ||
        m.fileName.toLowerCase().includes(mod.slug.toLowerCase())
    );

    if (!installed) {
      addToast('info', 'Not Installed', 'This mod is not present in the local mods directory.');
      return;
    }

    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: 'Uninstall',
      title: `Uninstall ${mod.title}?`,
      message: `This will permanently delete "${installed.fileName}" from your instance mods folder.`,
      onConfirm: async () => {
        try {
          await window.api.mods.uninstall(installed.filePath);
          addToast('info', 'Mod Removed', `${mod.title} was removed.`);
          if (activeInstance) {
            await syncInstanceFull(activeInstance, filter.loader, filter.version);
          }
        } catch (err: any) {
          addToast('error', 'Uninstall Failed', err.message);
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // 5. Install Preset Bundle
  const handleInstallBundle = async (bundle: PresetBundle) => {
    if (!activeInstance) return;

    setInstallingBundleId(bundle.id);
    setEngineState('downloading');

    let successCount = 0;
    const errors: string[] = [];
    const targetLoader = filter.loader === 'all' ? 'fabric' : filter.loader;
    const verQuery = filter.version && filter.version !== 'all' ? [filter.version] : undefined;

    for (const slug of bundle.modSlugs) {
      try {
        const versions = await window.api.modrinth.getVersions(slug, [targetLoader], verQuery);
        if (versions.length > 0) {
          await window.api.installer.installMod(
            versions[0],
            slug,
            slug,
            activeInstance.modsPath,
            targetLoader,
            filter.version,
            true
          );
          successCount++;
        } else {
          errors.push(slug);
        }
      } catch {
        errors.push(slug);
      }
    }

    setInstallingBundleId(null);
    setEngineState('idle');

    if (activeInstance) {
      await syncInstanceFull(activeInstance, filter.loader, filter.version);
    }

    if (successCount > 0) {
      setInstalledBundleIds((prev) => new Set([...prev, bundle.id]));
      addToast(
        'success',
        'Bundle Installed',
        `Installed ${successCount} mods from ${bundle.title}.${errors.length > 0 ? ` (${errors.length} skipped for ${targetLoader} ${filter.version})` : ''
        }`
      );
    } else {
      addToast('error', 'Bundle Failed', `No bundle mods matched ${targetLoader.toUpperCase()} ${filter.version}.`);
    }
  };

  // 6. Toggle Mod Enabled/Disabled
  const handleToggleInstalledMod = async (mod: InstalledMod) => {
    try {
      await window.api.mods.toggle(mod.filePath);
      if (activeInstance) {
        await syncInstanceFull(activeInstance, filter.loader, filter.version);
      }
    } catch (err: any) {
      addToast('error', 'Toggle Failed', err.message);
    }
  };

  const handleBatchToggle = async (targetMods: InstalledMod[], enable: boolean) => {
    let changed = 0;
    for (const mod of targetMods) {
      if (mod.enabled !== enable) {
        try {
          await window.api.mods.toggle(mod.filePath);
          changed++;
        } catch {
          // continue toggling remaining items
        }
      }
    }
    if (activeInstance) {
      await syncInstanceFull(activeInstance, filter.loader, filter.version);
    }
    addToast(
      'success',
      enable ? 'Mods Enabled' : 'Mods Disabled',
      `Updated ${changed} archive${changed === 1 ? '' : 's'}.`
    );
  };

  const handleInspectInstalledMod = async (mod: InstalledMod) => {
    if (!mod.modId) {
      addToast(
        'info',
        'Local JAR Archive',
        `${mod.name} was not matched to a Modrinth project hash yet.`
      );
      return;
    }

    try {
      const data = await window.api.modrinth.getProject(mod.modId);
      if (!data) return;
      const mapped: ModSearchResult = {
        project_id: data.id || mod.modId,
        project_type: data.project_type || 'mod',
        slug: data.slug || mod.modId,
        author: 'Modrinth Author',
        title: data.title || mod.name,
        description: data.description || '',
        categories: data.categories || [],
        display_categories: data.display_categories || data.categories || [],
        versions: data.game_versions || [],
        downloads: data.downloads || 0,
        follows: data.followers || 0,
        icon_url: data.icon_url || null,
        date_created: data.published || '',
        date_modified: data.updated || '',
        latest_version: mod.version || '',
        license: data.license?.name || data.license?.id || 'Open License',
        gallery: Array.isArray(data.gallery)
          ? data.gallery
            .map((g: any) => (typeof g === 'string' ? g : g.raw_url || g.url))
            .filter(Boolean)
          : [],
        color: data.color,
      };
      setSelectedModForDetail(mapped);
    } catch (err: any) {
      addToast('error', 'Inspect Failed', err.message || 'Could not load project from Modrinth.');
    }
  };

  const handleUpdateInstalledMod = async (mod: InstalledMod, latestVersion: ModVersion) => {
    if (!activeInstance) {
      addToast('error', 'No Target Instance', 'Select a Minecraft instance before updating.');
      return;
    }

    const executeUpdate = async (ver: ModVersion) => {
      setEngineState('downloading');
      try {
        await window.api.installer.installMod(
          ver,
          mod.modId || mod.name,
          mod.name,
          activeInstance.modsPath,
          filter.loader,
          filter.version,
          settings.autoResolveDependencies
        );
        addToast('success', 'Mod Updated', `${mod.name} updated to ${ver.version_number}.`);
        await syncInstanceFull(activeInstance, filter.loader, filter.version);
      } catch (err: any) {
        addToast('error', 'Update Failed', err.message || 'Could not install latest version.');
      } finally {
        setEngineState('idle');
      }
    };

    try {
      const compat = await window.api.doctor.checkCompatibility(
        latestVersion,
        mod.modId || mod.name,
        mod.name,
        activeInstance.modsPath,
        filter.loader,
        filter.version
      );

      if (!compat.allowed) {
        if (compat.alternativeVersion) {
          const alt = compat.alternativeVersion;
          setConfirmModal({
            isOpen: true,
            isDestructive: false,
            confirmLabel: `Install ${alt.version_number}`,
            title: `Update Blocked for ${mod.name}`,
            message: `${compat.reasons.join(' ')} Install compatible version ${alt.version_number} instead?`,
            onConfirm: () => {
              setConfirmModal((prev) => ({ ...prev, isOpen: false }));
              executeUpdate(alt);
            },
          });
        } else {
          addToast('error', 'Update Blocked', compat.reasons[0] || 'Incompatible release.');
        }
        return;
      }

      if (compat.requiresConfirmation) {
        setConfirmModal({
          isOpen: true,
          isDestructive: true,
          confirmLabel: 'Update Anyway',
          title: `Update Warning: ${mod.name}`,
          message: `${compat.reasons.join(' ')} Proceed updating to ${latestVersion.version_number}?`,
          onConfirm: () => {
            setConfirmModal((prev) => ({ ...prev, isOpen: false }));
            executeUpdate(latestVersion);
          },
        });
        return;
      }

      await executeUpdate(latestVersion);
    } catch (err: any) {
      addToast('error', 'Update Failed', err.message || 'Could not inspect update compatibility.');
    }
  };

  const handleRamAllocationChange = useCallback((ramMB: number) => {
    window.api.settings
      .save({ ramAllocationMB: ramMB })
      .then((updated) => {
        setSettings(updated);
        addToast('success', 'JVM Heap Updated', `Allocated ${Math.round(ramMB / 1024)} GB to Java VM.`);
      })
      .catch((err) => {
        addToast('error', 'Save Failed', err.message || 'Could not save JVM heap size.');
      });
  }, []);

  const handleEnableAllDisabled = async (disabledMods: InstalledMod[]) => {
    let enabledCount = 0;
    for (const mod of disabledMods) {
      try {
        await window.api.mods.toggle(mod.filePath);
        enabledCount++;
      } catch {
        // continue enabling remaining mods
      }
    }
    if (activeInstance) {
      await syncInstanceFull(activeInstance, filter.loader, filter.version);
    }
    addToast('success', 'Mods Enabled', `Re-enabled ${enabledCount} mod archives.`);
  };

  // 7. Delete Installed Mod
  const handleDeleteInstalledMod = (mod: InstalledMod) => {
    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: 'Delete JAR',
      title: `Delete ${mod.name}?`,
      message: `Are you sure you want to permanently delete "${mod.fileName}"?`,
      onConfirm: async () => {
        try {
          await window.api.mods.uninstall(mod.filePath);
          addToast('info', 'File Deleted', `${mod.fileName} was deleted.`);
          if (activeInstance) {
            await syncInstanceFull(activeInstance, filter.loader, filter.version);
          }
        } catch (err: any) {
          addToast('error', 'Delete Failed', err.message);
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  const handleBatchUninstall = (selectedList: InstalledMod[]) => {
    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: `Delete ${selectedList.length} Files`,
      title: `Delete ${selectedList.length} Selected Mods?`,
      message: `Are you sure you want to permanently delete ${selectedList.length} JAR files from your mods directory?`,
      onConfirm: async () => {
        let count = 0;
        for (const m of selectedList) {
          try {
            await window.api.mods.uninstall(m.filePath);
            count++;
          } catch {
            // continue deleting selected
          }
        }
        addToast('info', 'Batch Uninstall Complete', `Deleted ${count} mod files.`);
        if (activeInstance) {
          await syncInstanceFull(activeInstance, filter.loader, filter.version);
        }
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  // --- Priority 1: Crash Doctor Fix (Snapshot-protected + Explicit Confirmation) ---
  const handleRequestApplyDoctorFix = async (action: ConflictFixAction, summary: string) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: action.kind !== 'install_mod',
      confirmLabel: 'Snapshot & Apply Fix',
      title: 'Confirm Crash Doctor Fix',
      message: `${summary} SculkDock will automatically capture a Restore Snapshot before touching any files.`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsScanningHealth(true);
        try {
          const res = await window.api.doctor.applyFix(
            activeInstance.rootPath,
            action,
            filter.loader,
            filter.version
          );
          if (res.applied) {
            addToast(
              'success',
              'Fix Applied Safely',
              `${action.label} applied (restore snapshot ${res.snapshotId.slice(0, 8)} saved).`
            );
            let nextLoader = filter.loader;
            let nextVer = filter.version;
            if (action.kind === 'install_loader' && action.loaderTarget) {
              nextLoader = action.loaderTarget;
              if (action.gameVersion) nextVer = action.gameVersion;
              setFilter((prev) => ({ ...prev, loader: nextLoader, version: nextVer }));
              const rescanned = await window.api.instances.scan().catch(() => instances);
              setInstances(rescanned);
              const updatedInst = rescanned.find(
                (i) => i.rootPath.toLowerCase() === activeInstance.rootPath.toLowerCase()
              );
              if (updatedInst) setActiveInstance(updatedInst);
            }
            if (action.kind === 'install_java' || action.kind === 'install_loader') {
              setRuntimeRefreshTrigger((c) => c + 1);
            }
            await syncInstanceFull(activeInstance, nextLoader, nextVer);
          } else {
            addToast('error', 'Fix Blocked / Failed', `Could not apply ${action.label}.`);
          }
        } catch (err: any) {
          addToast('error', 'Fix Failed', err.message || 'Could not apply Crash Doctor fix.');
        } finally {
          setIsScanningHealth(false);
        }
      },
    });
  };

  // --- Priority 2: Isolated Vault Profiles & Snapshots ---
  const handleCreateProfile = async (name: string, cloneActive: boolean) => {
    if (!activeInstance) return;
    setIsProfileBusy(true);
    try {
      const next = await window.api.profiles.create(
        activeInstance.rootPath,
        name,
        filter.loader,
        filter.version,
        cloneActive
      );
      setProfileState(next);
      addToast('success', 'Vault Profile Created', `"${name}" initialized (${cloneActive ? 'cloned' : 'clean sandbox'}).`);
    } catch (err: any) {
      addToast('error', 'Create Profile Failed', err.message || 'Could not create profile.');
    } finally {
      setIsProfileBusy(false);
    }
  };

  const handleSwitchProfile = async (profileId: string) => {
    if (!activeInstance) return;
    setIsProfileBusy(true);
    try {
      const res = await window.api.profiles.switchProfile(
        activeInstance.rootPath,
        profileId,
        settings.maxSnapshots || 10
      );
      setProfileState(res.state);
      const targetProf = res.state.profiles.find((p) => p.id === profileId);
      addToast(
        'success',
        'Profile Activated',
        `Switched to "${targetProf?.name || profileId}".${res.warnings.length > 0 ? ` (${res.warnings.join(' ')})` : ''
        }`
      );
      await syncInstanceFull(activeInstance, filter.loader, filter.version);
    } catch (err: any) {
      addToast('error', 'Profile Switch Blocked', err.message || 'Could not switch Vault profile.');
    } finally {
      setIsProfileBusy(false);
    }
  };

  const handleDeleteProfile = async (profileId: string) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: 'Delete Profile',
      title: 'Delete Vault Profile?',
      message: 'Unreferenced mod files still used by snapshots stay safely cached until snapshots expire.',
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsProfileBusy(true);
        try {
          const next = await window.api.profiles.deleteProfile(activeInstance.rootPath, profileId);
          setProfileState(next);
          addToast('info', 'Profile Deleted', 'Vault profile removed.');
        } catch (err: any) {
          addToast('error', 'Delete Failed', err.message);
        } finally {
          setIsProfileBusy(false);
        }
      },
    });
  };

  const handleCreateSnapshot = async (label: string) => {
    if (!activeInstance) return;
    setIsProfileBusy(true);
    try {
      await window.api.profiles.createSnapshot(
        activeInstance.rootPath,
        label,
        'manual',
        settings.maxSnapshots || 10
      );
      const nextState = await window.api.profiles.getState(
        activeInstance.rootPath,
        filter.loader,
        filter.version
      );
      setProfileState(nextState);
      addToast('success', 'Restore Snapshot Captured', label);
    } catch (err: any) {
      addToast('error', 'Snapshot Failed', err.message);
    } finally {
      setIsProfileBusy(false);
    }
  };

  const handleRestoreSnapshot = (snapshotId: string, label: string) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: 'Restore Snapshot',
      title: `Restore "${label}"?`,
      message: 'This restores mods/ and backed-up shader/game configs back to this checkpoint. An automatic pre-restore checkpoint will be saved first.',
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsProfileBusy(true);
        try {
          const next = await window.api.profiles.restoreSnapshot(activeInstance.rootPath, snapshotId);
          setProfileState(next);
          addToast('success', 'Snapshot Restored', `Restored state from "${label}".`);
          await syncInstanceFull(activeInstance, filter.loader, filter.version);
        } catch (err: any) {
          addToast('error', 'Restore Blocked / Failed', err.message);
        } finally {
          setIsProfileBusy(false);
        }
      },
    });
  };

  const handleDeleteSnapshot = async (snapshotId: string) => {
    if (!activeInstance) return;
    setIsProfileBusy(true);
    try {
      const next = await window.api.profiles.deleteSnapshot(activeInstance.rootPath, snapshotId);
      setProfileState(next);
      addToast('info', 'Snapshot Deleted', 'Checkpoint removed from Vault.');
    } catch (err: any) {
      addToast('error', 'Delete Failed', err.message);
    } finally {
      setIsProfileBusy(false);
    }
  };

  const handlePruneSnapshots = async () => {
    if (!activeInstance) return;
    setIsProfileBusy(true);
    try {
      const next = await window.api.profiles.pruneSnapshots(
        activeInstance.rootPath,
        settings.maxSnapshots || 10
      );
      setProfileState(next);
      addToast('info', 'Vault Pruned', `Retained latest ${settings.maxSnapshots || 10} snapshots.`);
    } catch (err: any) {
      addToast('error', 'Prune Failed', err.message);
    } finally {
      setIsProfileBusy(false);
    }
  };

  // --- Priority 3: Shaderpacks & Resource Packs Engine ---
  const handleActivateShader = async (shaderFileName: string | null) => {
    if (!activeInstance) return;
    try {
      await window.api.content.setActiveShader(activeInstance.rootPath, shaderFileName);
      addToast(
        'success',
        shaderFileName ? 'Shader Activated' : 'Shaders Cleared',
        shaderFileName ? `${shaderFileName} set as active shader.` : 'Switched back to Vanilla rendering.'
      );
      await refreshInstanceEcosystem(activeInstance, filter.loader, filter.version);
    } catch (err: any) {
      addToast('error', 'Shader Activation Failed', err.message);
    }
  };

  const handleReorderResourcePacks = async (orderedFilenames: string[]) => {
    if (!activeInstance) return;
    try {
      await window.api.content.reorderResourcePacks(activeInstance.rootPath, orderedFilenames);
      await refreshInstanceEcosystem(activeInstance, filter.loader, filter.version);
    } catch (err: any) {
      addToast('error', 'Reorder Failed', err.message);
    }
  };

  const handleTogglePack = async (pack: InstalledPackItem) => {
    if (!activeInstance) return;
    try {
      await window.api.content.togglePack(activeInstance.rootPath, pack.filePath);
      await refreshInstanceEcosystem(activeInstance, filter.loader, filter.version);
    } catch (err: any) {
      addToast('error', 'Toggle Pack Failed', err.message);
    }
  };

  const handleDeletePack = (pack: InstalledPackItem) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: true,
      confirmLabel: 'Delete Pack',
      title: `Delete ${pack.name}?`,
      message: `Permanently delete "${pack.fileName}" from your ${pack.contentType === 'shader' ? 'shaderpacks' : 'resourcepacks'} folder?`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        try {
          await window.api.content.deletePack(activeInstance.rootPath, pack.filePath);
          addToast('info', 'Pack Deleted', `${pack.fileName} removed.`);
          await refreshInstanceEcosystem(activeInstance, filter.loader, filter.version);
        } catch (err: any) {
          addToast('error', 'Delete Pack Failed', err.message);
        }
      },
    });
  };

  // --- Priority 5: Mod Loader & Java Runtime Auto-Installer ---
  const handleRequestInstallLoader = (
    loaderTarget: Exclude<ModSearchFilter['loader'], 'all'>,
    gameVersion: string,
    loaderVersion?: string
  ) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: false,
      confirmLabel: `Install ${loaderTarget.toUpperCase()}`,
      title: `Install ${loaderTarget.toUpperCase()} ${gameVersion}?`,
      message: `Installs ${loaderTarget.toUpperCase()} profile into versions/ for "${activeInstance.name}", backs up launcher_profiles.json, and switches your workspace filter to ${loaderTarget.toUpperCase()} ${gameVersion}.`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsRuntimeBusy(true);
        try {
          const result = await window.api.runtime.installLoader({
            rootPath: activeInstance.rootPath,
            loader: loaderTarget,
            gameVersion,
            loaderVersion,
          });
          addToast('success', 'Loader Installed', result.message);
          const rescanned = await window.api.instances.scan().catch(() => instances);
          setInstances(rescanned);
          const matchedInst = rescanned.find(
            (i) => i.rootPath.toLowerCase() === activeInstance.rootPath.toLowerCase()
          );
          if (matchedInst) setActiveInstance(matchedInst);
          setFilter((prev) => ({
            ...prev,
            loader: loaderTarget,
            version: gameVersion,
            offset: 0,
          }));
          setRuntimeRefreshTrigger((c) => c + 1);
          await syncInstanceFull(matchedInst || activeInstance, loaderTarget, gameVersion);
        } catch (err: any) {
          addToast('error', 'Loader Install Failed', err.message || 'Could not install mod loader.');
        } finally {
          setIsRuntimeBusy(false);
        }
      },
    });
  };

  const handleRequestInstallJava = (major: 8 | 17 | 21) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: false,
      confirmLabel: `Install & Bind Java ${major}`,
      title: `Install Portable Temurin Java ${major}?`,
      message: `Downloads official SHA-256 verified Eclipse Temurin JRE ${major} into .modvault/runtimes/ (zero Admin required) and backs up + binds your launcher Java setting.`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsRuntimeBusy(true);
        try {
          const res = await window.api.runtime.installPortableJava(
            activeInstance.rootPath,
            major,
            true
          );
          addToast('success', `Java ${major} Ready`, res.message);
          setRuntimeRefreshTrigger((c) => c + 1);
          await syncInstanceFull(activeInstance, filter.loader, filter.version);
        } catch (err: any) {
          addToast('error', 'Java Install Failed', err.message || 'Could not install Java runtime.');
        } finally {
          setIsRuntimeBusy(false);
        }
      },
    });
  };

  const handleRequestBindJava = (javaExePath: string) => {
    if (!activeInstance) return;
    setConfirmModal({
      isOpen: true,
      isDestructive: false,
      confirmLabel: 'Bind Runtime',
      title: 'Bind Selected Java Runtime?',
      message: `SculkDock will back up your launcher config first and bind "${javaExePath}" to "${activeInstance.name}".`,
      onConfirm: async () => {
        setConfirmModal((prev) => ({ ...prev, isOpen: false }));
        setIsRuntimeBusy(true);
        try {
          const updated = await window.api.runtime.bindJava(activeInstance.rootPath, javaExePath);
          addToast(
            'success',
            'Java Runtime Bound',
            `Updated ${updated.join(', ') || 'launcher config'} safely.`
          );
          setRuntimeRefreshTrigger((c) => c + 1);
        } catch (err: any) {
          addToast('error', 'Bind Failed', err.message || 'Could not bind Java runtime.');
        } finally {
          setIsRuntimeBusy(false);
        }
      },
    });
  };

  const handleCancelDownload = (downloadId: string) => {
    window.api.installer.cancelDownload(downloadId);
    setDownloadItems((prev) => {
      const next = new Map(prev);
      next.delete(downloadId);
      return next;
    });
    addToast('info', 'Download Cancelled', 'Active transfer stopped.');
  };

  // 8. Add Custom Minecraft Folder
  const handleAddCustomFolder = async () => {
    try {
      const folderPath = await window.api.instances.selectFolder();
      if (!folderPath) return;

      const analyzed = await window.api.instances.analyzeFolder(folderPath);
      if (analyzed) {
        const updatedCustom = [...(settings.customInstances || []), analyzed];
        const newSettings = await window.api.settings.save({
          customInstances: updatedCustom,
          selectedInstanceId: analyzed.id,
        });

        setSettings(newSettings);
        setInstances((prev) => [...prev, analyzed]);
        setActiveInstance(analyzed);
        const detVer = sanitizeMcVersion(analyzed.detectedVersion, filter.version);
        const detLdr = analyzed.detectedLoader || filter.loader;
        await syncInstanceFull(analyzed, detLdr, detVer);
        addToast('success', 'Custom Folder Added', analyzed.name);
      }
    } catch (err: any) {
      addToast('error', 'Invalid Directory', err.message);
    }
  };

  const handleSelectInstance = (inst: MinecraftInstance) => {
    setActiveInstance(inst);
    window.api.settings.save({ selectedInstanceId: inst.id });
    const detVer = sanitizeMcVersion(inst.detectedVersion, filter.version);
    const detLdr = inst.detectedLoader || filter.loader;
    syncInstanceFull(inst, detLdr, detVer);
    if (inst.detectedVersion) {
      setFilter((prev) => ({
        ...prev,
        version: detVer,
        loader: detLdr,
      }));
    }
  };

  const handleOpenUpdaterModal = useCallback((mode: 'update' | 'migrate' = 'update') => {
    setUpdaterModalMode(mode);
    setIsUpdaterModalOpen(true);
  }, []);

  const handleFindAlternativeMod = useCallback(
    (modQuery: string, targetLoader: Exclude<ModLoader, 'all'>, targetVersion: string) => {
      setIsUpdaterModalOpen(false);
      setFilter((prev) => ({
        ...prev,
        projectType: 'mod',
        category: 'all',
        query: modQuery,
        loader: targetLoader,
        version: targetVersion,
        offset: 0,
      }));
      setCurrentTab('explore');
    },
    []
  );

  const handleCompleteMigrationExecution = useCallback(
    async (
      _result: MigrationExecuteResult,
      targetLoader: Exclude<ModLoader, 'all'>,
      targetVersion: string
    ) => {
      try {
        const scanned = await window.api.instances.scan();
        setInstances(scanned);
        if (activeInstance) {
          const updatedInst =
            scanned.find((i) => i.id === activeInstance.id || i.rootPath === activeInstance.rootPath) ||
            activeInstance;
          setActiveInstance(updatedInst);
          setFilter((prev) => ({
            ...prev,
            loader: targetLoader,
            version: targetVersion,
            offset: 0,
          }));
          setRuntimeRefreshTrigger((n) => n + 1);
          await syncInstanceFull(updatedInst, targetLoader, targetVersion);
        }
      } catch (err) {
        console.error('Post-migration sync failed:', err);
      }
    },
    [activeInstance, syncInstanceFull]
  );

  const activeProfileName = useMemo(() => {
    if (!profileState) return undefined;
    return profileState.profiles.find((p) => p.id === profileState.activeProfileId)?.name;
  }, [profileState]);

  const mobileNavItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Home', icon: McGrassBlockIcon },
    { id: 'free_games', label: 'Free', icon: McEmeraldIcon },
    { id: 'explore', label: 'Mods', icon: McCompassIcon },
    { id: 'installed', label: 'My Mods', icon: McChestIcon },
    { id: 'presets', label: 'Packs', icon: McAnvilIcon },
    { id: 'coop', label: 'Friends', icon: McLanIcon },
    { id: 'skins', label: 'Skins', icon: McSkinIcon },
    { id: 'settings', label: 'Settings', icon: McRedstoneIcon },
  ];

  const fpsStarterBundle: PresetBundle = {
    id: 'fps-booster',
    title: 'FPS Booster Pack',
    subtitle: 'Optimization Pack',
    description: 'Essential Sodium + Lithium + FerriteCore + Entity Culling starter stack.',
    targetLoader: filter.loader === 'all' ? 'fabric' : filter.loader,
    modSlugs: ['sodium', 'lithium', 'ferrite-core', 'entityculling'],
    modNames: ['Sodium', 'Lithium', 'FerriteCore', 'Entity Culling'],
    badge: 'FEATURED',
  };

  const handleSplashComplete = useCallback(() => {
    hasPlayedStartupSplash = true;
    setShowSplash(false);
  }, []);

  return (
    <MotionConfig reducedMotion={isLowRamActive ? 'always' : 'user'}>
      {showSplash && (
        <StartupSplash
          isAppReady={isAppReady}
          statusText={bootStatus}
          enabled={showSplash}
          lowRamMode={isLowRamActive}
          onComplete={handleSplashComplete}
        />
      )}
      <div
        className={`relative flex flex-col h-screen w-screen overflow-hidden bg-obsidian-950 text-slate-200 antialiased font-sans transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          showSplash && !isLowRamActive ? 'opacity-95 scale-[0.992]' : 'opacity-100 scale-100'
        }`}
      >
        {/* Static Low-GPU Minecraft Biome Panorama Backdrop */}
        <div className="mc-panorama-bg" aria-hidden="true" />

        {/* Custom Minecraft Lobby Titlebar (Frameless Electron Window Controls) */}
        <WindowTitleBar
          activeLoader={activeInstance?.detectedLoader || filter.loader}
          activeVersion={activeInstance?.detectedVersion || filter.version}
        />

        {/* Top Buffer Loading Bar (unmounted when idle to keep 0% idle GPU/CPU) */}
        <div
          className={`h-[3px] w-full bg-black/50 overflow-hidden relative z-50 shrink-0 ${isLoadingMods ? 'opacity-100' : 'opacity-0'
            }`}
        >
          {isLoadingMods && (
            <div className="absolute top-0 bottom-0 left-0 bg-[#55ff55] animate-yt-progress w-full" />
          )}
        </div>

        {/* Main App Workspace Shell */}
        <div className="relative z-10 flex flex-1 min-h-0 overflow-hidden">
          <Sidebar
            currentTab={currentTab}
            onSelectTab={setCurrentTab}
            installedCount={installedMods.length}
            activeInstance={activeInstance}
            onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
            onOpenModsFolder={() =>
              activeInstance && window.api.mods.openFolder(activeInstance.modsPath)
            }
            engineState={engineState}
            ramAllocationMB={settings.ramAllocationMB || 8192}
            mcTheme={mcTheme}
            onToggleMcTheme={handleToggleMcTheme}
            onOpenTutorial={() => setIsTutorialOpen(true)}
            hasAppUpdate={Boolean(appUpdateInfo?.hasUpdate)}
            appUpdateVersion={appUpdateInfo?.latestVersion}
            currentAppVersion={appCurrentVersion}
            onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
          />

          <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-transparent">
            <Header
              activeInstance={activeInstance}
              onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
              filter={filter}
              onFilterChange={handleFilterChange}
              onSearchSubmitOrNavigate={() => setCurrentTab('explore')}
              onRefresh={() => fetchMods({ ...filter, offset: 0 })}
              isLoading={isLoadingMods}
              activeDownloadsCount={activeDownloadsCount}
              onOpenModsFolder={() =>
                activeInstance && window.api.mods.openFolder(activeInstance.modsPath)
              }
              onOpenDownloadManager={() => setIsDownloadManagerOpen(true)}
              onOpenTutorial={() => setIsTutorialOpen(true)}
              hasAppUpdate={Boolean(appUpdateInfo?.hasUpdate)}
              appUpdateVersion={appUpdateInfo?.latestVersion}
              onOpenUpdateModal={() => setIsUpdateModalOpen(true)}
              currentTab={currentTab}
              mcTheme={mcTheme}
              onToggleMcTheme={handleToggleMcTheme}
            />

            {/* Scrollable Stage Area with View Transition */}
            <main className="flex-1 overflow-y-auto px-3 sm:px-5 lg:px-7 py-4 sm:py-6 space-y-5">
              {appUpdateInfo?.hasUpdate &&
                dismissedUpdateVersion !== appUpdateInfo.latestVersion && (
                  <AppUpdateBanner
                    updateInfo={appUpdateInfo}
                    onOpenDetails={() => setIsUpdateModalOpen(true)}
                    onDownloadUpdate={() => {
                      setIsUpdateModalOpen(true);
                      handleInstallAppUpdate();
                    }}
                    onDismiss={() => {
                      setDismissedUpdateVersion(appUpdateInfo.latestVersion);
                      try {
                        window.localStorage.setItem(
                          'sculkdock-dismissed-update-version',
                          appUpdateInfo.latestVersion
                        );
                      } catch {
                        // ignore storage error
                      }
                    }}
                  />
                )}
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentTab}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-6"
                >
                  {currentTab === 'dashboard' && (
                    <DashboardView
                      activeInstance={activeInstance}
                      installedMods={installedMods}
                      recommendedMods={mods}
                      downloadItems={activeDownloadsByModId}
                      ramAllocationMB={settings.ramAllocationMB || 8192}
                      healthReport={healthReport}
                      isScanningHealth={isScanningHealth}
                      activeProfileName={activeProfileName}
                      launchProgress={launchProgress}
                      onPlayClick={() => handleLaunchMinecraft()}
                      onOpenConsoleModal={() => setIsConsoleModalOpen(true)}
                      onOpenCrashDoctor={() => setIsCrashDoctorOpen(true)}
                      pendingUpdatesCount={pendingUpdatePlan?.readyToUpdateCount || 0}
                      onOpenUpdatesModal={handleOpenUpdaterModal}
                      onSelectMod={(m) => setSelectedModForDetail(m)}
                      onInstallMod={(m) => handleInstallMod(m)}
                      onEquipFpsStarter={() => handleInstallBundle(fpsStarterBundle)}
                      isInstallingStarter={installingBundleId === 'fps-booster'}
                      onChangeRam={handleRamAllocationChange}
                      onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
                      externalLaunchers={externalLaunchers}
                      onLaunchExternalLauncher={handleLaunchExternalLauncher}
                      onPickExternalLauncher={handlePickExternalLauncher}
                      onOpenSettings={() => setCurrentTab('settings')}
                      onOpenTutorial={() => setIsTutorialOpen(true)}
                      onNavigateToInstalled={() => setCurrentTab('installed')}
                      onNavigateToExplore={() => setCurrentTab('explore')}
                      onNavigateToCoop={() => setCurrentTab('coop')}
                    />
                  )}

                  {currentTab === 'explore' && (
                    <>
                      {(filter.projectType || 'mod') === 'mod' && (
                        <FeaturedHero
                          onInstallBundle={() => handleInstallBundle(fpsStarterBundle)}
                          isInstalling={installingBundleId === 'fps-booster'}
                          isInstalled={installedBundleIds.has('fps-booster')}
                          activeLoader={filter.loader}
                          activeVersion={filter.version}
                        />
                      )}

                      <ModGrid
                        mods={mods}
                        contentType={filter.projectType || 'mod'}
                        hardwareProfile={hardwareProfile}
                        installedModSlugs={discoverInstalledSlugs}
                        installedMods={installedMods}
                        downloadItems={activeDownloadsByModId}
                        isLoading={isLoadingMods}
                        searchError={searchError}
                        onRetrySearch={() => fetchMods({ ...filter, offset: 0 })}
                        onInstallMod={(m) => handleInstallMod(m)}
                        onUninstallMod={handleUninstallMod}
                        onToggleInstalledMod={handleToggleInstalledMod}
                        onSelectMod={(m) => setSelectedModForDetail(m)}
                        onLoadMore={handleLoadMore}
                        hasMore={totalModsCount > 0 ? mods.length < totalModsCount : true}
                        onResetFilter={() =>
                          handleFilterChange({ query: '', category: 'all', offset: 0 })
                        }
                        totalModsCount={totalModsCount}
                      />
                    </>
                  )}

                  {currentTab === 'presets' && (
                    <Suspense fallback={<div className="h-48 mc-panel shimmer-mask" />}>
                      <QuickPresets
                        activeLoader={filter.loader}
                        activeVersion={filter.version}
                        ramAllocationMB={settings.ramAllocationMB || 8192}
                        initialHardware={hardwareProfile}
                        onChangeRam={handleRamAllocationChange}
                        onInstallBundle={handleInstallBundle}
                        installingBundleId={installingBundleId}
                        installedBundleIds={installedBundleIds}
                        onInstallLiveModpack={(m) => handleInstallMod(m)}
                        onInspectLiveModpack={(m) => setSelectedModForDetail(m)}
                        onBrowseAllModpacks={() => {
                          handleFilterChange({ projectType: 'modpack', category: 'all' });
                          setCurrentTab('explore');
                        }}
                        onHardwareLoaded={setHardwareProfile}
                      />
                    </Suspense>
                  )}

                  {currentTab === 'installed' && (
                    <Suspense fallback={<div className="h-48 mc-panel shimmer-mask" />}>
                      <InstalledModsView
                        installedMods={installedMods}
                        modsPath={activeInstance?.modsPath || '%APPDATA%\\.minecraft\\mods'}
                        onToggleMod={handleToggleInstalledMod}
                        onBatchToggle={handleBatchToggle}
                        onEnableAllDisabled={handleEnableAllDisabled}
                        onUninstallMod={handleDeleteInstalledMod}
                        onBatchUninstall={handleBatchUninstall}
                        onInspectMod={handleInspectInstalledMod}
                        onUpdateMod={handleUpdateInstalledMod}
                        onRefresh={() =>
                          activeInstance &&
                          syncInstanceFull(activeInstance, filter.loader, filter.version)
                        }
                        onOpenFolder={() =>
                          activeInstance && window.api.mods.openFolder(activeInstance.modsPath)
                        }
                        isLoading={isLoadingInstalled}
                        activeInstance={activeInstance}
                        onNavigateToExplore={(cType) => {
                          if (cType) {
                            handleFilterChange({ projectType: cType });
                          }
                          setCurrentTab('explore');
                        }}
                        onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
                        healthReport={healthReport}
                        isScanningHealth={isScanningHealth}
                        onOpenCrashDoctor={() => setIsCrashDoctorOpen(true)}
                        onOpenModpackModal={(initialTab) => {
                          setModpackInitialPreview(null);
                          setModpackModalInitialTab(initialTab);
                          setIsModpackModalOpen(true);
                        }}
                        pendingUpdatePlan={pendingUpdatePlan}
                        onOpenUpdatesMigrator={handleOpenUpdaterModal}
                        profileState={profileState}
                        isProfileBusy={isProfileBusy}
                        onCreateProfile={handleCreateProfile}
                        onSwitchProfile={handleSwitchProfile}
                        onDeleteProfile={handleDeleteProfile}
                        onCreateSnapshot={handleCreateSnapshot}
                        onRestoreSnapshot={handleRestoreSnapshot}
                        onDeleteSnapshot={handleDeleteSnapshot}
                        onPruneSnapshots={handlePruneSnapshots}
                        installedShaders={installedShaders}
                        installedResourcePacks={installedResourcePacks}
                        shaderStatus={shaderStatus}
                        onActivateShader={handleActivateShader}
                        onInstallShaderLoader={handleInstallShaderLoader}
                        onReorderResourcePacks={handleReorderResourcePacks}
                        onTogglePack={handleTogglePack}
                        onDeletePack={handleDeletePack}
                      />
                    </Suspense>
                  )}

                  {currentTab === 'free_games' && (
                    <Suspense fallback={<div className="h-64 mc-panel shimmer-mask" />}>
                      <FreeGamesView onToast={addToast} />
                    </Suspense>
                  )}

                  {currentTab === 'skins' && (
                    <Suspense fallback={<div className="h-64 mc-panel shimmer-mask" />}>
                      <SkinLibraryView
                        activeInstance={activeInstance}
                        onToast={addToast}
                        onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
                      />
                    </Suspense>
                  )}

                  {currentTab === 'coop' && (
                    <Suspense fallback={<div className="h-64 mc-panel shimmer-mask" />}>
                      <CoopHostView
                        activeInstance={activeInstance}
                        activeLoader={filter.loader}
                        activeVersion={filter.version}
                        installedModsCount={installedMods.length}
                        onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
                        onImportShareCode={async (shareCode) => {
                          if (!activeInstance) return;
                          try {
                            const preview = await window.api.modpacks.inspectShareCode(
                              shareCode,
                              activeInstance.rootPath,
                              filter.loader,
                              filter.version
                            );
                            setModpackInitialPreview({ ...preview, sourceCode: shareCode });
                            setModpackModalInitialTab('import');
                            setIsModpackModalOpen(true);
                          } catch (err: any) {
                            addToast(
                              'error',
                              'Sync Code Invalid',
                              err?.message || 'Could not inspect SD1 modpack invite code.'
                            );
                          }
                        }}
                        onBrowseCoopMods={(searchQuery) => {
                          setFilter((prev) => ({
                            ...prev,
                            projectType: 'mod',
                            category: 'all',
                            query: searchQuery,
                            offset: 0,
                          }));
                          setCurrentTab('explore');
                        }}
                        onLaunchJoinServer={async (host, port) => {
                          await handleLaunchMinecraft({ host, port });
                        }}
                        onToast={addToast}
                      />
                    </Suspense>
                  )}

                  {currentTab === 'settings' && (
                    <Suspense fallback={<div className="h-48 mc-panel shimmer-mask" />}>
                      <LauncherSettings
                        settings={settings}
                        activeInstance={activeInstance}
                        installedMods={installedMods}
                        onSaveSettings={(updates) => {
                          window.api.settings
                            .save(updates)
                            .then((updated) => {
                              setSettings(updated);
                              addToast('success', 'Settings Saved', 'Preferences persisted.');
                            })
                            .catch((err) => {
                              addToast('error', 'Save Failed', err.message || 'Could not save config.');
                            });
                        }}
                        onOpenFolder={(p) => window.api.mods.openFolder(p)}
                        onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
                        mcTheme={mcTheme}
                        onToggleMcTheme={handleToggleMcTheme}
                        activeLoader={filter.loader}
                        activeVersion={filter.version}
                        onRequestInstallLoader={handleRequestInstallLoader}
                        onRequestInstallJava={handleRequestInstallJava}
                        onRequestBindJava={handleRequestBindJava}
                        isRuntimeBusy={isRuntimeBusy}
                        runtimeRefreshTrigger={runtimeRefreshTrigger}
                        appUpdateInfo={appUpdateInfo}
                        appCurrentVersion={appCurrentVersion}
                        isCheckingAppUpdate={isCheckingAppUpdate}
                        onCheckAppUpdates={() => handleCheckAppUpdates(true)}
                        onOpenAppUpdateModal={() => setIsUpdateModalOpen(true)}
                      />
                    </Suspense>
                  )}
                </motion.div>
              </AnimatePresence>
            </main>

            {/* Legacy-Style Sticky Bottom Play Bar */}
            <BottomPlayBar
              activeInstance={activeInstance}
              activeAccount={activeAccount}
              launchableVersions={launchableVersions}
              selectedVersionId={selectedLaunchVersionId}
              onSelectVersionId={setSelectedLaunchVersionId}
              selectedFlavor={selectedFlavor}
              onSelectFlavor={setSelectedFlavor}
              onQuickOfflineRename={async (username) => {
                try {
                  const next = await window.api.accounts.setQuickOffline(username);
                  setAccountsState(next);
                  addToast('success', 'Player Updated', `Ready to play as ${username}`);
                } catch (err: any) {
                  addToast('error', 'Invalid Username', err?.message || '3-16 letters/numbers/underscore.');
                }
              }}
              ramAllocationMB={settings.ramAllocationMB || 8192}
              progressState={launchProgress}
              activeDownloadsCount={Array.from(downloadItems.values()).filter(
                (d) =>
                  d.status === 'downloading' ||
                  d.status === 'verifying' ||
                  d.status === 'installing'
              ).length}
              onOpenAccountModal={() => setIsAccountModalOpen(true)}
              onOpenConsoleModal={() => setIsConsoleModalOpen(true)}
              onOpenDownloadManager={() => setIsDownloadManagerOpen(true)}
              primaryExternalLauncher={
                externalLaunchers.find((l) => l.source === activeInstance?.launcherType) ||
                externalLaunchers[0] ||
                null
              }
              onLaunchExternalLauncher={handleLaunchExternalLauncher}
              onPlayClick={() => handleLaunchMinecraft()}
              onStopClick={handleStopMinecraft}
            />

            {/* Mobile & Tablet Bottom Navigation Bar (< 1024px) */}
            <nav
              aria-label="Mobile Navigation"
              className="lg:hidden mc-panel border-t-2 px-1 sm:px-2 py-1.5 grid grid-cols-8 gap-0.5 sm:gap-1.5 shrink-0 z-40"
            >
              {mobileNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = currentTab === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setCurrentTab(item.id)}
                    className={`flex flex-col items-center justify-center py-1.5 px-1 text-[9px] sm:text-[10px] font-medium relative min-w-0 ${isActive ? 'mc-btn-green' : 'mc-btn'
                      }`}
                  >
                    <Icon className="w-4 h-4 mb-0.5 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">{item.label}</span>
                    {item.id === 'installed' && installedMods.length > 0 && (
                      <span className="absolute top-0.5 right-1 sm:right-2 px-1 bg-black/70 text-[#55ff55] text-[9px] font-mono tabular-nums border border-black">
                        {installedMods.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        </div>

        {/* Modals, Drawers & Notifications */}
        <DownloadManagerModal
          isOpen={isDownloadManagerOpen}
          onClose={() => setIsDownloadManagerOpen(false)}
          downloadItems={Array.from(downloadItems.values())}
          onCancelDownload={handleCancelDownload}
          onClearCompleted={() => {
            setDownloadItems((prev) => {
              const next = new Map();
              for (const [k, v] of prev.entries()) {
                if (
                  v.status === 'downloading' ||
                  v.status === 'verifying' ||
                  v.status === 'installing'
                ) {
                  next.set(k, v);
                }
              }
              return next;
            });
          }}
        />

        <OnboardingModal
          isOpen={isOnboardingOpen}
          onFinish={() => {
            setIsOnboardingOpen(false);
            window.api.settings.save({ firstLaunchDone: true });
          }}
          instances={instances}
          activeInstance={activeInstance}
          onSelectInstance={handleSelectInstance}
          onAddCustomFolder={handleAddCustomFolder}
          onOpenTutorial={() => setIsTutorialOpen(true)}
          onChooseFreeGames={() => setCurrentTab('free_games')}
          onChooseMicrosoftSignIn={() => setIsAccountModalOpen(true)}
        />

        <ErrorBoundary fallbackTitle="Tutorial Error">
          <Suspense fallback={null}>
            <TutorialModal
              isOpen={isTutorialOpen}
              onClose={() => setIsTutorialOpen(false)}
              onNavigateTab={(tab) => setCurrentTab(tab)}
              onOpenInstanceModal={() => setIsInstanceModalOpen(true)}
              onOpenCrashDoctor={() => setIsCrashDoctorOpen(true)}
              onOpenMigrator={() => handleOpenUpdaterModal('migrate')}
            />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary fallbackTitle="Mod Details Error">
          <Suspense fallback={null}>
            <ModDetailDrawer
              mod={selectedModForDetail}
              isOpen={Boolean(selectedModForDetail)}
              onClose={() => setSelectedModForDetail(null)}
              isInstalled={Boolean(
                selectedModForDetail &&
                ((selectedModForDetail.slug &&
                  discoverInstalledSlugs.has(selectedModForDetail.slug.toLowerCase())) ||
                  (selectedModForDetail.project_id &&
                    discoverInstalledSlugs.has(selectedModForDetail.project_id.toLowerCase())))
              )}
              onInstall={(m, ver) => handleInstallMod(m, ver)}
              activeLoader={filter.loader}
              activeVersion={filter.version}
              contentType={filter.projectType || 'mod'}
            />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary fallbackTitle="Crash Doctor Error">
          <Suspense fallback={null}>
            <CrashDoctorModal
              isOpen={isCrashDoctorOpen}
              onClose={() => setIsCrashDoctorOpen(false)}
              report={healthReport}
              isScanning={isScanningHealth}
              onRescan={() =>
                activeInstance &&
                refreshInstanceEcosystem(activeInstance, filter.loader, filter.version)
              }
              onRequestApplyFix={handleRequestApplyDoctorFix}
            />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary fallbackTitle="Modpack Error">
          <Suspense fallback={null}>
            <ModpackModal
              isOpen={isModpackModalOpen}
              initialTab={modpackModalInitialTab}
              initialPreview={modpackInitialPreview}
              onClose={() => {
                setIsModpackModalOpen(false);
                setModpackInitialPreview(null);
              }}
              instanceRoot={activeInstance?.rootPath || ''}
              activeLoader={filter.loader}
              activeVersion={filter.version}
              profileState={profileState}
              hardwareProfile={hardwareProfile}
              onApplyRecommendedRam={handleRamAllocationChange}
              onCompleteInstall={async () => {
                if (activeInstance) {
                  await syncInstanceFull(activeInstance, filter.loader, filter.version);
                }
              }}
              onToast={addToast}
            />
          </Suspense>
        </ErrorBoundary>

        <ErrorBoundary fallbackTitle="Updater & Migrator Error">
          <Suspense fallback={null}>
            <UpdatesMigratorModal
              isOpen={isUpdaterModalOpen}
              onClose={() => setIsUpdaterModalOpen(false)}
              initialMode={updaterModalMode}
              initialPlan={pendingUpdatePlan}
              activeInstance={activeInstance}
              installedMods={installedMods}
              activeLoader={filter.loader}
              activeVersion={filter.version}
              onFindAlternative={handleFindAlternativeMod}
              onCompleteExecution={handleCompleteMigrationExecution}
              onToast={addToast}
            />
          </Suspense>
        </ErrorBoundary>

        <AccountModal
          isOpen={isAccountModalOpen}
          onClose={() => setIsAccountModalOpen(false)}
          accountsState={accountsState}
          onAccountsUpdated={(next) => {
            setAccountsState(next);
            const activeAcc = next.accounts.find((a) => a.id === next.activeAccountId);
            addToast('success', 'Microsoft Signed In', `Welcome back, ${activeAcc?.username || 'Player'}!`);
          }}
          onAddOffline={async (username) => {
            try {
              const next = await window.api.accounts.addOffline(username);
              setAccountsState(next);
              addToast('success', 'Offline Player Ready', `Active profile: ${username}`);
            } catch (err: any) {
              addToast('error', 'Invalid Username', err?.message || 'Could not add local account.');
            }
          }}
          onSignInMicrosoft={async () => {
            try {
              const next = await window.api.accounts.signInMicrosoft();
              setAccountsState(next);
              const activeAcc = next.accounts.find((a) => a.id === next.activeAccountId);
              addToast('success', 'Microsoft Signed In', `Welcome back, ${activeAcc?.username || 'Player'}!`);
            } catch (err: any) {
              addToast('error', 'Microsoft Sign-In Failed', err?.message || 'Authentication cancelled.');
            }
          }}
          onSelectAccount={async (accountId) => {
            try {
              const next = await window.api.accounts.select(accountId);
              setAccountsState(next);
            } catch (err: any) {
              addToast('error', 'Switch Failed', err?.message || 'Could not switch account.');
            }
          }}
          onRemoveAccount={async (accountId) => {
            try {
              const next = await window.api.accounts.remove(accountId);
              setAccountsState(next);
              addToast('info', 'Account Removed', 'Player removed from SculkDock.');
            } catch (err: any) {
              addToast('error', 'Remove Failed', err?.message || 'Could not remove account.');
            }
          }}
        />

        <GameConsoleModal
          isOpen={isConsoleModalOpen}
          onClose={() => setIsConsoleModalOpen(false)}
          logs={launchConsoleLogs}
          progressState={launchProgress}
          onClearLogs={() => {
            setLaunchConsoleLogs([]);
            window.api.launcher.clearLogs().catch(() => { });
          }}
          onStopGame={handleStopMinecraft}
          onOpenCrashDoctor={() => setIsCrashDoctorOpen(true)}
          onToast={addToast}
        />

        <InstanceModal
          isOpen={isInstanceModalOpen}
          onClose={() => setIsInstanceModalOpen(false)}
          instances={instances}
          activeInstanceId={activeInstance?.id || null}
          activeLoader={filter.loader}
          activeVersion={filter.version}
          onSelectInstance={handleSelectInstance}
          onAddCustomFolder={handleAddCustomFolder}
          onRescan={async () => {
            setIsScanningInstances(true);
            try {
              const scanned = await window.api.instances.scan();
              setInstances(scanned);
              addToast('success', 'Scan Complete', `Found ${scanned.length} installations.`);
            } finally {
              setIsScanningInstances(false);
            }
          }}
          isScanning={isScanningInstances}
          onRequestInstallLoader={handleRequestInstallLoader}
          onRequestInstallJava={handleRequestInstallJava}
          onRequestBindJava={handleRequestBindJava}
          isRuntimeBusy={isRuntimeBusy}
          runtimeRefreshTrigger={runtimeRefreshTrigger}
        />

        <ConfirmModal
          isOpen={confirmModal.isOpen}
          title={confirmModal.title}
          message={confirmModal.message}
          confirmLabel={confirmModal.confirmLabel}
          isDestructive={confirmModal.isDestructive}
          onConfirm={confirmModal.onConfirm}
          onCancel={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
        />

        <AppUpdateModal
          isOpen={isUpdateModalOpen}
          onClose={() => setIsUpdateModalOpen(false)}
          updateInfo={appUpdateInfo}
          currentVersion={appCurrentVersion}
          isChecking={isCheckingAppUpdate}
          checkError={appUpdateError}
          isInstalling={isInstallingAppUpdate}
          installProgress={appUpdateProgress}
          onCheckNow={() => handleCheckAppUpdates(false)}
          onDownloadUpdate={handleInstallAppUpdate}
        />

        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      </div>
    </MotionConfig>
  );
};
