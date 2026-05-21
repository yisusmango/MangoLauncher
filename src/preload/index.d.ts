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
}

interface CreateInstanceData {
  name: string
  version: string
  loader?: string
  loaderVersion?: string
  icon?: string
}

interface AppSettings {
  javaMinMemory: string
  javaMaxMemory: string
  theme: string
  autoUpdate: boolean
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

declare global {
  interface Window {
    electron: ElectronAPI
    api: {
      launchInstance: (instance: MinecraftInstance) => void
      getInstances: () => Promise<MinecraftInstance[]>
      createInstance: (data: CreateInstanceData) => Promise<MinecraftInstance[]>
      getMinecraftVersions: () => Promise<string[]>
      getFabricLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getQuiltLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getForgeLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      getNeoForgeLoaders: (mcVersion: string) => Promise<FabricLoaderInfo[]>
      deleteInstance: (id: string) => Promise<MinecraftInstance[]>
      onDownloadProgress: (callback: (data: DownloadProgressData) => void) => void
      getSettings: () => Promise<AppSettings>
      saveSettings: (settings: AppSettings) => Promise<boolean>
      loginMicrosoft: () => Promise<AuthData | null>
      loginOffline: (username: string) => Promise<AuthData>
      getAuthData: () => Promise<AuthData>
      switchAccount: (uuid: string) => Promise<AuthData>
      removeAccount: (uuid: string) => Promise<AuthData>
      installMod: (projectId: string, instanceId: string, mcVersion: string, loader: string) => Promise<{success: boolean, message: string, downloadedFiles?: string[]}>;
      openModsFolder: (instanceId: string) => void;
      getInstalledMods: (instanceId: string) => Promise<{fileName: string, isEnabled: boolean}[]>;
      toggleMod: (instanceId: string, fileName: string) => Promise<{success: boolean, newFileName?: string, message?: string}>;
      deleteMod: (instanceId: string, fileName: string) => Promise<{success: boolean, message?: string}>;
      onUpdateAvailable: (callback: (version: string) => void) => void
      startDownloadUpdate: () => void
      onUpdateReady: (callback: () => void) => void
      installUpdate: () => void

      onMinecraftLog: (callback: (log: string) => void) => void

      updateDiscordStatus: (details: string, state: string) => void

      getScreenshots: (instanceId: string) => Promise<ScreenshotData[]>
      deleteScreenshot: (instanceId: string, fileName: string) => Promise<boolean>
      openScreenshotFolder: (instanceId: string) => void
      
      // ESTA ES LA QUE FALTABA
      openDataFolder: () => void

      cleanInstanceLogs: (instanceId: string) => Promise<CleanLogsResult>

      // === Controladores de la Ventana Secundaria ===
      openCreateInstanceWindow: () => void
      openModsManagerWindow: (instanceId: string, instanceName: string, version: string, loader: string) => void
      closeCreateInstanceWindow: () => void
    }
  }
}