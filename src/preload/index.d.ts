import { ElectronAPI } from '@electron-toolkit/preload'

interface DownloadProgressData {
  percentage: number
  speed: string
  phase?: string
  isDownloading?: boolean
  downloadFile?: string
  assetsCompleted?: number
  assetsTotal?: number
  assetsRemaining?: number
  remainingBytes?: number
  totalBytes?: number
}

interface MinecraftInstance {
  id: string
  name: string
  version: string
  loader: string
  loaderVersion?: string
  playtime: number
  icon: string
  pinned?: boolean
  javaMinMemory?: string | null
  javaMaxMemory?: string | null
  quickPlayServer?: string
}

interface FavoriteServerItem {
  id: string
  name: string
  address: string
  preferredInstanceId?: string
}

interface ServerPingResult {
  online: boolean
  playersOnline: number
  playersMax: number
  motd: string
  version: string
  icon?: string | null
  latencyMs?: number | null
}

interface MinecraftCapeInfo {
  id: string
  alias: string
  state: 'ACTIVE' | 'INACTIVE'
  url: string
  dataUrl: string | null
}

interface UpdateInstanceData {
  id: string
  name?: string
  icon?: string
  loader?: string
  loaderVersion?: string | null
  pinned?: boolean
  javaMinMemory?: string | null
  javaMaxMemory?: string | null
}

interface CrashReportAnalysis {
  instanceId: string
  instanceName: string
  version: string
  loader: string
  exitCode: number
  title: string
  summary: string
  suggestion: string
  category: 'memory' | 'missing_dep' | 'mod_conflict' | 'gpu' | 'unknown'
  culpritFileName?: string | null
  missingDependency?: string | null
  excerpt?: string
}

interface UpdateModsResult {
  success: boolean
  updatedCount: number
  upToDateCount: number
  skippedCount: number
  updatedMods: Array<{ oldFile: string; newFile: string }>
  message: string
}

interface CreateInstanceData {
  name: string
  version: string
  loader?: string
  loaderVersion?: string
  icon?: string
}

interface ImportInstanceData extends CreateInstanceData {
  sourcePath: string
}

type MinecraftVersionType = 'release' | 'snapshot' | 'old_beta' | 'old_alpha'

interface MinecraftVersionInfo {
  id: string
  type: MinecraftVersionType
  url: string
  releaseTime: string
}

interface AppSettings {
  javaMinMemory: string
  javaMaxMemory: string
  theme: string
  autoUpdate: boolean
  shareServerAddress?: boolean
  readReceiptsEnabled?: boolean
  minimizeOnLaunch?: boolean
  socialSoundEnabled?: boolean
  socialSoundVolume?: number
  onboardingCompleted?: boolean
  customAccentColor?: string | null
  closeToTray?: boolean
  language?: 'es' | 'en'
}

interface PlaytimeStatsSummary {
  totalSeconds: number
  sessionsCount: number
  lastPlayedAt: number | null
  currentStreakDays: number
  longestStreakDays: number
  last7Days: Array<{ date: string; label: string; seconds: number }>
  favoriteInstance: {
    id: string
    name: string
    icon: string
    version: string
    loader: string
    playtime: number
  } | null
  topInstances: Array<{
    id: string
    name: string
    icon: string
    version: string
    loader: string
    playtime: number
  }>
}

interface SystemInfoData {
  totalMemoryGb: number
  freeMemoryGb: number
  recommendedMaxMemoryGb: number
  platform: string
}

interface StorageInstanceItem {
  id: string
  name: string
  totalBytes: number
  logsBytes: number
  crashReportsBytes: number
}

interface StorageBreakdownData {
  totalBytes: number
  reclaimableBytes: number
  logsBytes: number
  crashReportsBytes: number
  tempBytes: number
  instances: StorageInstanceItem[]
}

interface CleanStorageResult {
  success: boolean
  bytesFreed: number
  filesRemoved: number
  message: string
  breakdown: StorageBreakdownData
}

interface UserAccount {
  type: 'microsoft' | 'offline' | 'premium'
  username: string
  uuid: string
  access_token?: string
  client_token?: string
  profile?: any
}

interface AuthData {
  selectedId: string | null
  accounts: UserAccount[]
}

interface SocialUser {
  id: number
  username: string
}

interface SocialSession {
  token: string
  user: SocialUser
  authType: 'premium' | 'offline'
  linkedUuid: string | null
  linkedDeviceId: string | null
}

interface SocialAuthData {
  backendUrl: string
  deviceId: string
  session: SocialSession | null
}

interface ScreenshotData {
  name: string
  path: string
  url: string
  date: number
}

interface CleanLogsResult {
  success: boolean
  mbFreed: number
  message: string
}

interface FabricLoaderInfo {
  version: string
  stable: boolean
}

interface ImportSourceSummary {
  sourcePath: string
  suggestedName: string
  detectedVersion?: string
  detectedLoader?: string
  detectedLoaderVersion?: string
  contentCounts: {
    mods: number
    worlds: number
    resourcepacks: number
    shaderpacks: number
    screenshots: number
  }
  contentEntries: string[]
}

interface ModrinthProject {
  project_id: string
  slug: string
  title: string
  description: string
  icon_url: string
  downloads: number
  author: string
  versions?: string[]
  categories?: string[]
  project_type?: string
}

interface ModrinthProjectVersion {
  id: string
  name: string
  version_number: string
  game_versions: string[]
  loaders: string[]
  date_published: string
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      launchInstance: (instance: MinecraftInstance) => void
      getInstances: () => Promise<MinecraftInstance[]>
      createInstance: (data: CreateInstanceData) => Promise<MinecraftInstance[]>
      updateInstance: (data: UpdateInstanceData) => Promise<MinecraftInstance[]>
      selectInstanceIcon: () => Promise<string | null>
      selectImportSource: () => Promise<ImportSourceSummary | null>
      importInstance: (data: ImportInstanceData) => Promise<{ instances: MinecraftInstance[]; importedEntries: string[] }>
      getMinecraftVersions: () => Promise<MinecraftVersionInfo[]>
      getFabricLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getQuiltLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getForgeLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getNeoForgeLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      deleteInstance: (id: string) => Promise<MinecraftInstance[]>
      onDownloadProgress: (callback: (data: DownloadProgressData) => void) => void
      getSettings: () => Promise<AppSettings>
      saveSettings: (settings: Partial<AppSettings>) => Promise<boolean>
      getPlaytimeStats: () => Promise<PlaytimeStatsSummary>
      getSystemInfo: () => Promise<SystemInfoData>
      getStorageBreakdown: () => Promise<StorageBreakdownData>
      cleanStorage: () => Promise<CleanStorageResult>
      getFavoriteServers: () => Promise<FavoriteServerItem[]>
      saveFavoriteServers: (servers: FavoriteServerItem[]) => Promise<FavoriteServerItem[]>
      pingMinecraftServer: (address: string) => Promise<ServerPingResult>
      loginMicrosoft: () => Promise<AuthData | null>
      loginOffline: (username: string) => Promise<AuthData>
      getAuthData: () => Promise<AuthData>
      getSocialAuthData: () => Promise<SocialAuthData>
      saveSocialAuthData: (data: SocialAuthData) => Promise<SocialAuthData>
      getSfxUrl: (fileName: string) => Promise<string | null>
      switchAccount: (uuid: string) => Promise<AuthData>
      removeAccount: (uuid: string) => Promise<AuthData>
      installMod: (projectId: string, instanceId: string, mcVersion: string, loader: string) => Promise<{success: boolean, message: string, downloadedFiles?: string[]}>;
      searchMods: (query: string, mcVersion?: string, loader?: string) => Promise<ModrinthProject[]>;
      searchModpacks: (query: string, mcVersion?: string, loader?: string) => Promise<ModrinthProject[]>;
      getModpackVersions: (projectId: string) => Promise<ModrinthProjectVersion[]>;
      installModpack: (data: { projectId: string; versionId: string; name?: string; icon?: string }) => Promise<{ instances: MinecraftInstance[]; installedFiles: number; instanceId: string }>;
      openExternalUrl: (url: string) => Promise<boolean>;
      openModsFolder: (instanceId: string) => void;
      getInstalledMods: (instanceId: string) => Promise<{fileName: string, isEnabled: boolean}[]>;
      updateInstanceMods: (instanceId: string, mcVersion: string, loader: string) => Promise<UpdateModsResult>;
      toggleMod: (instanceId: string, fileName: string) => Promise<{success: boolean, newFileName?: string, message?: string}>;
      deleteMod: (instanceId: string, fileName: string) => Promise<{success: boolean, message?: string}>;
      selectAndImportMrpack: () => Promise<{ canceled: boolean; instances?: MinecraftInstance[]; installedFiles?: number; instanceId?: string; instanceName?: string }>;
      importMrpackFile: (filePath: string) => Promise<{ canceled: boolean; instances?: MinecraftInstance[]; installedFiles?: number; instanceId?: string; instanceName?: string }>;
      getPathForFile: (file: File) => string;
      searchModrinthContent: (query: string, contentType: 'shader' | 'resourcepack', mcVersion?: string) => Promise<ModrinthProject[]>;
      installModrinthContent: (projectId: string, instanceId: string, contentType: 'shader' | 'resourcepack', mcVersion: string, loader?: string) => Promise<{ success: boolean; message: string; fileName?: string; shaderEngineInstalled?: string }>;
      getInstalledContent: (instanceId: string, contentType: 'shader' | 'resourcepack') => Promise<{ fileName: string; isEnabled: boolean }[]>;
      toggleContent: (instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => Promise<{ success: boolean; newFileName?: string; message?: string }>;
      deleteContent: (instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => Promise<{ success: boolean; message?: string }>;
      openContentFolder: (instanceId: string, contentType: 'shader' | 'resourcepack') => void;
      getSavedSkins: () => Promise<Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }>>;
      importSkinFile: () => Promise<{ canceled: boolean; skinId?: string; skins?: Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }> }>;
      importSkinByUsername: (username: string) => Promise<{ skinId: string; skins: Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }> }>;
      updateSkinVariant: (skinId: string, variant: 'classic' | 'slim') => Promise<Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }>>;
      deleteSavedSkin: (skinId: string) => Promise<Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }>>;
      getActiveMinecraftSkin: () => Promise<{ hasAccount: boolean; isMicrosoft: boolean; username: string | null; skinUrl: string | null; variant: 'classic' | 'slim'; sessionExpired?: boolean; capes?: MinecraftCapeInfo[]; skins?: Array<{ id: string; name: string; variant: 'classic' | 'slim'; dataUrl: string; createdAt: number }> }>;
      applyMinecraftSkin: (skinId: string, variant?: 'classic' | 'slim') => Promise<{ success: boolean; message: string }>;
      setMinecraftCape: (capeId: string | null) => Promise<{ success: boolean; message: string }>;
      exportInstanceShareManifest: (instanceId: string) => Promise<{ name: string; version: string; loader: string; loaderVersion?: string; mods: Array<{ projectId: string; versionId?: string; fileName: string }>; unresolvedCount: number }>;
      installSharedInstance: (manifest: { name: string; version: string; loader: string; loaderVersion?: string; mods?: Array<{ projectId: string; versionId?: string; fileName?: string }> }) => Promise<{ success: boolean; instanceId?: string; instanceName?: string; installedMods?: number; message: string }>;
      onUpdateAvailable: (callback: (version: string) => void) => void
      startDownloadUpdate: () => void
      onUpdateReady: (callback: () => void) => void
      installUpdate: () => void

      onMinecraftLog: (callback: (log: string) => void) => void
      onMinecraftCrashReport: (callback: (report: CrashReportAnalysis) => void) => void
      onTrayLaunchInstance: (callback: (instance: MinecraftInstance) => void) => () => void
      onSocialGameActivity: (
        callback: (data: {
          state: 'playing' | 'launcher'
          instanceId?: string
          instanceName?: string
          version?: string
          loader?: string
          serverAddress?: string | null
          lanPort?: number | null
        }) => void
      ) => void

      updateDiscordStatus: (details: string, state: string) => void

      getScreenshots: (instanceId: string) => Promise<ScreenshotData[]>
      deleteScreenshot: (instanceId: string, fileName: string) => Promise<boolean>
      copyScreenshotToClipboard: (instanceId: string, fileName: string) => Promise<{ success: boolean; message?: string }>
      openScreenshotFolder: (instanceId: string) => void
      
      // ESTA ES LA QUE FALTABA
      openDataFolder: () => void

      cleanInstanceLogs: (instanceId: string) => Promise<CleanLogsResult>

      // === Controladores de la Ventana Secundaria ===
      openCreateInstanceWindow: () => void
      openModsManagerWindow: (instanceId: string, instanceName: string, version: string, loader: string) => void
      closeCreateInstanceWindow: () => void

      // === Mango World Share (P2P TCP Bridge) ===
      p2pStartGuestProxy: (tunnelId: string) => Promise<{ port: number }>
      p2pHostOpen: (payload: { tunnelId: string; connId: number; lanPort: number }) => void
      p2pTcpWrite: (payload: { tunnelId: string; connId: number; data: Uint8Array }) => void
      p2pTcpCloseConn: (payload: { tunnelId: string; connId: number }) => void
      p2pCloseTunnel: (tunnelId: string) => void
      onP2pTcpEvent: (
        callback: (event: {
          tunnelId: string
          connId: number
          event: 'open' | 'data' | 'close'
          data?: Uint8Array
        }) => void
      ) => void
    }
  }
}
