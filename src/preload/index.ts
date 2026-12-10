import { contextBridge, ipcRenderer, webUtils } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

interface DownloadProgressData { percentage: number; speed: string; phase?: string; isDownloading?: boolean; downloadFile?: string; assetsCompleted?: number; assetsTotal?: number; assetsRemaining?: number; remainingBytes?: number; totalBytes?: number }
interface MinecraftInstance { id: string; name: string; version: string; loader: string; loaderVersion?: string; playtime: number; icon: string; pinned?: boolean; javaMinMemory?: string | null; javaMaxMemory?: string | null; quickPlayServer?: string }
interface CreateInstanceData { name: string; version: string; loader?: string; loaderVersion?: string; icon?: string }
interface ImportInstanceData extends CreateInstanceData { sourcePath: string }
type MinecraftVersionType = 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
interface MinecraftVersionInfo { id: string; type: MinecraftVersionType; url: string; releaseTime: string }
interface AppSettings { javaMinMemory: string; javaMaxMemory: string; theme: string; autoUpdate: boolean; shareServerAddress?: boolean; readReceiptsEnabled?: boolean; minimizeOnLaunch?: boolean; socialSoundEnabled?: boolean; socialSoundVolume?: number }
interface UserAccount { type: 'microsoft' | 'offline' | 'premium'; username: string; uuid: string; access_token?: string; client_token?: string; profile?: any }
interface AuthData { selectedId: string | null; accounts: UserAccount[] }
interface SocialUser { id: number; username: string }
interface SocialSession { token: string; user: SocialUser; authType: 'premium' | 'offline'; linkedUuid: string | null; linkedDeviceId: string | null }
interface SocialAuthData { backendUrl: string; deviceId: string; session: SocialSession | null }
interface ScreenshotData { name: string; path: string; url: string; date: number }
interface CleanLogsResult { success: boolean; mbFreed: number; message: string }
interface FabricLoaderInfo { version: string; stable: boolean }
interface ImportSourceSummary { sourcePath: string; suggestedName: string; detectedVersion?: string; detectedLoader?: string; detectedLoaderVersion?: string; contentCounts: { mods: number; worlds: number; resourcepacks: number; shaderpacks: number; screenshots: number }; contentEntries: string[] }
interface ModrinthProject { project_id: string; slug: string; title: string; description: string; icon_url: string; downloads: number; author: string; versions?: string[]; categories?: string[]; project_type?: string }
interface ModrinthProjectVersion { id: string; name: string; version_number: string; game_versions: string[]; loaders: string[]; date_published: string }
const api = {
  launchInstance: (instance: MinecraftInstance): void => { ipcRenderer.send('launch-instance', instance) },
  getInstances: async (): Promise<MinecraftInstance[]> => { return await ipcRenderer.invoke('get-instances') },
  createInstance: async (data: CreateInstanceData): Promise<MinecraftInstance[]> => { return await ipcRenderer.invoke('create-instance', data) },
  updateInstance: async (data: { id: string; name?: string; icon?: string; loader?: string; loaderVersion?: string | null; pinned?: boolean; javaMinMemory?: string | null; javaMaxMemory?: string | null }): Promise<MinecraftInstance[]> => {
    return await ipcRenderer.invoke('update-instance', data)
  },
  selectInstanceIcon: async (): Promise<string | null> => { return await ipcRenderer.invoke('select-instance-icon') },
  selectImportSource: async (): Promise<ImportSourceSummary | null> => { return await ipcRenderer.invoke('select-import-source') },
  importInstance: async (data: ImportInstanceData): Promise<{ instances: MinecraftInstance[]; importedEntries: string[] }> => { return await ipcRenderer.invoke('import-instance', data) },
  getMinecraftVersions: async (): Promise<MinecraftVersionInfo[]> => { return await ipcRenderer.invoke('get-minecraft-versions') },
  getFabricLoaders: async (mcVersion: string): Promise<FabricLoaderInfo[]> => { return await ipcRenderer.invoke('get-fabric-loaders', mcVersion) },
  getQuiltLoaders: async (mcVersion: string): Promise<FabricLoaderInfo[]> => { return await ipcRenderer.invoke('get-quilt-loaders', mcVersion) },
  getForgeLoaders: async (mcVersion: string): Promise<FabricLoaderInfo[]> => { return await ipcRenderer.invoke('get-forge-loaders', mcVersion) },
  getNeoForgeLoaders: async (mcVersion: string): Promise<FabricLoaderInfo[]> => { return await ipcRenderer.invoke('get-neoforge-loaders', mcVersion) },
  deleteInstance: async (id: string): Promise<MinecraftInstance[]> => { return await ipcRenderer.invoke('delete-instance', id) },
  onDownloadProgress: (callback: (data: DownloadProgressData) => void): void => { ipcRenderer.on('download-progress', (_, data) => { callback(data) }) },
  getSettings: async (): Promise<AppSettings> => { return await ipcRenderer.invoke('get-settings') },
  saveSettings: async (settings: Partial<AppSettings>): Promise<boolean> => { return await ipcRenderer.invoke('save-settings', settings) },
  getPlaytimeStats: async () => { return await ipcRenderer.invoke('get-playtime-stats') },
  getSystemInfo: async () => { return await ipcRenderer.invoke('get-system-info') },
  getStorageBreakdown: async () => { return await ipcRenderer.invoke('get-storage-breakdown') },
  cleanStorage: async () => { return await ipcRenderer.invoke('clean-storage') },
  getFavoriteServers: async () => { return await ipcRenderer.invoke('get-favorite-servers') },
  saveFavoriteServers: async (servers: Array<{ id: string; name: string; address: string; preferredInstanceId?: string }>) => {
    return await ipcRenderer.invoke('save-favorite-servers', servers)
  },
  pingMinecraftServer: async (address: string) => { return await ipcRenderer.invoke('ping-minecraft-server', address) },
  loginMicrosoft: async (): Promise<AuthData | null> => { return await ipcRenderer.invoke('login-microsoft') },
  loginOffline: async (username: string): Promise<AuthData> => { return await ipcRenderer.invoke('login-offline', username) },
  getAuthData: async (): Promise<AuthData> => { return await ipcRenderer.invoke('get-auth-data') },
  getSocialAuthData: async (): Promise<SocialAuthData> => { return await ipcRenderer.invoke('get-social-auth-data') },
  saveSocialAuthData: async (data: SocialAuthData): Promise<SocialAuthData> => { return await ipcRenderer.invoke('save-social-auth-data', data) },
  getSfxUrl: async (fileName: string): Promise<string | null> => { return await ipcRenderer.invoke('get-sfx-url', fileName) },
  switchAccount: async (uuid: string): Promise<AuthData> => { return await ipcRenderer.invoke('switch-account', uuid) },
  removeAccount: async (uuid: string): Promise<AuthData> => { return await ipcRenderer.invoke('remove-account', uuid) },
  onUpdateAvailable: (callback: (version: string) => void): void => { ipcRenderer.on('update-available', (_, version) => { callback(version) }) },
  startDownloadUpdate: (): void => { ipcRenderer.send('start-update-download') },
  onUpdateReady: (callback: () => void): void => { ipcRenderer.on('update-ready', () => { callback() }) },
  installUpdate: (): void => { ipcRenderer.send('install-update') },
  onMinecraftLog: (callback: (log: string) => void): void => { ipcRenderer.on('minecraft-log', (_, log) => { callback(log) }) },
  onMinecraftCrashReport: (callback: (report: any) => void): void => { ipcRenderer.on('minecraft-crash-report', (_, report) => { callback(report) }) },
  onTrayLaunchInstance: (callback: (instance: any) => void): (() => void) => {
    const listener = (_: Electron.IpcRendererEvent, inst: any) => callback(inst)
    ipcRenderer.on('tray-launch-instance', listener)
    return () => ipcRenderer.removeListener('tray-launch-instance', listener)
  },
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
  ): void => {
    ipcRenderer.on('social-game-activity', (_, data) => {
      callback(data)
    })
  },
  updateDiscordStatus: (details: string, state: string): void => { ipcRenderer.send('update-discord-rpc', { details, state }) },
  getScreenshots: async (instanceId: string): Promise<ScreenshotData[]> => { return await ipcRenderer.invoke('get-screenshots', instanceId) },
  deleteScreenshot: async (instanceId: string, fileName: string): Promise<boolean> => { return await ipcRenderer.invoke('delete-screenshot', instanceId, fileName) },
  copyScreenshotToClipboard: async (instanceId: string, fileName: string): Promise<{ success: boolean; message?: string }> => {
    return await ipcRenderer.invoke('copy-screenshot-to-clipboard', instanceId, fileName)
  },
  openScreenshotFolder: (instanceId: string): void => { ipcRenderer.send('open-screenshots-folder', instanceId) },
  cleanInstanceLogs: async (instanceId: string): Promise<CleanLogsResult> => { return await ipcRenderer.invoke('clean-instance-logs', instanceId) },
  installMod: async (projectId: string, instanceId: string, mcVersion: string, loader: string) => { 
  return await ipcRenderer.invoke('install-mod', projectId, instanceId, mcVersion, loader) 
},
  searchMods: async (query: string, mcVersion?: string, loader?: string): Promise<ModrinthProject[]> => { return await ipcRenderer.invoke('search-mods', query, mcVersion, loader) },
  searchModpacks: async (query: string, mcVersion?: string, loader?: string): Promise<ModrinthProject[]> => { return await ipcRenderer.invoke('search-modpacks', query, mcVersion, loader) },
  getModpackVersions: async (projectId: string): Promise<ModrinthProjectVersion[]> => { return await ipcRenderer.invoke('get-modpack-versions', projectId) },
  installModpack: async (data: { projectId: string; versionId: string; name?: string; icon?: string }): Promise<{ instances: MinecraftInstance[]; installedFiles: number; instanceId: string }> => { return await ipcRenderer.invoke('install-modpack', data) },
  openExternalUrl: async (url: string): Promise<boolean> => { return await ipcRenderer.invoke('open-external-url', url) },
  getInstalledMods: async (instanceId: string) => { return await ipcRenderer.invoke('get-installed-mods', instanceId) },
  updateInstanceMods: async (instanceId: string, mcVersion: string, loader: string) => { return await ipcRenderer.invoke('update-instance-mods', instanceId, mcVersion, loader) },
  toggleMod: async (instanceId: string, fileName: string) => { return await ipcRenderer.invoke('toggle-mod', instanceId, fileName) },
  deleteMod: async (instanceId: string, fileName: string) => { return await ipcRenderer.invoke('delete-mod', instanceId, fileName) },
  selectAndImportMrpack: async () => { return await ipcRenderer.invoke('select-and-import-mrpack') },
  importMrpackFile: async (filePath: string) => { return await ipcRenderer.invoke('import-mrpack-file', filePath) },
  getPathForFile: (file: File): string => webUtils.getPathForFile(file),
  searchModrinthContent: async (query: string, contentType: 'shader' | 'resourcepack', mcVersion?: string): Promise<ModrinthProject[]> => {
    return await ipcRenderer.invoke('search-modrinth-content', query, contentType, mcVersion)
  },
  installModrinthContent: async (projectId: string, instanceId: string, contentType: 'shader' | 'resourcepack', mcVersion: string, loader?: string) => {
    return await ipcRenderer.invoke('install-modrinth-content', projectId, instanceId, contentType, mcVersion, loader)
  },
  getInstalledContent: async (instanceId: string, contentType: 'shader' | 'resourcepack') => {
    return await ipcRenderer.invoke('get-installed-content', instanceId, contentType)
  },
  toggleContent: async (instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => {
    return await ipcRenderer.invoke('toggle-content', instanceId, contentType, fileName)
  },
  deleteContent: async (instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => {
    return await ipcRenderer.invoke('delete-content', instanceId, contentType, fileName)
  },
  openContentFolder: (instanceId: string, contentType: 'shader' | 'resourcepack'): void => {
    ipcRenderer.send('open-content-folder', instanceId, contentType)
  },
  getSavedSkins: async () => { return await ipcRenderer.invoke('get-saved-skins') },
  importSkinFile: async () => { return await ipcRenderer.invoke('import-skin-file') },
  importSkinByUsername: async (username: string) => { return await ipcRenderer.invoke('import-skin-by-username', username) },
  updateSkinVariant: async (skinId: string, variant: 'classic' | 'slim') => { return await ipcRenderer.invoke('update-skin-variant', skinId, variant) },
  deleteSavedSkin: async (skinId: string) => { return await ipcRenderer.invoke('delete-saved-skin', skinId) },
  getActiveMinecraftSkin: async () => { return await ipcRenderer.invoke('get-active-minecraft-skin') },
  applyMinecraftSkin: async (skinId: string, variant?: 'classic' | 'slim') => { return await ipcRenderer.invoke('apply-minecraft-skin', skinId, variant) },
  setMinecraftCape: async (capeId: string | null) => { return await ipcRenderer.invoke('set-minecraft-cape', capeId) },
  exportInstanceShareManifest: async (instanceId: string) => { return await ipcRenderer.invoke('export-instance-share-manifest', instanceId) },
  installSharedInstance: async (manifest: { name: string; version: string; loader: string; loaderVersion?: string; mods?: Array<{ projectId: string; versionId?: string; fileName?: string }> }) => {
    return await ipcRenderer.invoke('install-shared-instance', manifest)
  },
  openModsFolder: (instanceId: string): void => { ipcRenderer.send('open-mods-folder', instanceId) },
  // === ESTA ES LA FUNCIÓN QUE FALTABA ===
  openDataFolder: (): void => { ipcRenderer.send('open-data-folder') },

  // === Controladores de la Ventana Secundaria ===
  openCreateInstanceWindow: (): void => {
    ipcRenderer.send('open-create-instance-window')
  },
  openModsManagerWindow: (instanceId: string, instanceName: string, version: string, loader: string): void => {
    ipcRenderer.send('open-mods-manager-window', instanceId, instanceName, version, loader)
  },
  closeCreateInstanceWindow: (): void => {
    ipcRenderer.send('close-create-instance-window')
  },

  // === Mango World Share (P2P TCP Bridge) ===
  p2pStartGuestProxy: async (tunnelId: string): Promise<{ port: number }> => {
    return await ipcRenderer.invoke('p2p-start-guest-proxy', tunnelId)
  },
  p2pHostOpen: (payload: { tunnelId: string; connId: number; lanPort: number }): void => {
    ipcRenderer.send('p2p-host-open', payload)
  },
  p2pTcpWrite: (payload: { tunnelId: string; connId: number; data: Uint8Array }): void => {
    ipcRenderer.send('p2p-tcp-write', payload)
  },
  p2pTcpCloseConn: (payload: { tunnelId: string; connId: number }): void => {
    ipcRenderer.send('p2p-tcp-close-conn', payload)
  },
  p2pCloseTunnel: (tunnelId: string): void => {
    ipcRenderer.send('p2p-close-tunnel', tunnelId)
  },
  onP2pTcpEvent: (
    callback: (event: {
      tunnelId: string
      connId: number
      event: 'open' | 'data' | 'close'
      data?: Uint8Array
    }) => void
  ): void => {
    ipcRenderer.on('p2p-tcp-event', (_, payload) => {
      callback(payload)
    })
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore
  window.electron = electronAPI
  // @ts-ignore
  window.api = api
}
