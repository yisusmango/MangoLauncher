import { app, shell, BrowserWindow, ipcMain, protocol, net, dialog, safeStorage, clipboard, nativeImage, Tray, Menu, type OpenDialogOptions } from 'electron'
import os from 'os'
import nodeNet from 'net'
import dns from 'dns/promises'
import { join } from 'path'
import path from 'path'
import { promises as fs } from 'fs'
import * as fsSync from 'fs' 
import { execFile } from 'child_process'
import { createHash, randomUUID } from 'crypto'
import { promisify } from 'util'
import { Readable } from 'stream'
import { finished } from 'stream/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { Client, Authenticator } from 'minecraft-launcher-core'
import * as msmc from 'msmc'
import { autoUpdater } from 'electron-updater'
import DiscordRPC from 'discord-rpc'
// Importa el archivo package.json para obtener la versión dinámica
import packageInfo from '../../package.json'
import { closeAllP2pTunnels, registerP2pIpcHandlers } from './p2pBridge'
const MclcHandler = require('minecraft-launcher-core/components/handler')

const execFileAsync = promisify(execFile)

function escapePowerShellLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`
}

function isSafeExternalUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl.trim())
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
  } catch {
    return false
  }
}

function isPathInsideDir(targetPath: string, baseDir: string): boolean {
  const resolvedBase = path.resolve(baseDir)
  const resolvedTarget = path.resolve(targetPath)
  const relative = path.relative(resolvedBase, resolvedTarget)
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative))
}

const TRUSTED_MODPACK_DOWNLOAD_HOSTS = new Set([
  'cdn.modrinth.com',
  'cdn-raw.modrinth.com',
  'github.com',
  'raw.githubusercontent.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'edge.forgecdn.net',
  'mediafilez.forgecdn.net',
  'libraries.minecraft.net',
  'piston-data.mojang.com',
  'resources.download.minecraft.net'
])

function isTrustedModpackDownloadUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl.trim())
    if (parsed.protocol !== 'https:') return false
    const host = parsed.hostname.toLowerCase()
    return TRUSTED_MODPACK_DOWNLOAD_HOSTS.has(host)
  } catch {
    return false
  }
}

async function verifyDownloadedFileHashes(
  filePath: string,
  hashes?: { sha1?: string; sha512?: string }
): Promise<boolean> {
  if (!hashes || (!hashes.sha512 && !hashes.sha1)) return true
  const data = await fs.readFile(filePath)
  if (hashes.sha512) {
    const actual = createHash('sha512').update(data).digest('hex').toLowerCase()
    if (actual !== hashes.sha512.trim().toLowerCase()) return false
  }
  if (hashes.sha1) {
    const actual = createHash('sha1').update(data).digest('hex').toLowerCase()
    if (actual !== hashes.sha1.trim().toLowerCase()) return false
  }
  return true
}

function resolveInstanceSubdir(instanceId: string, ...segments: string[]): string | null {
  const rawId = String(instanceId || '')
  const safeId = path.basename(rawId)
  if (!safeId || safeId !== rawId || safeId === '.' || safeId === '..') return null
  const instancesRoot = path.resolve(app.getPath('userData'), 'instances')
  const target = path.resolve(instancesRoot, safeId, ...segments)
  return isPathInsideDir(target, instancesRoot) ? target : null
}

async function getDirectorySizeBytes(dirPath: string): Promise<number> {
  let total = 0
  try {
    const entries = await fs.readdir(dirPath, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name)
      try {
        if (entry.isDirectory()) {
          total += await getDirectorySizeBytes(fullPath)
        } else if (entry.isFile()) {
          const stat = await fs.stat(fullPath)
          total += stat.size
        }
      } catch {
        // Ignore unreadable entries
      }
    }
  } catch {
    return 0
  }
  return total
}

async function analyzeMinecraftCrash(
  instance: MinecraftInstance,
  instancePath: string,
  exitCode: number,
  recentLogs: string[]
): Promise<{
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
}> {
  let combinedText = recentLogs.join('\n')

  // Leer el crash-report mas reciente si fue creado en los ultimos 90 segundos
  const crashDir = path.join(instancePath, 'crash-reports')
  try {
    if (await pathExists(crashDir)) {
      const entries = await fs.readdir(crashDir, { withFileTypes: true })
      let latestFile: { fullPath: string; mtimeMs: number } | null = null
      for (const entry of entries) {
        if (!entry.isFile()) continue
        const fullPath = path.join(crashDir, entry.name)
        const stat = await fs.stat(fullPath).catch(() => null)
        if (!stat) continue
        if (Date.now() - stat.mtimeMs <= 90_000 && (!latestFile || stat.mtimeMs > latestFile.mtimeMs)) {
          latestFile = { fullPath, mtimeMs: stat.mtimeMs }
        }
      }
      if (latestFile) {
        const crashContent = await fs.readFile(latestFile.fullPath, 'utf-8').catch(() => '')
        if (crashContent) {
          combinedText = `${crashContent.slice(0, 18_000)}\n${combinedText}`
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // Leer la lista de mods activos para intentar cruzar el mod culpable
  let installedJars: string[] = []
  try {
    const modsDir = path.join(instancePath, 'mods')
    if (await pathExists(modsDir)) {
      const files = await fs.readdir(modsDir)
      installedJars = files.filter((f) => f.endsWith('.jar'))
    }
  } catch {
    // Non-fatal
  }

  const findMatchingModJar = (candidates: string[]): string | null => {
    for (const raw of candidates) {
      const clean = raw
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '')
        .trim()
      if (clean.length < 3) continue
      const match = installedJars.find((jar) =>
        jar
          .toLowerCase()
          .replace(/\.jar$/i, '')
          .replace(/[^a-z0-9]/g, '')
          .includes(clean)
      )
      if (match) return match
    }
    return null
  }

  const findCulpritInText = (text: string): string | null => {
    // 1. Buscar nombres exactos de .jar mencionados en el log
    for (const jar of installedJars) {
      if (text.includes(jar)) return jar
    }
    // 2. Buscar patrones comunes de Fabric/Forge/Mixin
    const candidates: string[] = []
    const patterns = [
      /from mod\s+([a-z0-9_-]{3,40})/gi,
      /Mod\s+'([^']{3,40})'/gi,
      /mod\s+"([^"]{3,40})"/gi,
      /Mod File:\s*([^\r\n\\\/]+\.jar)/gi,
      /Mixin apply for mod\s+([a-z0-9_-]{3,40})/gi,
      /caused by mod\s+([a-z0-9_-]{3,40})/gi
    ]
    for (const regex of patterns) {
      let m: RegExpExecArray | null
      while ((m = regex.exec(text)) !== null) {
        if (m[1]) candidates.push(m[1])
      }
    }
    return findMatchingModJar(candidates)
  }

  const excerptLine =
    combinedText
      .split(/\r?\n/)
      .reverse()
      .find((line) => /Exception|Error:|FATAL|Incompatible|requires|OutOfMemory|GLFW|Mixin/i.test(line))
      ?.trim()
      .slice(0, 220) || ''

  const base = {
    instanceId: instance.id,
    instanceName: instance.name,
    version: instance.version,
    loader: instance.loader,
    exitCode,
    excerpt: excerptLine || undefined
  }

  // 1) Memoria RAM insuficiente
  if (/java\.lang\.OutOfMemoryError|Java heap space|GC overhead limit exceeded/i.test(combinedText)) {
    return {
      ...base,
      category: 'memory',
      title: 'Memoria RAM insuficiente',
      summary: 'Minecraft se quedo sin memoria RAM asignada durante la ejecucion.',
      suggestion: 'Sube la memoria maxima en Ajustes o asigna mas RAM exclusiva en el Editor de esta instancia.'
    }
  }

  // 2) Dependencia faltante (Fabric / Forge)
  const missingDepMatch =
    combinedText.match(/Install\s+([a-z0-9_ -]{2,40}),\s+version/i) ||
    combinedText.match(/Could not find required mod:\s*([a-z0-9_-]{2,40})/i) ||
    combinedText.match(/requires\s+(?:version\s+[^\s]+\s+of\s+)?([a-z0-9_-]{2,40}),\s*which is missing/i) ||
    combinedText.match(/Mod\s+[^\s]+\s+requires\s+([a-z0-9_-]{2,40})/i)
  if (missingDepMatch && !/requires\s+version.*of\s+minecraft/i.test(missingDepMatch[0])) {
    const dep = missingDepMatch[1].trim()
    const culprit = findCulpritInText(combinedText)
    return {
      ...base,
      category: 'missing_dep',
      title: `Falta una dependencia: ${dep}`,
      summary: `Uno de tus mods requiere "${dep}" para poder arrancar.`,
      suggestion: `Abre el Gestor de Mods e instala "${dep}", o desactiva el mod que la pide.`,
      missingDependency: dep,
      culpritFileName: culprit
    }
  }

  // 3) Drivers de video / OpenGL / GLFW
  if (/GLFW error|Pixel format not accelerated|WGL:|nvoglv64|atio6axx|ig7icd64|OPENGL/i.test(combinedText)) {
    return {
      ...base,
      category: 'gpu',
      title: 'Error de graficos (OpenGL / GPU)',
      summary: 'Minecraft no pudo inicializar el controlador grafico de tu PC.',
      suggestion: 'Actualiza los drivers de tu tarjeta grafica (NVIDIA, AMD o Intel) y vuelve a intentar.'
    }
  }

  // 4) Conflicto o incompatibilidad de mods
  if (/Incompatible mods found|MixinTransformerError|MixinApplyError|ModLoadingException|NoSuchMethodError|ClassNotFoundException|NoClassDefFoundError/i.test(combinedText)) {
    const culprit = findCulpritInText(combinedText)
    return {
      ...base,
      category: 'mod_conflict',
      title: culprit ? `Conflicto detectado en ${culprit}` : 'Conflicto o incompatibilidad de mods',
      summary: culprit
        ? `El mod "${culprit}" genero un error de compatibilidad o conflicto al iniciar Minecraft ${instance.version}.`
        : `Uno o mas mods instalados no son compatibles con Minecraft ${instance.version} (${instance.loader}) o chocan entre si.`,
      suggestion: culprit
        ? 'Puedes desactivar el mod culpable con el boton de abajo o actualizar tus mods desde el Gestor de Mods.'
        : 'Prueba actualizar tus mods en 1 clic desde el Gestor de Mods o desactivar el ultimo mod que agregaste.',
      culpritFileName: culprit
    }
  }

  // 5) Fallback generico
  const culprit = findCulpritInText(combinedText)
  return {
    ...base,
    category: culprit ? 'mod_conflict' : 'unknown',
    title: culprit ? `Minecraft se cerro inesperadamente (${culprit})` : `Minecraft se cerro con codigo ${exitCode}`,
    summary: culprit
      ? `Se detecto actividad de "${culprit}" justo antes del cierre inesperado.`
      : 'El juego se cerro de forma inesperada antes de terminar normalmente.',
    suggestion: culprit
      ? 'Prueba desactivar ese mod o revisar la consola para ver el detalle completo.'
      : 'Abre la consola para revisar las ultimas lineas de error o actualiza los mods de la instancia.',
    culpritFileName: culprit
  }
}

function patchMinecraftLauncherCoreForgeSupport(): void {
  const handlerPrototype = MclcHandler?.prototype as { isModernForge?: (json: any) => boolean } | undefined
  if (!handlerPrototype || typeof handlerPrototype.isModernForge !== 'function') return

  const originalIsModernForge = handlerPrototype.isModernForge
  handlerPrototype.isModernForge = function patchedIsModernForge(json: any): boolean {
    const inheritsFrom = typeof json?.inheritsFrom === 'string' ? json.inheritsFrom : ''
    const id = typeof json?.id === 'string' ? json.id : ''

    const parts = inheritsFrom.split('.').map((part: string) => parseInt(part, 10))
    const first = parts[0] || 0
    const second = parts[1] || 0

    if (first > 1) {
      return true
    }

    if (first === 1 && second >= 13) {
      if (inheritsFrom === '1.12.2' && id.split('.').at(-1) === '2847') {
        return false
      }
      return true
    }

    return originalIsModernForge.call(this, json)
  }
}

function shouldRetryForgePatchedClientBootstrap(logLines: string[]): boolean {
  const sawPatchedClientOutput = logLines.some(
    (line) => line.includes('Output:') && line.includes('-client.jar') && line.includes('Checksum Validated')
  )
  const sawMissingPatchedMarker = logLines.some((line) => line.includes('Could not find .forge_patched_minecraft'))

  return sawPatchedClientOutput && sawMissingPatchedMarker
}

// --- REGISTRAR ESQUEMA PRIVILEGIADO PARA PROTOCOLO CUSTOM ---
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mango-file',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: true
    }
  }
])

// --- CONFIGURACIÓN DE ACTUALIZACIONES ---
autoUpdater.autoDownload = false
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-features', 'WebRtcHideLocalIpsWithMdns')

function checkUpdates(mainWindow: BrowserWindow): void {
  autoUpdater.checkForUpdatesAndNotify()

  autoUpdater.on('update-available', (info) => {
    mainWindow.webContents.send('update-available', info.version)
  })

  autoUpdater.on('download-progress', (progressObj) => {
    mainWindow.webContents.send('download-progress', {
      percentage: Math.round(progressObj.percent),
      speed: `${(progressObj.bytesPerSecond / (1024 * 1024)).toFixed(2)} MB/s`,
      phase: 'Actualizando Mango Launcher...',
      isDownloading: true
    })
  })

  autoUpdater.on('update-downloaded', () => {
    mainWindow.webContents.send('update-ready')
  })

  autoUpdater.on('error', (err) => {
    console.error('Error en el auto-updater:', err)
  })
}

// --- CONFIGURACIÓN DE DISCORD RPC ---
const clientId = '1498877731927101450' 
DiscordRPC.register(clientId)

const rpc = new DiscordRPC.Client({ transport: 'ipc' })
let rpcStartTimestamp = new Date()

async function setDiscordActivity(details: string, state: string, resetTime: boolean = false) {
  if (!rpc) return;
  if (resetTime) rpcStartTimestamp = new Date();
  
  try {
    await rpc.setActivity({
      details: details,
      state: state,
      startTimestamp: rpcStartTimestamp,
      largeImageKey: 'mango_logo', 
      // CAMBIO AQUÍ: Usamos la versión del package.json
      largeImageText: `Mango Launcher v${packageInfo.version}`,
      instance: false,
    })
  } catch (err) {
    console.error('[Discord RPC] Error al actualizar estado:', err)
  }
}

rpc.on('ready', () => {
  console.log('[Discord RPC] Conectado exitosamente')
  setDiscordActivity('Navegando en el Launcher', 'Menú Principal', true)
})
// ------------------------------------

interface DownloadTracker {
  lastBytesDownloaded: number
  lastTimestamp: number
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

interface ModrinthSearchHit {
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
  client_side?: string
  server_side?: string
}

interface ModrinthVersionFile {
  url: string
  filename: string
  primary?: boolean
}

interface ModrinthProjectVersion {
  id: string
  name: string
  version_number: string
  game_versions: string[]
  loaders: string[]
  date_published: string
  files: ModrinthVersionFile[]
}

interface ModrinthPackIndex {
  name?: string
  files?: Array<{
    path: string
    downloads?: string[]
    hashes?: {
      sha1?: string
      sha512?: string
    }
    env?: {
      client?: string
      server?: string
    }
  }>
  dependencies?: Record<string, string>
}

interface ModrinthSearchResult {
  hits: ModrinthSearchHit[]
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
  windowWidth?: number
  windowHeight?: number
}

type MinecraftVersionType = 'release' | 'snapshot' | 'old_beta' | 'old_alpha'

interface MinecraftVersionInfo {
  id: string
  type: MinecraftVersionType
  url: string
  releaseTime: string
}

interface UserAccount {
  type: 'microsoft' | 'offline'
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

interface RefreshableMclcToken {
  access_token?: string
  client_token?: string
  uuid?: string
  name?: string
  meta?: {
    refresh?: string
    exp?: number
    type?: string
    xuid?: string
    demo?: boolean
  }
  user_properties?: any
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

const DEFAULT_SOCIAL_BACKEND_URL = 'https://social.panastecnicos.live'
const MICROSOFT_TOKEN_REFRESH_BUFFER_MS = 10 * 60 * 1000

interface ActiveSocialGameSession {
  instanceId: string
  instanceName: string
  version: string
  loader: string
  serverAddress: string | null
  lanPort: number | null
}

const activeSocialGameSessions = new Map<string, ActiveSocialGameSession>()
let cachedShareServerAddress = true

function extractServerAddressFromMinecraftLog(logLine: string): string | null {
  const e4mcMatch = logLine.match(/\b([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*\.e4mc\.link)\b/i)
  if (e4mcMatch?.[1]) {
    return e4mcMatch[1].trim()
  }

  const match = logLine.match(/Connecting to\s+([^\s,]+)\s*,\s*(\d{2,5})/i)
  if (!match) return null

  const rawHost = (match[1] ?? '').trim().replace(/\.+$/, '')
  const rawPort = (match[2] ?? '').trim()
  if (!rawHost) return null

  const lowerHost = rawHost.toLowerCase()
  if (
    lowerHost === 'localhost' ||
    lowerHost === '127.0.0.1' ||
    lowerHost === '0.0.0.0' ||
    lowerHost === '::1' ||
    lowerHost === '[::1]'
  ) {
    return null
  }

  return rawPort && rawPort !== '25565' ? `${rawHost}:${rawPort}` : rawHost
}

function extractLanPortFromMinecraftLog(logLine: string): number | null {
  const match =
    logLine.match(/Started serving on\s+\[?(\d{2,5})\]?/i) ??
    logLine.match(/Local game hosted on port[:\s]+\[?(\d{2,5})\]?/i) ??
    logLine.match(/hosted on port[:\s]+\[?(\d{2,5})\]?/i) ??
    logLine.match(/(?:alojada|abierta)\s+en\s+el\s+puerto[:\s]+\[?(\d{2,5})\]?/i)
  if (!match?.[1]) return null

  const port = Number(match[1])
  return Number.isInteger(port) && port >= 1 && port <= 65535 ? port : null
}

function isMinecraftServerDisconnectLog(logLine: string): boolean {
  return (
    /Stopping singleplayer server/i.test(logLine) ||
    /Stopping server/i.test(logLine) ||
    /Disconnected from server/i.test(logLine) ||
    /Lost connection:/i.test(logLine)
  )
}

function emitLatestSocialGameActivity(sender: Electron.WebContents): void {
  if (sender.isDestroyed()) return

  const sessions = Array.from(activeSocialGameSessions.values())
  const latest = sessions[sessions.length - 1]

  if (latest) {
    sender.send('social-game-activity', {
      state: 'playing',
      instanceId: latest.instanceId,
      instanceName: latest.instanceName,
      version: latest.version,
      loader: latest.loader,
      serverAddress: cachedShareServerAddress ? latest.serverAddress : null,
      lanPort: latest.lanPort
    })
    return
  }

  sender.send('social-game-activity', {
    state: 'launcher'
  })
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

const instancesFile = path.join(app.getPath('userData'), 'instances.json')
const settingsFile = path.join(app.getPath('userData'), 'settings.json') 
const authFile = path.join(app.getPath('userData'), 'auth.json')
const socialAuthFile = path.join(app.getPath('userData'), 'social-auth.json')
const importableDirectories = ['mods', 'config', 'defaultconfigs', 'resourcepacks', 'shaderpacks', 'saves', 'screenshots', 'kubejs']
const importableFiles = ['options.txt', 'optionsof.txt', 'optionsshaders.txt', 'servers.dat']
const SECURE_FILE_PREFIX = 'mango-secure-v1:'

function encodeSensitiveFileContent(content: string): string {
  try {
    if (!safeStorage.isEncryptionAvailable()) {
      return content
    }

    return `${SECURE_FILE_PREFIX}${safeStorage.encryptString(content).toString('base64')}`
  } catch (error) {
    console.warn('[Security] No se pudo cifrar el archivo sensible. Se guardara en modo compatible:', error)
    return content
  }
}

function decodeSensitiveFileContent(content: string): string {
  if (!content.startsWith(SECURE_FILE_PREFIX)) {
    return content
  }

  const encrypted = Buffer.from(content.slice(SECURE_FILE_PREFIX.length), 'base64')
  return safeStorage.decryptString(encrypted)
}

const sanitizeFolderName = (name: string) => {
  return name.toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_]/g, ''); 
}

function normalizeModrinthVersion(mcVersion?: string): string | undefined {
  if (!mcVersion) return undefined

  const versionMap: Record<string, string> = {
    '26.1': '1.21.1'
  }

  return versionMap[mcVersion] || mcVersion
}

function normalizeModrinthLoader(loader?: string): string | undefined {
  if (!loader) return undefined

  const loaderString = loader.toLowerCase()

  if (loaderString.includes('neoforge')) return 'neoforge'
  if (loaderString.includes('fabric')) return 'fabric'
  if (loaderString.includes('quilt')) return 'quilt'
  if (loaderString.includes('forge')) return 'forge'
  if (loaderString.includes('babric')) return 'babric'

  return undefined
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath)
    return true
  } catch {
    return false
  }
}

async function countChildEntries(targetPath: string): Promise<number> {
  try {
    const entries = await fs.readdir(targetPath)
    return entries.length
  } catch {
    return 0
  }
}

async function downloadUrlToFile(url: string, filePath: string): Promise<void> {
  const response = await fetch(url)
  if (!response.ok || !response.body) {
    throw new Error(`No se pudo descargar ${url}: ${response.status}`)
  }

  await fs.mkdir(path.dirname(filePath), { recursive: true })
  const fileStream = fsSync.createWriteStream(filePath)
  const body = Readable.fromWeb(response.body as any)
  body.pipe(fileStream)
  await finished(fileStream)
}

async function extractZipArchive(archivePath: string, destination: string): Promise<void> {
  await fs.mkdir(destination, { recursive: true })

  if (process.platform === 'win32') {
    const safeArchive = escapePowerShellLiteral(archivePath)
    const safeDestination = escapePowerShellLiteral(destination)
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -LiteralPath ${safeArchive} -DestinationPath ${safeDestination} -Force`
    ])
    return
  }

  await execFileAsync('unzip', ['-o', archivePath, '-d', destination])
}

async function copyDirectoryContents(sourceDir: string, destinationDir: string): Promise<void> {
  if (!(await pathExists(sourceDir))) return

  await fs.mkdir(destinationDir, { recursive: true })
  const entries = await fs.readdir(sourceDir, { withFileTypes: true })

  for (const entry of entries) {
    const sourcePath = path.join(sourceDir, entry.name)
    const targetPath = path.join(destinationDir, entry.name)
    await fs.cp(sourcePath, targetPath, { recursive: true, force: true })
  }
}

async function resolveImportContentRoot(sourcePath: string): Promise<string> {
  const candidatePaths = [
    path.join(sourcePath, 'minecraft'),
    path.join(sourcePath, '.minecraft'),
    sourcePath
  ]

  for (const candidatePath of candidatePaths) {
    if (await pathExists(candidatePath)) {
      return candidatePath
    }
  }

  return sourcePath
}

const defaultSettings: AppSettings = {
  javaMinMemory: '2',
  javaMaxMemory: '4',
  theme: 'warm',
  autoUpdate: true,
  shareServerAddress: true,
  readReceiptsEnabled: true,
  minimizeOnLaunch: false,
  socialSoundEnabled: true,
  socialSoundVolume: 100,
  onboardingCompleted: false,
  customAccentColor: null,
  closeToTray: false,
  language: 'es',
  windowWidth: 900,  // Ancho por defecto
  windowHeight: 670  // Alto por defecto
}

const defaultSocialAuthData: SocialAuthData = {
  backendUrl: DEFAULT_SOCIAL_BACKEND_URL,
  deviceId: randomUUID(),
  session: null
}

function normalizeSocialBackendUrl(value?: string): string {
  const normalized = typeof value === 'string' ? value.trim() : ''
  if (!normalized) return DEFAULT_SOCIAL_BACKEND_URL

  if (
    normalized === 'http://localhost:4000' ||
    normalized === 'http://127.0.0.1:4000' ||
    normalized === 'https://localhost:4000' ||
    normalized === 'https://127.0.0.1:4000'
  ) {
    return DEFAULT_SOCIAL_BACKEND_URL
  }

  return normalized
}

let minecraftVersionManifestCache: MinecraftVersionInfo[] | null = null
const javaVersionCache = new Map<string, number>()

async function fetchMinecraftVersionManifest(forceRefresh = false): Promise<MinecraftVersionInfo[]> {
  if (!forceRefresh && minecraftVersionManifestCache) {
    return minecraftVersionManifestCache
  }

  const response = await fetch('https://launchermeta.mojang.com/mc/game/version_manifest_v2.json')
  if (!response.ok) {
    throw new Error(`Error al consultar version_manifest_v2: ${response.status}`)
  }

  const manifest = await response.json() as { versions: MinecraftVersionInfo[] }
  minecraftVersionManifestCache = manifest.versions
  return manifest.versions
}

// --- SISTEMA INTELIGENTE DE JAVA ---
async function getJavaMajorVersion(mcVersion: string): Promise<number> {
  const cached = javaVersionCache.get(mcVersion)
  if (cached) return cached

  try {
    const manifestVersions = await fetchMinecraftVersionManifest()
    const versionEntry = manifestVersions.find((version) => version.id === mcVersion)
    if (versionEntry?.url) {
      const versionResponse = await fetch(versionEntry.url)
      if (versionResponse.ok) {
        const versionJson = await versionResponse.json() as { javaVersion?: { majorVersion?: number } }
        const resolvedMajor = versionJson.javaVersion?.majorVersion
        if (typeof resolvedMajor === 'number' && resolvedMajor > 0) {
          javaVersionCache.set(mcVersion, resolvedMajor)
          return resolvedMajor
        }
      }
    }
  } catch (error) {
    console.warn(`[Java] No se pudo resolver javaVersion desde metadata para ${mcVersion}:`, error)
  }

  const parts = mcVersion.split('.').map((part) => parseInt(part, 10) || 0)
  let major = parts[0]
  let minor = parts[1] || 0

  if (major === 1) {
    major = minor
    minor = parts[2] || 0
  }

  let fallbackMajor = 17
  if (major <= 16) fallbackMajor = 8
  else if (major >= 17 && major <= 19) fallbackMajor = 17
  else if (major === 20) fallbackMajor = 20
  else if (major >= 21 && major <= 25) fallbackMajor = major
  else if (major >= 26) fallbackMajor = 25

  javaVersionCache.set(mcVersion, fallbackMajor)
  return fallbackMajor
}

function parseJavaMajorVersion(output: string): number | null {
  const match = output.match(/version "(\d+)(?:\.(\d+))?(?:\.(\d+))?/) || output.match(/version "1\.(\d+)/)
  if (!match) return null

  const first = parseInt(match[1], 10)
  if (first === 1 && match[2]) {
    return parseInt(match[2], 10)
  }
  return first
}

async function getJavaMajorFromBinary(javaPath: string): Promise<number | null> {
  try {
    const { stderr } = await execFileAsync(javaPath, ['-version'])
    const major = parseJavaMajorVersion(stderr)
    return major
  } catch (error) {
    return null
  }
}

async function findJavaExe(dir: string): Promise<string | null> {
  if (!fsSync.existsSync(dir)) return null
  const entries = await fs.readdir(dir, { withFileTypes: true })
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      const found = await findJavaExe(fullPath)
      if (found) return found
    } else if (entry.name === 'java.exe' || entry.name === 'java') {
      if (path.basename(path.dirname(fullPath)) === 'bin') {
        return fullPath
      }
    }
  }
  return null
}

async function findCompatibleJava(requestedMajor: number): Promise<string | undefined> {
  const javaRoot = path.join(app.getPath('userData'), 'java')
  if (!fsSync.existsSync(javaRoot)) return undefined

  let bestMatch: { path: string; major: number } | undefined
  const entries = await fs.readdir(javaRoot, { withFileTypes: true })

  for (const entry of entries) {
    if (!entry.isDirectory()) continue
    const candidateRoot = path.join(javaRoot, entry.name)
    const candidate = await findJavaExe(candidateRoot)
    if (!candidate) continue

    const major = await getJavaMajorFromBinary(candidate)
    if (major === null) continue

    if (major === requestedMajor) {
      return candidate
    }

    if (major > requestedMajor) {
      const isModernCompatible = requestedMajor >= 17
      if (isModernCompatible) {
        if (!bestMatch || major < bestMatch.major) {
          bestMatch = { path: candidate, major }
        }
      }
    }
  }

  return bestMatch?.path
}

interface AssetDownloadMetadata {
  hashToAssetPath: Record<string, string>
  hashToSize: Record<string, number>
  missingBytes: number
  totalBytes: number
  totalAssets: number
  missingAssets: number
}

async function resolveVersionJsonForAssets(
  instancePath: string,
  versionNumber: string,
  customVersion?: string
): Promise<any | null> {
  const candidateFolders = customVersion ? [customVersion, versionNumber] : [versionNumber]

  for (const versionFolder of candidateFolders) {
    const versionJsonPath = path.join(instancePath, 'versions', versionFolder, `${versionFolder}.json`)
    if (!fsSync.existsSync(versionJsonPath)) continue

    try {
      const versionJsonRaw = await fs.readFile(versionJsonPath, 'utf8')
      return JSON.parse(versionJsonRaw)
    } catch (error) {
      console.warn(`[Asset Metadata] No se pudo leer ${versionJsonPath}:`, error)
    }
  }

  try {
    const manifestVersions = await fetchMinecraftVersionManifest()
    const versionEntry = manifestVersions.find((version) => version.id === versionNumber)
    if (!versionEntry?.url) return null

    const response = await fetch(versionEntry.url)
    if (!response.ok) {
      console.warn(`[Asset Metadata] No se pudo descargar metadata de la versión ${versionNumber}: ${response.status}`)
      return null
    }

    const versionJson = await response.json()
    const versionDir = path.join(instancePath, 'versions', versionNumber)
    const versionJsonPath = path.join(versionDir, `${versionNumber}.json`)
    await fs.mkdir(versionDir, { recursive: true })
    await fs.writeFile(versionJsonPath, JSON.stringify(versionJson, null, 2), 'utf8')
    return versionJson
  } catch (error) {
    console.warn(`[Asset Metadata] Error descargando metadata remota para ${versionNumber}:`, error)
    return null
  }
}

function resolveAssetDisplayName(currentFile: string | undefined, assetMetadata: AssetDownloadMetadata | null): string | undefined {
  if (!currentFile) return undefined

  const normalizedFile = currentFile.replace(/\\/g, '/').trim()
  const directMatch = assetMetadata?.hashToAssetPath[normalizedFile]
  if (directMatch) return directMatch

  const segments = normalizedFile.split('/').filter(Boolean)
  const trailingHash = segments.at(-1)
  if (trailingHash && assetMetadata?.hashToAssetPath[trailingHash]) {
    return assetMetadata.hashToAssetPath[trailingHash]
  }

  if (/^[a-f0-9]{32,64}$/i.test(normalizedFile)) {
    return `asset desconocido (${normalizedFile.slice(0, 12)}...)`
  }

  if (trailingHash && /^[a-f0-9]{32,64}$/i.test(trailingHash)) {
    return `asset desconocido (${trailingHash.slice(0, 12)}...)`
  }

  return normalizedFile
}

async function buildAssetDownloadMetadata(instancePath: string, versionNumber: string, customVersion?: string): Promise<AssetDownloadMetadata | null> {
  try {
    const versionJson = await resolveVersionJsonForAssets(instancePath, versionNumber, customVersion)
    if (!versionJson) return null

    const assetIndex = versionJson.assetIndex
    if (!assetIndex || !assetIndex.id) return null

    const assetIndexId = assetIndex.id as string
    const assetIndexUrl = assetIndex.url as string | undefined
    const assetIndexesDir = path.join(instancePath, 'assets', 'indexes')
    const assetIndexPath = path.join(assetIndexesDir, `${assetIndexId}.json`)

    if (!fsSync.existsSync(assetIndexPath)) {
      if (!assetIndexUrl) return null
      await fs.mkdir(assetIndexesDir, { recursive: true })
      const response = await fetch(assetIndexUrl)
      if (!response.ok) {
        console.warn(`[Asset Metadata] No se pudo descargar el asset index ${assetIndexId}: ${response.status}`)
        return null
      }
      const body = await response.text()
      await fs.writeFile(assetIndexPath, body, 'utf8')
    }

    const assetIndexRaw = await fs.readFile(assetIndexPath, 'utf8')
    const assetIndexJson = JSON.parse(assetIndexRaw) as { objects?: Record<string, { hash: string; size: number }> }
    const objects = assetIndexJson.objects || {}
    const assetRoot = path.join(instancePath, 'assets', 'objects')

    const hashToAssetPath: Record<string, string> = {}
    const hashToSize: Record<string, number> = {}
    let totalBytes = 0
    let missingBytes = 0
    let totalAssets = 0
    let missingAssets = 0

    for (const assetPath in objects) {
      const object = objects[assetPath]
      const hash = object.hash
      const size = Number(object.size) || 0
      hashToAssetPath[hash] = assetPath
      hashToAssetPath[`objects/${hash.slice(0, 2)}/${hash}`] = assetPath
      hashToAssetPath[`${hash.slice(0, 2)}/${hash}`] = assetPath
      hashToSize[hash] = size
      totalBytes += size
      totalAssets += 1

      const subhash = hash.slice(0, 2)
      const objectFile = path.join(assetRoot, subhash, hash)
      if (!fsSync.existsSync(objectFile)) {
        missingAssets += 1
        missingBytes += size
      } else {
        try {
          const stats = fsSync.statSync(objectFile)
          if (stats.size !== size) {
            missingAssets += 1
            missingBytes += size
          }
        } catch {
          missingAssets += 1
          missingBytes += size
        }
      }
    }

    return {
      hashToAssetPath,
      hashToSize,
      missingBytes,
      totalBytes,
      totalAssets,
      missingAssets
    }
  } catch (error) {
    console.warn('[Asset Metadata] Error construyendo metadata de assets:', error)
    return null
  }
}

async function ensureJava(mcVersion: string, event: Electron.IpcMainEvent): Promise<string | undefined> {
  const javaMajor = await getJavaMajorVersion(mcVersion)
  const javaDir = path.join(app.getPath('userData'), 'java', javaMajor.toString())
  const isWin = process.platform === 'win32'
  const javaExeName = isWin ? 'java.exe' : 'java'

  async function findJavaExe(dir: string): Promise<string | null> {
    if (!fsSync.existsSync(dir)) return null;
    const entries = await fs.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        const found = await findJavaExe(fullPath)
        if (found) return found
      } else if (entry.name === javaExeName && path.basename(path.dirname(fullPath)) === 'bin') {
        return fullPath
      }
    }
    return null
  }

  const existingJava = await findJavaExe(javaDir)
  if (existingJava) {
    const existingMajor = await getJavaMajorFromBinary(existingJava)
    if (existingMajor && (existingMajor === javaMajor || (javaMajor >= 17 && existingMajor > javaMajor))) {
      console.log(`[Java Setup] Java compatible ya está listo en: ${existingJava} (detectado v${existingMajor})`)
      return existingJava
    }

    console.warn(`[Java Setup] Java encontrado en ${existingJava} no es compatible con ${javaMajor} (detected v${existingMajor}). Buscando otra versión compatible...`)
  }

  const fallbackJava = await findCompatibleJava(javaMajor)
  if (fallbackJava) {
    const fallbackMajor = await getJavaMajorFromBinary(fallbackJava)
    console.log(`[Java Setup] Usando Java ya instalado compatible en: ${fallbackJava} (v${fallbackMajor})`)
    return fallbackJava
  }

  event.sender.send('download-progress', {
    percentage: 0, speed: 'Iniciando...', phase: `Descargando Java ${javaMajor} (Requerido)...`, isDownloading: true
  })

  const os = isWin ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux'
  const arch = process.arch === 'x64' ? 'x64' : process.arch === 'arm64' ? 'aarch64' : 'x86'
  const apiUrl = `https://api.adoptium.net/v3/binary/latest/${javaMajor}/ga/${os}/${arch}/jre/hotspot/normal/eclipse?project=jdk`
  
  try {
    console.log(`[Java Setup] Descargando desde: ${apiUrl}`)
    const res = await fetch(apiUrl, { redirect: 'follow' })
    if (!res.ok) throw new Error(`Error HTTP: ${res.status}`)
    
    await fs.mkdir(javaDir, { recursive: true })
    const extension = isWin ? '.zip' : '.tar.gz'
    const tempFile = path.join(javaDir, `java_download${extension}`)
    
    const totalBytes = Number(res.headers.get('content-length')) || 0
    let downloadedBytes = 0
    
    const body = Readable.fromWeb(res.body as any)
    const dest = fsSync.createWriteStream(tempFile)

    let lastUpdate = Date.now()
    
    body.on('data', (chunk) => {
      downloadedBytes += chunk.length
      const now = Date.now()
      if (now - lastUpdate > 500 && totalBytes > 0) {
        const percentage = Math.round((downloadedBytes / totalBytes) * 100)
        event.sender.send('download-progress', {
          percentage, speed: '', phase: `Descargando Java ${javaMajor}...`, isDownloading: true
        })
        lastUpdate = now
      }
    })

    body.pipe(dest)
    await finished(dest)

    event.sender.send('download-progress', {
      percentage: 100, speed: '', phase: `Instalando Java ${javaMajor}...`, isDownloading: true
    })
    console.log(`[Java Setup] Extrayendo archivo: ${tempFile}`)
    await extractArchive(tempFile, javaDir, isWin)
    await fs.unlink(tempFile)

    const extractedJava = await findJavaExe(javaDir)
    if (!extractedJava) throw new Error("No se encontró java.exe tras la extracción")

    console.log(`[Java Setup] Java ${javaMajor} instalado correctamente.`)
    return extractedJava

  } catch (err) {
    console.error('[Java Setup] Falló la descarga de Java. Usando el del sistema por defecto.', err)
    return undefined 
  }
}

// ------------------------------------

async function getAuthData(): Promise<AuthData> {
  try {
    const rawData = await fs.readFile(authFile, 'utf-8')
    const wasEncrypted = rawData.startsWith(SECURE_FILE_PREFIX)
    const data = decodeSensitiveFileContent(rawData)
    const parsed = JSON.parse(data)
    if (parsed.username && !parsed.accounts) {
      const migrated: AuthData = { selectedId: parsed.uuid, accounts: [parsed] }
      const refreshedMigrated = await refreshSelectedMicrosoftAccount(migrated)
      await saveAuthData(refreshedMigrated.data)
      return refreshedMigrated.data
    }

    const refreshed = await refreshSelectedMicrosoftAccount(parsed)
    if (refreshed.changed || !wasEncrypted) {
      await saveAuthData(refreshed.data)
    }

    return refreshed.data
  } catch (error) {
    console.warn('[Auth] No se pudieron cargar o refrescar las cuentas guardadas:', error)
    return { selectedId: null, accounts: [] }
  }
}

function buildRefreshableMclcToken(account: UserAccount): RefreshableMclcToken | null {
  const savedProfile =
    account.profile && typeof account.profile === 'object' ? (account.profile as RefreshableMclcToken) : {}

  const token: RefreshableMclcToken = {
    ...savedProfile,
    access_token: account.access_token || savedProfile.access_token,
    client_token: account.client_token || savedProfile.client_token,
    uuid: account.uuid || savedProfile.uuid,
    name: account.username || savedProfile.name,
    meta: savedProfile.meta
  }

  if (!token.access_token || !token.uuid || !token.meta?.refresh) {
    return null
  }

  return token
}

function shouldRefreshMclcToken(token: RefreshableMclcToken): boolean {
  const expiresAt = typeof token.meta?.exp === 'number' ? token.meta.exp : 0
  return expiresAt <= Date.now() + MICROSOFT_TOKEN_REFRESH_BUFFER_MS
}

async function refreshMicrosoftAccountIfNeeded(account: UserAccount): Promise<{ account: UserAccount; changed: boolean }> {
  if (account.type !== 'microsoft') {
    return { account, changed: false }
  }

  const token = buildRefreshableMclcToken(account)
  if (!token || !shouldRefreshMclcToken(token)) {
    return { account, changed: false }
  }

  try {
    const authManager = new msmc.Auth('select_account')
    const minecraft = await msmc.tokenUtils.fromMclcToken(authManager, token as any, true)
    if (!minecraft) {
      return { account, changed: false }
    }

    const refreshedToken = minecraft.mclc(true)
    const refreshedAccount: UserAccount = {
      ...account,
      username: refreshedToken.name || account.username,
      uuid: refreshedToken.uuid || account.uuid,
      access_token: refreshedToken.access_token,
      client_token: refreshedToken.client_token || account.client_token,
      profile: refreshedToken
    }

    console.log(`[Auth] Token premium renovado para ${refreshedAccount.username}.`)
    return { account: refreshedAccount, changed: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(`[Auth] No se pudo renovar la sesion premium de ${account.username}: ${message}`)
    return { account, changed: false }
  }
}

async function refreshSelectedMicrosoftAccount(data: AuthData): Promise<{ data: AuthData; changed: boolean }> {
  if (!data.selectedId) {
    return { data, changed: false }
  }

  const selectedIndex = data.accounts.findIndex((account) => account.uuid === data.selectedId)
  if (selectedIndex < 0) {
    return { data, changed: false }
  }

  const selectedAccount = data.accounts[selectedIndex]
  if (!selectedAccount) {
    return { data, changed: false }
  }

  const refreshed = await refreshMicrosoftAccountIfNeeded(selectedAccount)
  if (!refreshed.changed) {
    return { data, changed: false }
  }

  const accounts = [...data.accounts]
  accounts[selectedIndex] = refreshed.account

  return {
    data: {
      selectedId: refreshed.account.uuid,
      accounts
    },
    changed: true
  }
}

async function saveAuthData(data: AuthData): Promise<void> {
  try {
    await fs.mkdir(path.dirname(authFile), { recursive: true })
    await fs.writeFile(authFile, encodeSensitiveFileContent(JSON.stringify(data, null, 2)))
  } catch (error) {
    console.error("Error guardando auth.json:", error)
  }
}

async function getSocialAuthData(): Promise<SocialAuthData> {
  try {
    const rawData = await fs.readFile(socialAuthFile, 'utf-8')
    const wasEncrypted = rawData.startsWith(SECURE_FILE_PREFIX)
    const data = decodeSensitiveFileContent(rawData)
    const parsed = JSON.parse(data) as Partial<SocialAuthData>
    const deviceId =
      typeof parsed.deviceId === 'string' && parsed.deviceId.trim().length >= 8
        ? parsed.deviceId.trim()
        : randomUUID()

    const normalized: SocialAuthData = {
      backendUrl: normalizeSocialBackendUrl(parsed.backendUrl),
      deviceId,
      session:
        parsed.session &&
        typeof parsed.session.token === 'string' &&
        parsed.session.user &&
        typeof parsed.session.user.id === 'number' &&
        typeof parsed.session.user.username === 'string' &&
        (parsed.session.authType === 'premium' || parsed.session.authType === 'offline')
          ? {
              token: parsed.session.token,
              user: {
                id: parsed.session.user.id,
                username: parsed.session.user.username
              },
              authType: parsed.session.authType,
              linkedUuid:
                typeof parsed.session.linkedUuid === 'string' && parsed.session.linkedUuid.trim()
                  ? parsed.session.linkedUuid
                  : null,
              linkedDeviceId:
                typeof parsed.session.linkedDeviceId === 'string' &&
                parsed.session.linkedDeviceId.trim()
                  ? parsed.session.linkedDeviceId
                  : null
            }
          : null
    }

    if (parsed.deviceId !== normalized.deviceId || !wasEncrypted) {
      await saveSocialAuthData(normalized)
    }

    return normalized
  } catch {
    return defaultSocialAuthData
  }
}

async function saveSocialAuthData(data: SocialAuthData): Promise<SocialAuthData> {
  const normalized: SocialAuthData = {
    backendUrl: normalizeSocialBackendUrl(data.backendUrl),
    deviceId:
      typeof data.deviceId === 'string' && data.deviceId.trim().length >= 8
        ? data.deviceId.trim()
        : randomUUID(),
    session:
      data.session &&
      typeof data.session.token === 'string' &&
      data.session.user &&
      typeof data.session.user.id === 'number' &&
      typeof data.session.user.username === 'string' &&
      (data.session.authType === 'premium' || data.session.authType === 'offline')
        ? {
            token: data.session.token,
            user: {
              id: data.session.user.id,
              username: data.session.user.username
            },
            authType: data.session.authType,
            linkedUuid:
              typeof data.session.linkedUuid === 'string' && data.session.linkedUuid.trim()
                ? data.session.linkedUuid
                : null,
            linkedDeviceId:
              typeof data.session.linkedDeviceId === 'string' && data.session.linkedDeviceId.trim()
                ? data.session.linkedDeviceId
                : null
          }
        : null
  }

  try {
    await fs.mkdir(path.dirname(socialAuthFile), { recursive: true })
    await fs.writeFile(socialAuthFile, encodeSensitiveFileContent(JSON.stringify(normalized, null, 2)))
  } catch (error) {
    console.error('Error guardando social-auth.json:', error)
  }

  return normalized
}

async function getActiveAccount(): Promise<UserAccount | null> {
  const data = await getAuthData()
  return data.accounts.find(a => a.uuid === data.selectedId) || null
}

async function getSettings(): Promise<AppSettings> {
  try {
    const data = await fs.readFile(settingsFile, 'utf-8')
    return { ...defaultSettings, ...JSON.parse(data) }
  } catch {
    return defaultSettings
  }
}

async function saveSettings(settings: AppSettings): Promise<boolean> {
  try {
    await fs.mkdir(path.dirname(settingsFile), { recursive: true })
    await fs.writeFile(settingsFile, JSON.stringify(settings, null, 2))
    return true
  } catch (error) {
    console.error("Error guardando settings:", error)
    return false
  }
}

function toMangoFileUrl(filePath: string): string {
  return 'mango-file:///' + filePath.replace(/\\/g, '/')
}

function getResourceFilePath(...segments: string[]): string {
  return path.join(__dirname, '../../resources', ...segments)
}

async function selectAndStoreInstanceIcon(parentWindow?: BrowserWindow): Promise<string | null> {
  const dialogOptions: OpenDialogOptions = {
    title: 'Selecciona un icono para la instancia',
    properties: ['openFile'],
    filters: [
      {
        name: 'Imagenes',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg']
      }
    ]
  }

  const result = parentWindow
    ? await dialog.showOpenDialog(parentWindow, dialogOptions)
    : await dialog.showOpenDialog(dialogOptions)

  if (result.canceled || result.filePaths.length === 0) {
    return null
  }

  const sourcePath = result.filePaths[0]
  const extension = path.extname(sourcePath) || '.png'
  const targetDirectory = path.join(app.getPath('userData'), 'instance-icons')
  const targetFileName = `icon-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extension}`
  const targetPath = path.join(targetDirectory, targetFileName)

  await fs.mkdir(targetDirectory, { recursive: true })
  await fs.copyFile(sourcePath, targetPath)

  return toMangoFileUrl(targetPath)
}

async function getInstancesFromFile(): Promise<MinecraftInstance[]> {
  try {
    const data = await fs.readFile(instancesFile, 'utf-8')
    return JSON.parse(data)
  } catch {
    return []
  }
}

const playtimeStatsFile = path.join(app.getPath('userData'), 'playtime-stats.json')

interface PlaytimeStatsStore {
  dailySeconds: Record<string, number>
  sessionsCount: number
  lastPlayedAt: number | null
}

let appTray: Tray | null = null
let isQuittingApp = false
let cachedCloseToTray = false

function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

async function getPlaytimeStatsStore(): Promise<PlaytimeStatsStore> {
  try {
    const raw = await fs.readFile(playtimeStatsFile, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PlaytimeStatsStore>
    return {
      dailySeconds: parsed && typeof parsed.dailySeconds === 'object' && parsed.dailySeconds ? parsed.dailySeconds : {},
      sessionsCount: typeof parsed?.sessionsCount === 'number' ? parsed.sessionsCount : 0,
      lastPlayedAt: typeof parsed?.lastPlayedAt === 'number' ? parsed.lastPlayedAt : null
    }
  } catch {
    return { dailySeconds: {}, sessionsCount: 0, lastPlayedAt: null }
  }
}

async function recordPlaytimeSession(sessionSeconds: number): Promise<void> {
  if (!Number.isFinite(sessionSeconds) || sessionSeconds <= 0) return
  try {
    const store = await getPlaytimeStatsStore()
    const todayKey = formatLocalDateKey(new Date())
    store.dailySeconds[todayKey] = (store.dailySeconds[todayKey] || 0) + Math.round(sessionSeconds)
    store.sessionsCount = (store.sessionsCount || 0) + 1
    store.lastPlayedAt = Date.now()
    await fs.mkdir(path.dirname(playtimeStatsFile), { recursive: true })
    await fs.writeFile(playtimeStatsFile, JSON.stringify(store, null, 2), 'utf-8')
  } catch (err) {
    console.warn('[PlaytimeStats] Error guardando estadísticas diarias:', err)
  }
}

async function getPlaytimeStatsSummary() {
  const [instances, store] = await Promise.all([getInstancesFromFile(), getPlaytimeStatsStore()])
  const totalSeconds = instances.reduce((acc, inst) => acc + (inst.playtime || 0), 0)
  const topInstances = [...instances]
    .sort((a, b) => (b.playtime || 0) - (a.playtime || 0))
    .map((inst) => ({
      id: inst.id,
      name: inst.name,
      icon: inst.icon,
      version: inst.version,
      loader: inst.loader || 'Vanilla',
      playtime: inst.playtime || 0
    }))

  const dayLabels = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb']
  const today = new Date()
  const last7Days: Array<{ date: string; label: string; seconds: number }> = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(today)
    d.setDate(today.getDate() - offset)
    const key = formatLocalDateKey(d)
    last7Days.push({
      date: key,
      label: offset === 0 ? 'Hoy' : dayLabels[d.getDay()],
      seconds: store.dailySeconds[key] || 0
    })
  }

  // Calcular racha actual (contando desde hoy o ayer si aún no juega hoy)
  let currentStreakDays = 0
  const checkDate = new Date(today)
  if ((store.dailySeconds[formatLocalDateKey(checkDate)] || 0) <= 0) {
    checkDate.setDate(checkDate.getDate() - 1)
  }
  while ((store.dailySeconds[formatLocalDateKey(checkDate)] || 0) > 0) {
    currentStreakDays += 1
    checkDate.setDate(checkDate.getDate() - 1)
  }

  // Racha histórica más larga
  const activeDates = Object.entries(store.dailySeconds)
    .filter(([, secs]) => secs > 0)
    .map(([dateKey]) => dateKey)
    .sort()
  let longestStreakDays = 0
  let runningStreak = 0
  let prevDayMs: number | null = null
  for (const dateKey of activeDates) {
    const [y, m, d] = dateKey.split('-').map(Number)
    const dayMs = Date.UTC(y, m - 1, d)
    if (prevDayMs !== null && dayMs - prevDayMs === 86_400_000) {
      runningStreak += 1
    } else {
      runningStreak = 1
    }
    if (runningStreak > longestStreakDays) longestStreakDays = runningStreak
    prevDayMs = dayMs
  }

  return {
    totalSeconds,
    sessionsCount: store.sessionsCount,
    lastPlayedAt: store.lastPlayedAt,
    currentStreakDays,
    longestStreakDays: Math.max(longestStreakDays, currentStreakDays),
    last7Days,
    favoriteInstance: topInstances[0] && topInstances[0].playtime > 0 ? topInstances[0] : null,
    topInstances
  }
}

function showAndFocusMainWindow(): void {
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    if (mainWindowRef.isMinimized()) mainWindowRef.restore()
    mainWindowRef.show()
    mainWindowRef.focus()
  } else {
    createWindow()
  }
}

function triggerLaunchFromTray(instancePayload: MinecraftInstance): void {
  if (mainWindowRef && !mainWindowRef.isDestroyed()) {
    mainWindowRef.webContents.send('tray-launch-instance', instancePayload)
    return
  }
  createWindow()
  setTimeout(() => {
    if (mainWindowRef && !mainWindowRef.isDestroyed()) {
      mainWindowRef.webContents.send('tray-launch-instance', instancePayload)
    }
  }, 1500)
}

async function rebuildTrayMenu(): Promise<void> {
  if (!appTray || appTray.isDestroyed()) return
  try {
    const [instances, rawServers, settings] = await Promise.all([
      getInstancesFromFile().catch(() => [] as MinecraftInstance[]),
      fs
        .readFile(path.join(app.getPath('userData'), 'favorite-servers.json'), 'utf-8')
        .then((raw) => JSON.parse(raw) as Array<{ id: string; name: string; address: string; preferredInstanceId?: string }>)
        .catch(() => []),
      getSettings().catch(() => defaultSettings)
    ])

    const isEn = settings.language === 'en'
    const sortedInstances = [...instances]
      .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      .slice(0, 6)

    const favoriteServers = Array.isArray(rawServers) ? rawServers.slice(0, 6) : []

    const template: Electron.MenuItemConstructorOptions[] = [
      {
        label: `Mango Launcher ${app.getVersion()}`,
        enabled: false
      },
      {
        label: isEn ? 'Open Mango Launcher' : 'Abrir Mango Launcher',
        click: () => showAndFocusMainWindow()
      },
      { type: 'separator' }
    ]

    if (sortedInstances.length > 0) {
      template.push({
        label: isEn ? 'Launch Instance' : 'Lanzar Instancia',
        submenu: sortedInstances.map((inst) => ({
          label: `${inst.pinned ? '★ ' : ''}${inst.name} (${inst.version} · ${inst.loader || 'Vanilla'})`,
          click: () => triggerLaunchFromTray(inst)
        }))
      })
    } else {
      template.push({ label: isEn ? 'No instances installed' : 'Sin instancias instaladas', enabled: false })
    }

    if (favoriteServers.length > 0 && sortedInstances.length > 0) {
      template.push({
        label: isEn ? 'Quick Join Servers' : 'Servidores Quick Join',
        submenu: favoriteServers.map((srv) => ({
          label: `${srv.name} (${srv.address})`,
          click: () => {
            const target =
              instances.find((i) => i.id === srv.preferredInstanceId) || sortedInstances[0]
            if (target) {
              triggerLaunchFromTray({ ...target, quickPlayServer: srv.address })
            }
          }
        }))
      })
    }

    template.push(
      { type: 'separator' },
      {
        label: isEn ? 'Quit Mango Launcher' : 'Salir de Mango Launcher',
        click: () => {
          isQuittingApp = true
          app.quit()
        }
      }
    )

    appTray.setContextMenu(Menu.buildFromTemplate(template))
  } catch (err) {
    console.warn('[Tray] Error actualizando menú de bandeja:', err)
  }
}

function initSystemTray(): void {
  if (appTray && !appTray.isDestroyed()) return
  try {
    const candidatePaths = [
      path.join(__dirname, '../../resources/icon.png'),
      path.join(app.getAppPath(), 'resources', 'icon.png'),
      path.join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'icon.png'),
      path.join(process.resourcesPath, 'resources', 'icon.png')
    ]
    const foundPath = candidatePaths.find((p) => fsSync.existsSync(p))
    let trayIcon = nativeImage.createEmpty()
    if (foundPath) {
      const buf = fsSync.readFileSync(foundPath)
      const rawIcon = nativeImage.createFromBuffer(buf)
      trayIcon = rawIcon.isEmpty() ? rawIcon : rawIcon.resize({ width: 32, height: 32, quality: 'best' })
    }
    appTray = new Tray(trayIcon)
    appTray.setToolTip(`Mango Launcher ${app.getVersion()}`)
    appTray.on('double-click', () => showAndFocusMainWindow())
    void rebuildTrayMenu()
  } catch (err) {
    console.warn('[Tray] No se pudo inicializar el icono en la bandeja del sistema:', err)
  }
}

async function saveInstancesToFile(instances: MinecraftInstance[]): Promise<void> {
  const dir = path.dirname(instancesFile)
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(instancesFile, JSON.stringify(instances, null, 2))
  void rebuildTrayMenu()
}

async function createInstanceRecord(data: {
  name: string
  version: string
  loader?: string
  loaderVersion?: string
  icon?: string
}): Promise<{ instances: MinecraftInstance[]; newInstance: MinecraftInstance }> {
  const instances = await getInstancesFromFile()

  const baseFolderName = sanitizeFolderName(data.name) || 'instancia'

  let uniqueId = baseFolderName
  let counter = 2

  while (instances.some((instance) => instance.id === uniqueId)) {
    uniqueId = `${baseFolderName}_${counter}`
    counter++
  }

  const newInstance: MinecraftInstance = {
    id: uniqueId,
    name: data.name,
    version: data.version,
    loader: data.loader || 'Vanilla',
    loaderVersion: data.loaderVersion,
    playtime: 0,
    icon: data.icon || '📦'
  }

  instances.push(newInstance)
  await saveInstancesToFile(instances)

  return { instances, newInstance }
}

async function removeInstanceRecord(instanceId: string): Promise<void> {
  const instances = await getInstancesFromFile()
  const nextInstances = instances.filter((instance) => instance.id !== instanceId)
  await saveInstancesToFile(nextInstances)
}

async function inspectImportSource(sourcePath: string): Promise<ImportSourceSummary> {
  const contentRoot = await resolveImportContentRoot(sourcePath)
  const suggestedName = path.basename(sourcePath)
  const summary: ImportSourceSummary = {
    sourcePath,
    suggestedName,
    contentCounts: {
      mods: await countChildEntries(path.join(contentRoot, 'mods')),
      worlds: await countChildEntries(path.join(contentRoot, 'saves')),
      resourcepacks: await countChildEntries(path.join(contentRoot, 'resourcepacks')),
      shaderpacks: await countChildEntries(path.join(contentRoot, 'shaderpacks')),
      screenshots: await countChildEntries(path.join(contentRoot, 'screenshots'))
    },
    contentEntries: []
  }

  if (summary.contentCounts.mods > 0) summary.contentEntries.push('mods')
  if (summary.contentCounts.worlds > 0) summary.contentEntries.push('mundos')
  if (summary.contentCounts.resourcepacks > 0) summary.contentEntries.push('resourcepacks')
  if (summary.contentCounts.shaderpacks > 0) summary.contentEntries.push('shaderpacks')
  if (summary.contentCounts.screenshots > 0) summary.contentEntries.push('screenshots')

  const instanceCfgPath = path.join(sourcePath, 'instance.cfg')
  if (await pathExists(instanceCfgPath)) {
    const instanceCfg = await fs.readFile(instanceCfgPath, 'utf-8')
    const nameMatch = instanceCfg.match(/^name=(.+)$/m)
    if (nameMatch?.[1]) {
      summary.suggestedName = nameMatch[1].trim()
    }
  }

  const mmcPackPath = path.join(sourcePath, 'mmc-pack.json')
  if (await pathExists(mmcPackPath)) {
    try {
      const mmcPack = JSON.parse(await fs.readFile(mmcPackPath, 'utf-8')) as {
        components?: Array<{ uid?: string; version?: string }>
      }

      for (const component of mmcPack.components ?? []) {
        if (component.uid === 'net.minecraft' && component.version) {
          summary.detectedVersion = component.version
        }

        if (component.uid === 'net.fabricmc.fabric-loader' && component.version) {
          summary.detectedLoader = 'Fabric'
          summary.detectedLoaderVersion = component.version
        }

        if (component.uid === 'org.quiltmc.quilt-loader' && component.version) {
          summary.detectedLoader = 'Quilt'
          summary.detectedLoaderVersion = component.version
        }

        if (component.uid === 'net.neoforged' && component.version) {
          summary.detectedLoader = 'NeoForge'
          summary.detectedLoaderVersion = component.version
        }

        if (component.uid === 'net.minecraftforge' && component.version) {
          summary.detectedLoader = 'Forge'
          summary.detectedLoaderVersion = component.version
        }
      }
    } catch (error) {
      console.warn('[Import] No se pudo leer mmc-pack.json:', error)
    }
  }

  return summary
}

async function importInstanceFromSource(data: {
  sourcePath: string
  name: string
  version: string
  loader?: string
  loaderVersion?: string
  icon?: string
}): Promise<{ instances: MinecraftInstance[]; importedEntries: string[] }> {
  if (!(await pathExists(data.sourcePath))) {
    throw new Error('La carpeta seleccionada ya no existe.')
  }

  const contentRoot = await resolveImportContentRoot(data.sourcePath)
  const { instances, newInstance } = await createInstanceRecord(data)
  const instancePath = path.join(app.getPath('userData'), 'instances', newInstance.id)
  await fs.mkdir(instancePath, { recursive: true })

  const importedEntries: string[] = []

  for (const directoryName of importableDirectories) {
    const sourceDir = path.join(contentRoot, directoryName)
    const destinationDir = path.join(instancePath, directoryName)

    if (await pathExists(sourceDir)) {
      await fs.cp(sourceDir, destinationDir, { recursive: true, force: true })
      importedEntries.push(directoryName)
    }
  }

  for (const fileName of importableFiles) {
    const sourceFile = path.join(contentRoot, fileName)
    const destinationFile = path.join(instancePath, fileName)

    if (await pathExists(sourceFile)) {
      await fs.copyFile(sourceFile, destinationFile)
      importedEntries.push(fileName)
    }
  }

  return { instances, importedEntries }
}

async function installModpackFromArchive(
  sourceArchivePath: string,
  options: { name?: string; icon?: string; fallbackMcVersion?: string } = {}
): Promise<{ instances: MinecraftInstance[]; installedFiles: number; instanceId: string; instanceName: string }> {
  const tempRoot = path.join(app.getPath('temp'), `mango-modpack-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  const archivePath = path.join(tempRoot, 'modpack.zip')
  const extractedPath = path.join(tempRoot, 'extracted')

  let newInstance: MinecraftInstance | null = null

  try {
    await fs.mkdir(tempRoot, { recursive: true })
    await fs.copyFile(sourceArchivePath, archivePath)
    await extractZipArchive(archivePath, extractedPath)

    const indexPath = path.join(extractedPath, 'modrinth.index.json')
    if (!(await pathExists(indexPath))) {
      throw new Error('No se encontro modrinth.index.json dentro del archivo .mrpack.')
    }

    const packIndex = JSON.parse(await fs.readFile(indexPath, 'utf-8')) as ModrinthPackIndex
    const dependencies = packIndex.dependencies ?? {}
    const mcVersion = dependencies.minecraft || options.fallbackMcVersion
    if (!mcVersion) {
      throw new Error('No se pudo detectar la version de Minecraft del modpack.')
    }

    const loader =
      dependencies['neoforge']
        ? 'NeoForge'
        : dependencies['quilt-loader']
        ? 'Quilt'
        : dependencies['fabric-loader']
        ? 'Fabric'
        : dependencies['forge']
        ? 'Forge'
        : 'Vanilla'

    const loaderVersion =
      dependencies['neoforge'] ||
      dependencies['quilt-loader'] ||
      dependencies['fabric-loader'] ||
      dependencies['forge'] ||
      undefined

    const fileBaseName = path.basename(sourceArchivePath, path.extname(sourceArchivePath))
    const instanceName = options.name?.trim() || packIndex.name?.trim() || fileBaseName || 'Modpack'
    const created = await createInstanceRecord({
      name: instanceName,
      version: mcVersion,
      loader,
      loaderVersion,
      icon: options.icon || '📦'
    })
    const { instances } = created
    newInstance = created.newInstance

    const instancePath = path.join(app.getPath('userData'), 'instances', newInstance.id)
    await fs.mkdir(instancePath, { recursive: true })

    await copyDirectoryContents(path.join(extractedPath, 'overrides'), instancePath)
    await copyDirectoryContents(path.join(extractedPath, 'client-overrides'), instancePath)

    let installedFiles = 0

    for (const entry of packIndex.files ?? []) {
      if (!entry.path || !Array.isArray(entry.downloads) || entry.downloads.length === 0) continue
      if (entry.env?.client === 'unsupported') continue

      const destinationPath = path.resolve(instancePath, entry.path)
      if (!isPathInsideDir(destinationPath, instancePath)) {
        throw new Error(`Ruta invalida dentro del modpack: ${entry.path}`)
      }

      const trustedUrl = entry.downloads.find((url) => isTrustedModpackDownloadUrl(url))
      if (!trustedUrl) {
        throw new Error(`URL de descarga no confiable dentro del modpack para ${entry.path}`)
      }

      await downloadUrlToFile(trustedUrl, destinationPath)
      const hashOk = await verifyDownloadedFileHashes(destinationPath, entry.hashes)
      if (!hashOk) {
        await fs.unlink(destinationPath).catch(() => undefined)
        throw new Error(`La verificacion de integridad (hash) fallo para ${entry.path}`)
      }
      installedFiles++
    }

    return { instances, installedFiles, instanceId: newInstance.id, instanceName }
  } catch (error) {
    if (newInstance) {
      await removeInstanceRecord(newInstance.id)
      const instancePath = path.join(app.getPath('userData'), 'instances', newInstance.id)
      await fs.rm(instancePath, { recursive: true, force: true }).catch(() => undefined)
    }
    throw error
  } finally {
    await fs.rm(tempRoot, { recursive: true, force: true }).catch(() => undefined)
  }
}

async function installModpackFromVersion(data: {
  projectId: string
  versionId: string
  name?: string
  icon?: string
}): Promise<{ instances: MinecraftInstance[]; installedFiles: number; instanceId: string }> {
  const versionResponse = await fetch(`https://api.modrinth.com/v2/version/${data.versionId}`)
  if (!versionResponse.ok) {
    throw new Error(`No se pudo obtener la version del modpack: ${versionResponse.status}`)
  }

  const versionData = (await versionResponse.json()) as ModrinthProjectVersion
  const projectResponse = await fetch(`https://api.modrinth.com/v2/project/${data.projectId}`)
  if (!projectResponse.ok) {
    throw new Error(`No se pudo obtener el proyecto del modpack: ${projectResponse.status}`)
  }

  const projectData = (await projectResponse.json()) as { title?: string; slug?: string }
  const primaryPackFile =
    versionData.files.find((file) => file.primary && file.filename.toLowerCase().endsWith('.mrpack')) ||
    versionData.files.find((file) => file.filename.toLowerCase().endsWith('.mrpack')) ||
    versionData.files[0]

  if (!primaryPackFile?.url) {
    throw new Error('El modpack no tiene un archivo descargable valido.')
  }

  const downloadTemp = path.join(app.getPath('temp'), `mango-mrpack-dl-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
  const downloadedPath = path.join(downloadTemp, 'modpack.mrpack')

  try {
    await fs.mkdir(downloadTemp, { recursive: true })
    await downloadUrlToFile(primaryPackFile.url, downloadedPath)
    const result = await installModpackFromArchive(downloadedPath, {
      name: data.name?.trim() || projectData.title || versionData.name || projectData.slug || 'Modpack',
      icon: data.icon,
      fallbackMcVersion: versionData.game_versions[0]
    })
    return {
      instances: result.instances,
      installedFiles: result.installedFiles,
      instanceId: result.instanceId
    }
  } finally {
    await fs.rm(downloadTemp, { recursive: true, force: true }).catch(() => undefined)
  }
}

function parseVersion(version: string): number[] {
  return version
    .split('.')
    .map((part) => parseInt(part, 10) || 0)
}

function compareVersionStrings(a: string, b: string): number {
  const aParts = parseVersion(a)
  const bParts = parseVersion(b)
  const maxLength = Math.max(aParts.length, bParts.length)

  for (let i = 0; i < maxLength; i++) {
    const aValue = aParts[i] ?? 0
    const bValue = bParts[i] ?? 0
    if (aValue < bValue) return -1
    if (aValue > bValue) return 1
  }

  return 0
}

function isVersionLessOrEqual(version: string, limit: string): boolean {
  return compareVersionStrings(version, limit) <= 0
}

async function fetchMinecraftVersions(): Promise<MinecraftVersionInfo[]> {
  try {
    const manifestVersions = await fetchMinecraftVersionManifest()
    return manifestVersions
      .filter((version) => {
        if (version.type !== 'release') return true
        return isVersionLessOrEqual(version.id, '26.2')
      })
      .sort((a, b) => new Date(b.releaseTime).getTime() - new Date(a.releaseTime).getTime())
  } catch (error) {
    console.error('[Main Process] Error fetching Minecraft versions:', error)
    return []
  }
}

interface FabricVersionInfo {
  version: string
  stable: boolean
}

const fabricVersionCache = new Map<string, FabricVersionInfo[] | null>()

// Cargar datos pre-compilados de versiones populares al startup
function initializeFabricCache() {
  try {
    const commonPath = path.join(__dirname, '../../resources/fabric-versions-common.json')
    const data = fsSync.readFileSync(commonPath, 'utf-8')
    const commonVersions = JSON.parse(data) as Record<string, FabricVersionInfo[]>
    
    for (const [version, loaders] of Object.entries(commonVersions)) {
      fabricVersionCache.set(version, loaders)
    }
    
    console.log(`[Fabric] ${fabricVersionCache.size} versiones populares cacheadas`)
  } catch (error) {
    console.warn('[Fabric] No se pudo cargar datos pre-compilados:', error)
  }
}

async function fetchFabricLoaders(mcVersion: string): Promise<FabricVersionInfo[]> {
  // Si ya está en cache, devolver inmediatamente
  if (fabricVersionCache.has(mcVersion)) {
    const cached = fabricVersionCache.get(mcVersion)
    return cached || []
  }

  try {
    const res = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`)
    
    if (!res.ok) {
      fabricVersionCache.set(mcVersion, null)
      return []
    }

    const loaders: any[] = await res.json()
    
    if (!Array.isArray(loaders) || loaders.length === 0) {
      fabricVersionCache.set(mcVersion, [])
      return []
    }

    const fabricVersions: FabricVersionInfo[] = loaders.map((loader) => ({
      version: loader.loader?.version || loader.version,
      stable: loader.loader?.stable ?? loader.stable ?? false
    }))

    fabricVersionCache.set(mcVersion, fabricVersions)
    return fabricVersions
  } catch (error) {
    console.warn(`[Fabric] Error consultando loaders para ${mcVersion}:`, error)
    fabricVersionCache.set(mcVersion, null)
    return []
  }
}

// --- QUILT LOADER ---
const quiltVersionCache = new Map<string, FabricVersionInfo[] | null>()

async function fetchQuiltLoaders(mcVersion: string): Promise<FabricVersionInfo[]> {
  if (quiltVersionCache.has(mcVersion)) {
    const cached = quiltVersionCache.get(mcVersion)
    return cached || []
  }

  try {
    // Quilt exposes compatibility per Minecraft version on the versioned endpoint.
    const res = await fetch(`https://meta.quiltmc.org/v3/versions/loader/${mcVersion}`)
    
    if (!res.ok) {
      console.warn(`[Quilt] Failed to fetch: ${res.status}`)
      quiltVersionCache.set(mcVersion, null)
      return []
    }

    const loaders: any[] = await res.json()
    
    if (!Array.isArray(loaders) || loaders.length === 0) {
      quiltVersionCache.set(mcVersion, [])
      return []
    }

    const quiltVersions: FabricVersionInfo[] = loaders
      .map((entry: any) => ({
        version: entry.loader?.version || entry.version,
        stable: !(entry.loader?.version || entry.version || '').includes('-beta') &&
          !(entry.loader?.version || entry.version || '').includes('-alpha')
      }))
      .filter((loader) => Boolean(loader.version))
      .slice(0, 20)

    console.log(`[Quilt] Found ${quiltVersions.length} loaders for MC ${mcVersion}`)
    quiltVersionCache.set(mcVersion, quiltVersions)
    return quiltVersions
  } catch (error) {
    console.warn(`[Quilt] Error consultando loaders para ${mcVersion}:`, error)
    quiltVersionCache.set(mcVersion, null)
    return []
  }
}

// --- FORGE LOADER ---
const forgeVersionCache = new Map<string, FabricVersionInfo[] | null>()

async function fetchForgeLoaders(mcVersion: string): Promise<FabricVersionInfo[]> {
  if (forgeVersionCache.has(mcVersion)) {
    const cached = forgeVersionCache.get(mcVersion)
    return cached || []
  }

  try {
    // Try multiple Forge API endpoints
    const res = await fetch(`https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json`)
    
    if (!res.ok) {
      forgeVersionCache.set(mcVersion, null)
      return []
    }

    const data: any = await res.json()
    const promos = data.promos || {}
    const forgeVersions: FabricVersionInfo[] = []
    const versionsAdded = new Set<string>()

    // Extract versions from promos like "1.20.1-latest" -> get the version number
    for (const [key, value] of Object.entries(promos)) {
      const mcVersionMatch = key.match(/^([0-9.]+)-(.+)$/)
      if (mcVersionMatch && mcVersionMatch[1] === mcVersion) {
        const forgeVersion = value as string
        if (!versionsAdded.has(forgeVersion)) {
          versionsAdded.add(forgeVersion)
          forgeVersions.push({
            version: forgeVersion,
            stable: key.includes('recommended')
          })
        }
      }
    }

    forgeVersions.sort((a, b) => compareVersionStrings(b.version, a.version))
    console.log(`[Forge] Found ${forgeVersions.length} loaders for MC ${mcVersion}`)
    
    forgeVersionCache.set(mcVersion, forgeVersions.slice(0, 20))
    return forgeVersions.slice(0, 20)
  } catch (error) {
    console.warn(`[Forge] Error consultando loaders para ${mcVersion}:`, error)
    forgeVersionCache.set(mcVersion, null)
    return []
  }
}

// --- NEOFORGE LOADER ---
const neoforgeVersionCache = new Map<string, FabricVersionInfo[] | null>()

function getNeoForgeMcPrefix(mcVersion: string): string | null {
  const parts = mcVersion.split('.')
  if (parts.length < 2) return null

  if (parts[0] === '1') {
    return `${parts[1]}.${parts[2] ?? '0'}`
  }

  return `${parts[0]}.${parts[1]}`
}

async function fetchNeoForgeLoaders(mcVersion: string): Promise<FabricVersionInfo[]> {
  if (neoforgeVersionCache.has(mcVersion)) {
    const cached = neoforgeVersionCache.get(mcVersion)
    return cached || []
  }

  try {
    const mcPrefix = getNeoForgeMcPrefix(mcVersion)
    if (!mcPrefix) {
      neoforgeVersionCache.set(mcVersion, [])
      return []
    }

    const res = await fetch('https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml')
    
    if (!res.ok) {
      neoforgeVersionCache.set(mcVersion, null)
      return []
    }

    const xml = await res.text()
    const versionMatches = [...xml.matchAll(/<version>([^<]+)<\/version>/g)]
    const neoforgeVersions: FabricVersionInfo[] = versionMatches
      .map((match) => match[1])
      .filter((version) => version.startsWith(`${mcPrefix}.`))
      .sort((a, b) => compareVersionStrings(b, a))
      .slice(0, 20)
      .map((version) => ({
        version,
        stable: !version.includes('-beta') && !version.includes('-alpha') && !version.includes('snapshot')
      }))

    console.log(`[NeoForge] Found versions for MC ${mcVersion}:`, neoforgeVersions)
    neoforgeVersionCache.set(mcVersion, neoforgeVersions)
    return neoforgeVersions
  } catch (error) {
    console.warn(`[NeoForge] Error consultando loaders para ${mcVersion}:`, error)
    neoforgeVersionCache.set(mcVersion, null)
    return []
  }
}

async function setupFabric(instancePath: string, mcVersion: string, requestedLoaderVersion?: string): Promise<string | null> {
  const modsPath = path.join(instancePath, 'mods')
  await fs.mkdir(modsPath, { recursive: true })

  try {
    console.log(`[Fabric Setup] Buscando loader para la versión ${mcVersion}...`)

    const loaderRes = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${mcVersion}`)
    if (!loaderRes.ok) {
      throw new Error(`Error al consultar loaders de Fabric: ${loaderRes.status}`)
    }

    const loaders: any[] = await loaderRes.json()
    if (!Array.isArray(loaders) || loaders.length === 0) throw new Error('No hay loader de Fabric para esta versión')

    let selectedLoaderVersion = loaders[0].loader.version
    if (requestedLoaderVersion) {
      const matched = loaders.find((entry) => entry.loader?.version === requestedLoaderVersion)
      if (matched) {
        selectedLoaderVersion = requestedLoaderVersion
      } else {
        console.warn(`[Fabric Setup] La versión de loader solicitada (${requestedLoaderVersion}) no está disponible, usando ${selectedLoaderVersion}`)
      }
    }

    const customVersionName = `fabric-${mcVersion}-${selectedLoaderVersion}`
    const versionDir = path.join(instancePath, 'versions', customVersionName)
    await fs.mkdir(versionDir, { recursive: true })
    const jsonPath = path.join(versionDir, `${customVersionName}.json`)

    const profileRes = await fetch(`https://meta.fabricmc.net/v2/versions/loader/${mcVersion}/${selectedLoaderVersion}/profile/json`)
    if (!profileRes.ok) {
      throw new Error(`Error al descargar el perfil de Fabric: ${profileRes.status}`)
    }

    const profileJson = await profileRes.json()
    await fs.writeFile(jsonPath, JSON.stringify(profileJson, null, 2))
    console.log(`[Fabric Setup] Configurado correctamente: ${customVersionName}`)

    return customVersionName
  } catch (err) {
    console.error('[Fabric Setup] Error al configurar Fabric:', err)
    return null
  }
}

async function setupQuilt(instancePath: string, mcVersion: string): Promise<string | null> {
  try {
    console.warn(`[Quilt Setup] Aun no hay instalacion automatica real para Quilt en ${mcVersion}.`)
    const modsPath = path.join(instancePath, 'mods')
    await fs.mkdir(modsPath, { recursive: true })
    return null
  } catch (err) {
    console.error('[Quilt Setup] Error:', err)
    return null
  }
}

async function setupForge(instancePath: string, mcVersion: string, requestedLoaderVersion?: string): Promise<string | null> {
  try {
    console.log(`[Forge Setup] Preparando Forge para ${mcVersion}...`)
    const modsPath = path.join(instancePath, 'mods')
    await fs.mkdir(modsPath, { recursive: true })

    if (!requestedLoaderVersion) {
      console.warn('[Forge Setup] No se proporciono version de Forge.')
      return null
    }

    const forgeMavenVersion = requestedLoaderVersion.startsWith(`${mcVersion}-`)
      ? requestedLoaderVersion
      : `${mcVersion}-${requestedLoaderVersion}`
    const installerDir = path.join(instancePath, 'forge', forgeMavenVersion)
    const installerPath = path.join(installerDir, `forge-${forgeMavenVersion}-installer.jar`)
    const generatedForgeMetadataDir = path.join(instancePath, 'forge', mcVersion)

    // MCLC caches its generated Forge version metadata under forge/<mcVersion>/version.json.
    // If that cache was produced with older logic, modern Forge versions can keep launching
    // with the wrong mainClass and missing patched client artifacts. Regenerate it every run.
    await fs.rm(generatedForgeMetadataDir, { recursive: true, force: true })

    if (!fsSync.existsSync(installerPath)) {
      await fs.mkdir(installerDir, { recursive: true })
      const installerUrl = `https://maven.minecraftforge.net/net/minecraftforge/forge/${forgeMavenVersion}/forge-${forgeMavenVersion}-installer.jar`
      console.log(`[Forge Setup] Descargando instalador: ${installerUrl}`)
      await downloadUrlToFile(installerUrl, installerPath)
    }

    console.log(`[Forge Setup] Instalador listo: ${installerPath}`)
    return installerPath
  } catch (err) {
    console.error('[Forge Setup] Error:', err)
    return null
  }
}

async function setupNeoForge(instancePath: string, mcVersion: string): Promise<string | null> {
  try {
    console.warn(`[NeoForge Setup] Aun no hay instalacion automatica real para NeoForge en ${mcVersion}.`)
    const modsPath = path.join(instancePath, 'mods')
    await fs.mkdir(modsPath, { recursive: true })
    return null
  } catch (err) {
    console.error('[NeoForge Setup] Error:', err)
    return null
  }
}

async function extractArchive(tempFile: string, destination: string, isWin: boolean): Promise<void> {
  if (isWin) {
    const safeTemp = escapePowerShellLiteral(tempFile)
    const safeDest = escapePowerShellLiteral(destination)
    await execFileAsync('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-Command',
      `Expand-Archive -LiteralPath ${safeTemp} -DestinationPath ${safeDest} -Force`
    ])
  } else {
    await execFileAsync('tar', ['-xf', tempFile, '-C', destination])
  }
}

// --- GESTOR DE CAPTURAS (SCREENSHOTS) ---
interface ScreenshotData {
  name: string
  path: string
  url: string
  date: number
}

async function getScreenshots(instanceId: string): Promise<ScreenshotData[]> {
  try {
    const screenshotsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'screenshots')
    
    if (!fsSync.existsSync(screenshotsPath)) {
      return []
    }

    const files = await fs.readdir(screenshotsPath)
    const screenshots: ScreenshotData[] = []
    
    for (const file of files) {
      if (!file.endsWith('.png')) continue
      
      const filePath = path.join(screenshotsPath, file)
      const stat = await fs.stat(filePath)
      const fileUrl = toMangoFileUrl(filePath)
      
      screenshots.push({
        name: file,
        path: filePath,
        url: fileUrl,
        date: stat.mtime.getTime()
      })
    }
    
    screenshots.sort((a, b) => b.date - a.date)
    return screenshots
  } catch (err) {
    console.error('[Screenshots] Error al leer capturas:', err)
    return []
  }
}

async function deleteScreenshot(instanceId: string, fileName: string): Promise<boolean> {
  try {
    const screenshotsPath = resolveInstanceSubdir(instanceId, 'screenshots')
    const safeName = path.basename(String(fileName || ''))
    if (!screenshotsPath || !safeName || safeName !== fileName) {
      return false
    }
    const filePath = path.resolve(screenshotsPath, safeName)

    if (!isPathInsideDir(filePath, screenshotsPath)) {
      return false
    }

    if (!fsSync.existsSync(filePath)) {
      return false
    }

    await fs.unlink(filePath)
    return true
  } catch (err) {
    console.error('[Screenshots] Error al eliminar captura:', err)
    return false
  }
}

// --- NUEVAS REFERENCIAS A LAS VENTANAS SECUNDARIAS ---
let mainWindowRef: BrowserWindow | null = null
let createInstanceWin: BrowserWindow | null = null
let modsManagerWin: BrowserWindow | null = null

function openCreateInstanceWindow(parentWindow: BrowserWindow): void {
  if (createInstanceWin) {
    createInstanceWin.focus()
    return
  }

  createInstanceWin = new BrowserWindow({
    width: 1160,
    height: 720,
    minWidth: 1020,
    minHeight: 640,
    parent: parentWindow,
    modal: true, // Esto hace que no puedas tocar la ventana principal hasta cerrarla
    show: false,
    autoHideMenuBar: true,
    resizable: true,
    icon: path.join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webSecurity: false
    }
  })

  createInstanceWin.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) {
      void shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  createInstanceWin.on('ready-to-show', () => {
    createInstanceWin?.show()
  })

  createInstanceWin.on('closed', () => {
    createInstanceWin = null
  })

  // Usamos un Hash Routing para que React sepa que debe mostrar la nueva interfaz
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    createInstanceWin.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/create-instance`)
  } else {
    createInstanceWin.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'create-instance' })
  }
}

function openModsManagerWindow(parentWindow: BrowserWindow, instanceId: string, instanceName: string, version: string, loader: string): void {
  if (modsManagerWin) {
    modsManagerWin.focus()
    return
  }

  modsManagerWin = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 1120,
    minHeight: 760,
    parent: parentWindow,
    modal: false,
    show: false,
    autoHideMenuBar: true,
    resizable: true,
    icon: path.join(__dirname, '../../resources/icon.png'),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      webSecurity: false
    }
  })

  modsManagerWin.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) {
      void shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  modsManagerWin.on('ready-to-show', () => {
    modsManagerWin?.show()
  })

  modsManagerWin.on('closed', () => {
    modsManagerWin = null
  })

  const hash = `mods-manager?instanceId=${encodeURIComponent(instanceId)}&instanceName=${encodeURIComponent(instanceName)}&version=${encodeURIComponent(version)}&loader=${encodeURIComponent(loader)}`

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    modsManagerWin.loadURL(`${process.env['ELECTRON_RENDERER_URL']}#/${hash}`)
  } else {
    modsManagerWin.loadFile(join(__dirname, '../renderer/index.html'), { hash })
  }
}

function createWindow(): void {
  // 1. Cargamos los ajustes antes de crear la ventana
  getSettings().then(settings => {
    const mainWindow = new BrowserWindow({
      width: settings.windowWidth || 900,
      height: settings.windowHeight || 670,
      show: false,
      autoHideMenuBar: true,
      icon: path.join(__dirname, '../../resources/icon.png'),
      webPreferences: {
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false,
        webSecurity: false
      }
    })
    mainWindowRef = mainWindow
    const versionedTitle = `Mango Launcher ${app.getVersion()}`
    mainWindow.setTitle(versionedTitle)
    mainWindow.on('page-title-updated', (event) => {
      event.preventDefault()
      mainWindow.setTitle(versionedTitle)
    })
    mainWindow.on('close', (event) => {
      if (!isQuittingApp && cachedCloseToTray) {
        event.preventDefault()
        mainWindow.hide()
      }
    })
    mainWindow.on('closed', () => {
      if (mainWindowRef === mainWindow) {
        mainWindowRef = null
      }
    })

    // 2. Guardar tamaño cuando el usuario termina de redimensionar
    let resizeTimeout: NodeJS.Timeout
    mainWindow.on('resize', () => {
      clearTimeout(resizeTimeout)
      resizeTimeout = setTimeout(async () => {
        const [width, height] = mainWindow.getSize()
        const currentSettings = await getSettings()
        await saveSettings({ 
          ...currentSettings, 
          windowWidth: width, 
          windowHeight: height 
        })
      }, 500)
    })

    mainWindow.on('ready-to-show', () => {
      mainWindow.show()
      checkUpdates(mainWindow) 
    })

    mainWindow.webContents.setWindowOpenHandler((details) => {
      if (isSafeExternalUrl(details.url)) {
        void shell.openExternal(details.url)
      }
      return { action: 'deny' }
    })

    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
    }
  })
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.yisusmango.mangolauncher')

  // Inicializar cache de loaders Fabric (lectura de archivo local)
  initializeFabricCache()

  const allowedMangoFileRoots = [
    app.getPath('userData'),
    process.resourcesPath,
    path.resolve(__dirname, '../../resources'),
    path.resolve(__dirname, '../renderer')
  ].filter((dir): dir is string => typeof dir === 'string' && dir.length > 0)

  protocol.handle('mango-file', (request) => {
    let filePath: string
    try {
      filePath = decodeURIComponent(request.url.replace(/^mango-file:\/\/\/?/, ''))
    } catch {
      return new Response('Bad Request', { status: 400 })
    }
    if (process.platform === 'win32') {
      filePath = filePath.replace(/^\/+/, '')
      if (/^[a-zA-Z]\//.test(filePath)) {
        filePath = filePath[0] + ':' + filePath.substring(1)
      }
    }
    const finalPath = path.resolve(filePath)
    const isAllowed = allowedMangoFileRoots.some((root) => isPathInsideDir(finalPath, root))
    if (!isAllowed) {
      return new Response('Forbidden', { status: 403 })
    }
    return net.fetch('file:///' + finalPath)
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  patchMinecraftLauncherCoreForgeSupport()
  
  rpc.login({ clientId }).catch(console.error)

  ipcMain.on('ping', () => console.log('pong'))

  registerP2pIpcHandlers(ipcMain)
  app.on('before-quit', () => {
    closeAllP2pTunnels()
  })

  ipcMain.handle('get-settings', async () => {
    const loaded = await getSettings()
    cachedShareServerAddress = loaded.shareServerAddress !== false
    cachedCloseToTray = loaded.closeToTray === true
    return loaded
  })
  ipcMain.handle('save-settings', async (event, settings: Partial<AppSettings>) => {
    const current = await getSettings()
    const merged: AppSettings = { ...current, ...settings }
    cachedShareServerAddress = merged.shareServerAddress !== false
    cachedCloseToTray = merged.closeToTray === true
    const result = await saveSettings(merged)
    void rebuildTrayMenu()
    if (activeSocialGameSessions.size > 0) {
      emitLatestSocialGameActivity(event.sender)
    }
    return result
  })
  ipcMain.handle('get-playtime-stats', async () => {
    return await getPlaytimeStatsSummary()
  })

  ipcMain.handle('get-system-info', () => {
    const totalMemoryGb = Math.max(2, Math.round(os.totalmem() / (1024 * 1024 * 1024)))
    const freeMemoryGb = Math.max(1, Math.round((os.freemem() / (1024 * 1024 * 1024)) * 10) / 10)
    const recommendedMaxMemoryGb =
      totalMemoryGb <= 4
        ? Math.max(2, totalMemoryGb - 1)
        : Math.min(32, Math.max(4, totalMemoryGb - 2))

    return {
      totalMemoryGb,
      freeMemoryGb,
      recommendedMaxMemoryGb,
      platform: process.platform
    }
  })

  const computeStorageBreakdown = async () => {
    const userDataDir = app.getPath('userData')
    const instances = await getInstancesFromFile()
    const instanceItems: Array<{
      id: string
      name: string
      totalBytes: number
      logsBytes: number
      crashReportsBytes: number
    }> = []

    let totalLogsBytes = 0
    let totalCrashReportsBytes = 0

    for (const inst of instances) {
      const instDir = resolveInstanceSubdir(inst.id)
      if (!instDir || !(await pathExists(instDir))) {
        instanceItems.push({
          id: inst.id,
          name: inst.name,
          totalBytes: 0,
          logsBytes: 0,
          crashReportsBytes: 0
        })
        continue
      }

      const [totalBytes, logsBytes, crashReportsBytes] = await Promise.all([
        getDirectorySizeBytes(instDir),
        getDirectorySizeBytes(path.join(instDir, 'logs')),
        getDirectorySizeBytes(path.join(instDir, 'crash-reports'))
      ])

      totalLogsBytes += logsBytes
      totalCrashReportsBytes += crashReportsBytes
      instanceItems.push({
        id: inst.id,
        name: inst.name,
        totalBytes,
        logsBytes,
        crashReportsBytes
      })
    }

    instanceItems.sort((a, b) => b.totalBytes - a.totalBytes)

    let tempBytes = 0
    try {
      const osTempDir = app.getPath('temp')
      const tempEntries = await fs.readdir(osTempDir, { withFileTypes: true })
      for (const entry of tempEntries) {
        if (entry.isDirectory() && (entry.name.startsWith('mango-modpack-') || entry.name.startsWith('mango-mrpack-dl-'))) {
          tempBytes += await getDirectorySizeBytes(path.join(osTempDir, entry.name))
        }
      }
    } catch {
      // Ignore temp scan errors
    }

    const totalBytes = await getDirectorySizeBytes(userDataDir)
    const reclaimableBytes = totalLogsBytes + totalCrashReportsBytes + tempBytes

    return {
      totalBytes,
      reclaimableBytes,
      logsBytes: totalLogsBytes,
      crashReportsBytes: totalCrashReportsBytes,
      tempBytes,
      instances: instanceItems
    }
  }

  ipcMain.handle('get-storage-breakdown', async () => {
    return await computeStorageBreakdown()
  })

  ipcMain.handle('clean-storage', async () => {
    let bytesFreed = 0
    let filesRemoved = 0
    const instances = await getInstancesFromFile()

    for (const inst of instances) {
      const logsDir = resolveInstanceSubdir(inst.id, 'logs')
      if (logsDir && (await pathExists(logsDir))) {
        try {
          const entries = await fs.readdir(logsDir, { withFileTypes: true })
          for (const entry of entries) {
            if (!entry.isFile()) continue
            const lower = entry.name.toLowerCase()
            if (!lower.endsWith('.log') && !lower.endsWith('.log.gz')) continue
            const target = path.join(logsDir, entry.name)
            try {
              const stat = await fs.stat(target)
              await fs.unlink(target)
              bytesFreed += stat.size
              filesRemoved += 1
            } catch {
              // Ignore locked log files (e.g. game currently running)
            }
          }
        } catch {
          // Ignore unreadable logs dir
        }
      }

      const crashDir = resolveInstanceSubdir(inst.id, 'crash-reports')
      if (crashDir && (await pathExists(crashDir))) {
        try {
          const entries = await fs.readdir(crashDir, { withFileTypes: true })
          for (const entry of entries) {
            if (!entry.isFile()) continue
            const target = path.join(crashDir, entry.name)
            try {
              const stat = await fs.stat(target)
              await fs.unlink(target)
              bytesFreed += stat.size
              filesRemoved += 1
            } catch {
              // Ignore locked crash reports
            }
          }
        } catch {
          // Ignore unreadable crash-reports dir
        }
      }
    }

    try {
      const osTempDir = app.getPath('temp')
      const tempEntries = await fs.readdir(osTempDir, { withFileTypes: true })
      for (const entry of tempEntries) {
        if (entry.isDirectory() && (entry.name.startsWith('mango-modpack-') || entry.name.startsWith('mango-mrpack-dl-'))) {
          const targetDir = path.join(osTempDir, entry.name)
          const dirSize = await getDirectorySizeBytes(targetDir)
          await fs.rm(targetDir, { recursive: true, force: true }).catch(() => undefined)
          bytesFreed += dirSize
          filesRemoved += 1
        }
      }
    } catch {
      // Ignore temp cleanup errors
    }

    const breakdown = await computeStorageBreakdown()
    const mbFreed = (bytesFreed / (1024 * 1024)).toFixed(2)
    return {
      success: true,
      bytesFreed,
      filesRemoved,
      message:
        filesRemoved > 0
          ? `Limpieza completada: se liberaron ${mbFreed} MB (${filesRemoved} elementos eliminados).`
          : 'Tu espacio ya esta limpio: no habia logs ni archivos temporales pendientes.',
      breakdown
    }
  })

  ipcMain.handle('get-auth-data', async () => await getAuthData())
  ipcMain.handle('get-social-auth-data', async () => await getSocialAuthData())
  ipcMain.handle('save-social-auth-data', async (_, data) => await saveSocialAuthData(data))
  ipcMain.handle('get-sfx-url', async (_, fileName: string) => {
    if (!fileName || fileName.includes('..') || path.isAbsolute(fileName)) {
      return null
    }

    const targetPath = getResourceFilePath('sfx', fileName)
    if (!(await pathExists(targetPath))) {
      return null
    }

    return toMangoFileUrl(targetPath)
  })
  
  ipcMain.on('start-update-download', () => {
    autoUpdater.downloadUpdate()
  })

  ipcMain.on('install-update', () => {
    autoUpdater.quitAndInstall()
  })

  ipcMain.handle('login-offline', async (_, username: string) => {
    const data = await getAuthData()
    const uuid = 'offline-' + Date.now() 
    const account: UserAccount = {
      type: 'offline',
      username: username || 'DevPlayer',
      uuid: uuid,
    }
    data.accounts.push(account)
    data.selectedId = uuid
    await saveAuthData(data)
    return data
  })

  ipcMain.handle('login-microsoft', async () => {
    try {
      const authManager = new msmc.Auth("select_account");
      const xboxManager = await authManager.launch("raw");
      const token = await xboxManager.getMinecraft();
      const mclcToken = token.mclc(true); 

      const account: UserAccount = {
        type: 'microsoft',
        username: mclcToken.name || 'PremiumPlayer', 
        uuid: mclcToken.uuid || 'unknown-uuid',      
        access_token: mclcToken.access_token,
        client_token: mclcToken.client_token || 'client_token',
        profile: mclcToken
      }
      
      const data = await getAuthData()
      const existingIndex = data.accounts.findIndex(a => a.uuid === account.uuid)
      
      if (existingIndex >= 0) {
        data.accounts[existingIndex] = account 
      } else {
        data.accounts.push(account) 
      }
      data.selectedId = account.uuid
      
      await saveAuthData(data)
      return data
    } catch (err) {
      console.error("Error en login Microsoft:", err)
      return null
    }
  })

  ipcMain.handle('switch-account', async (_, uuid: string) => {
    const data = await getAuthData()
    if (data.accounts.some(a => a.uuid === uuid)) {
      data.selectedId = uuid
      await saveAuthData(data)
    }
    return data
  })

  ipcMain.handle('remove-account', async (_, uuid: string) => {
    const data = await getAuthData()
    data.accounts = data.accounts.filter(a => a.uuid !== uuid)
    if (data.selectedId === uuid) {
      data.selectedId = data.accounts.length > 0 ? data.accounts[0].uuid : null
    }
    await saveAuthData(data)
    return data
  })

  ipcMain.handle('get-instances', async () => {
    return await getInstancesFromFile()
  })

  ipcMain.handle('create-instance', async (_, data) => {
    const { instances } = await createInstanceRecord(data)

    // Cerramos la ventana de creacion al terminar (si esta abierta)
    if (createInstanceWin) {
      createInstanceWin.close()
    }

    return instances
  })

  ipcMain.handle(
    'update-instance',
    async (
      _,
      data: {
        id: string
        name?: string
        icon?: string
        loader?: string
        loaderVersion?: string | null
        pinned?: boolean
        javaMinMemory?: string | null
        javaMaxMemory?: string | null
      }
    ) => {
      const instances = await getInstancesFromFile()
      const idx = instances.findIndex((item) => item.id === data.id)
      if (idx === -1) return instances

      const current = instances[idx]
      const next: MinecraftInstance = { ...current }

      if (typeof data.name === 'string' && data.name.trim().length > 0) {
        next.name = data.name.trim().slice(0, 64)
      }
      if (typeof data.icon === 'string' && data.icon.trim().length > 0) {
        next.icon = data.icon.trim()
      }
      if (typeof data.pinned === 'boolean') {
        next.pinned = data.pinned
      }
      if (data.javaMinMemory !== undefined) {
        next.javaMinMemory = data.javaMinMemory ? String(data.javaMinMemory) : null
      }
      if (data.javaMaxMemory !== undefined) {
        next.javaMaxMemory = data.javaMaxMemory ? String(data.javaMaxMemory) : null
      }
      if (typeof data.loader === 'string' && data.loader.trim().length > 0) {
        const cleanLoader = data.loader.trim()
        next.loader = cleanLoader
        if (cleanLoader.toLowerCase() === 'vanilla') {
          delete next.loaderVersion
        } else if (data.loaderVersion !== undefined) {
          if (data.loaderVersion && data.loaderVersion.trim()) {
            next.loaderVersion = data.loaderVersion.trim()
          } else {
            delete next.loaderVersion
          }
        }
      } else if (data.loaderVersion !== undefined) {
        if (data.loaderVersion && data.loaderVersion.trim()) {
          next.loaderVersion = data.loaderVersion.trim()
        } else {
          delete next.loaderVersion
        }
      }

      instances[idx] = next
      await saveInstancesToFile(instances)
      return instances
    }
  )

  ipcMain.handle('select-import-source', async (event) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender)
    const dialogOptions: OpenDialogOptions = {
      title: 'Selecciona una carpeta para importar',
      properties: ['openDirectory']
    }
    const result = parentWindow
      ? await dialog.showOpenDialog(parentWindow, dialogOptions)
      : await dialog.showOpenDialog(dialogOptions)

    if (result.canceled || result.filePaths.length === 0) {
      return null
    }

    return await inspectImportSource(result.filePaths[0])
  })

  ipcMain.handle('select-instance-icon', async (event) => {
    const parentWindow = BrowserWindow.fromWebContents(event.sender)
    return await selectAndStoreInstanceIcon(parentWindow ?? undefined)
  })

  ipcMain.handle('import-instance', async (_, data) => {
    const result = await importInstanceFromSource(data)

    if (createInstanceWin) {
      createInstanceWin.close()
    }

    return result
  })

  // --- NUEVOS LISTENERS PARA LA VENTANA DE CREACION ---
  ipcMain.on('open-create-instance-window', (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (parent) {
      openCreateInstanceWindow(parent)
    }
  })

  ipcMain.on('open-mods-manager-window', (event, instanceId: string, instanceName: string, version: string, loader: string) => {
    const parent = BrowserWindow.fromWebContents(event.sender)
    if (parent) {
      openModsManagerWindow(parent, instanceId, instanceName, version, loader)
    }
  })

  ipcMain.on('close-create-instance-window', () => {
    if (createInstanceWin) {
      createInstanceWin.close()
    }
  })

  ipcMain.on('update-discord-rpc', (_, { details, state }) => {
    setDiscordActivity(details, state, false)
  })

  ipcMain.on('launch-instance', async (event, instance: MinecraftInstance) => {
    console.log(`[Main Process] Preparando lanzamiento de la instancia: ${instance.name}`)
    const gameSessionId = randomUUID()

    try {
      const launcher = new Client()
      const currentSettings = await getSettings() 
      const account = await getActiveAccount() 
      const recentLauncherLogs: string[] = []
      let hasRetriedForgePatchedClientBootstrap = false

      const downloadTracker: DownloadTracker = {
        lastBytesDownloaded: 0,
        lastTimestamp: Date.now()
      }

      const instancePath = path.join(app.getPath('userData'), 'instances', instance.id)
      await fs.mkdir(instancePath, { recursive: true })

      const loader = instance.loader.toLowerCase()
      const isFabricInstance = loader.includes('fabric')
      const isQuiltInstance = loader.includes('quilt')
      const isNeoForgeInstance = loader.includes('neoforge')
      const isForgeInstance = !isNeoForgeInstance && loader.includes('forge')
      const hasCustomLoader = isFabricInstance || isQuiltInstance || isForgeInstance || isNeoForgeInstance

      if (hasCustomLoader) {
        event.sender.send('download-progress', {
          percentage: 0, speed: '', phase: `Preparando entorno de Java y ${instance.loader}...`, isDownloading: true
        });
      }

      let loaderVersion: string | undefined
      let forgeInstallerPath: string | undefined

      if (isFabricInstance) {
        loaderVersion = (await setupFabric(instancePath, instance.version, instance.loaderVersion)) || undefined
      } else if (isQuiltInstance) {
        loaderVersion = (await setupQuilt(instancePath, instance.version)) || undefined
      } else if (isForgeInstance) {
        forgeInstallerPath = (await setupForge(instancePath, instance.version, instance.loaderVersion)) || undefined
      } else if (isNeoForgeInstance) {
        loaderVersion = (await setupNeoForge(instancePath, instance.version)) || undefined
      }

      const [customJavaPath] = await Promise.all([
        ensureJava(instance.version, event)
      ]);

      const assetMetadata = await buildAssetDownloadMetadata(instancePath, instance.version, loaderVersion || undefined)

      if ((isFabricInstance || isQuiltInstance || isNeoForgeInstance) && !loaderVersion) {
        throw new Error(`No se pudo configurar ${instance.loader} para la versión seleccionada.`)
      }

      if (isForgeInstance && !forgeInstallerPath) {
        throw new Error(`No se pudo configurar ${instance.loader} para la versiÃ³n seleccionada.`)
      }

      let auth;
      if (account && account.type === 'microsoft') {
        auth = {
          access_token: account.access_token,
          client_token: account.client_token,
          uuid: account.uuid,
          name: account.username,
          user_properties: '{}'
        }
      } else {
        const offlineName = account?.username || 'DevPlayer'
        auth = Authenticator.getAuth(offlineName)
      }

      const effectiveMaxMemory = instance.javaMaxMemory || currentSettings.javaMaxMemory
      const effectiveMinMemory = instance.javaMinMemory || currentSettings.javaMinMemory

      const opts: any = {
        authorization: auth as any,
        root: instancePath,
        version: {
          number: instance.version,
          type: loaderVersion ? 'custom' : 'release'
        },
        memory: {
          max: `${effectiveMaxMemory}G`,
          min: `${effectiveMinMemory}G`
        },
        javaPath: customJavaPath,
        forge: forgeInstallerPath,
        overrides: {
          maxSockets: 8
        },
        timeout: 300000
      }

      if (loaderVersion) {
        opts.version.custom = loaderVersion
      }

      if (typeof instance.quickPlayServer === 'string' && instance.quickPlayServer.trim()) {
        const cleanAddr = instance.quickPlayServer.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
        if (/^[a-zA-Z0-9._:-]{1,120}$/.test(cleanAddr)) {
          const versionNums = parseVersion(instance.version)
          const supportsQuickPlay = (versionNums[0] ?? 0) > 1 || (versionNums[1] ?? 0) >= 20
          if (supportsQuickPlay) {
            opts.quickPlay = {
              type: 'multiplayer',
              identifier: cleanAddr
            }
          } else {
            const [host, portStr] = cleanAddr.split(':')
            opts.server = {
              host,
              port: portStr || '25565'
            }
          }
          console.log(`[QuickJoin] Conectando directamente a ${cleanAddr} (quickPlay=${supportsQuickPlay})`)
        }
      }

      launcher.on('debug', (msg: string) => {
        console.log(`[MCLC] ${msg}`)
        event.sender.send('minecraft-log', `[LAUNCHER] ${msg}`)
      })

      let hasStarted = false;
      let sessionStartTime = 0;
      let assetCount = 0;
      let assetTotal = 0;
      let assetFileName: string | undefined;
      const assetPhaseNames: Record<string, string> = {
        classes: 'Librerías',
        jar: 'Cliente',
        natives: 'Nativos',
        assets: 'Sonidos y texturas',
        libraries: 'Librerías',
        metadata: 'Metadatos',
        resources: 'Recursos',
        client: 'Cliente'
      }

      launcher.on('progress', (status: Record<string, unknown>) => {
        try {
          const type = (status.type as string) || ''
          if (type !== 'assets') return

          assetCount = Number(status.task) || 0
          assetTotal = Number(status.total) || 0
          const remaining = Math.max(assetTotal - assetCount, 0)
          const percentage = assetTotal > 0 ? Math.round((assetCount / assetTotal) * 100) : 0

          event.sender.send('download-progress', {
            percentage,
            speed: '',
            phase: `Descargando ${assetPhaseNames[type].toLowerCase()}...`,
            isDownloading: true,
            assetsCompleted: assetCount,
            assetsTotal: assetTotal,
            assetsRemaining: remaining,
            downloadFile: assetFileName
          })
        } catch (err) {
          console.error('Error procesando progreso de assets:', err)
        }
      })

      launcher.on('data', (msg: string) => {
        recentLauncherLogs.push(msg)
        if (recentLauncherLogs.length > 400) {
          recentLauncherLogs.shift()
        }

        if (!hasStarted) {
          hasStarted = true;
          sessionStartTime = Date.now();
          cachedShareServerAddress = currentSettings.shareServerAddress !== false;
          event.sender.send('download-progress', {
            percentage: 100, speed: '', phase: '¡Listo!', isDownloading: false
          });
          activeSocialGameSessions.set(gameSessionId, {
            instanceId: instance.id,
            instanceName: instance.name,
            version: instance.version,
            loader: instance.loader,
            serverAddress: null,
            lanPort: null
          });
          emitLatestSocialGameActivity(event.sender);
          setDiscordActivity(`Jugando: ${instance.name}`, `Versión: ${instance.version} [${instance.loader}]`, true);
          if (currentSettings.minimizeOnLaunch && mainWindowRef && !mainWindowRef.isDestroyed() && !mainWindowRef.isMinimized()) {
            mainWindowRef.minimize();
          }
        }

        const activeSession = activeSocialGameSessions.get(gameSessionId);
        if (activeSession) {
          let changed = false;
          const detectedServer = extractServerAddressFromMinecraftLog(msg);
          if (detectedServer && activeSession.serverAddress !== detectedServer) {
            activeSession.serverAddress = detectedServer;
            changed = true;
          }

          const detectedLanPort = extractLanPortFromMinecraftLog(msg);
          if (detectedLanPort && activeSession.lanPort !== detectedLanPort) {
            activeSession.lanPort = detectedLanPort;
            changed = true;
          }

          if ((activeSession.serverAddress || activeSession.lanPort) && isMinecraftServerDisconnectLog(msg)) {
            activeSession.serverAddress = null;
            activeSession.lanPort = null;
            changed = true;
          }

          if (changed) {
            emitLatestSocialGameActivity(event.sender);
          }
        }
        console.log(`[MINECRAFT] ${msg}`)
        event.sender.send('minecraft-log', msg)
      })

      launcher.on('close', async (code: number) => {
        if (
          code === 1 &&
          isForgeInstance &&
          !hasRetriedForgePatchedClientBootstrap &&
          shouldRetryForgePatchedClientBootstrap(recentLauncherLogs)
        ) {
          hasRetriedForgePatchedClientBootstrap = true
          recentLauncherLogs.length = 0
          hasStarted = false
          sessionStartTime = 0
          assetCount = 0
          assetTotal = 0
          assetFileName = undefined
          currentPhase = ''
          downloadTracker.lastBytesDownloaded = 0
          downloadTracker.lastTimestamp = Date.now()
          activeSocialGameSessions.delete(gameSessionId)
          emitLatestSocialGameActivity(event.sender)

          event.sender.send(
            'minecraft-log',
            '[SISTEMA] Forge terminó de preparar el cliente parcheado. Reintentando automáticamente...'
          )
          event.sender.send('download-progress', {
            percentage: 100,
            speed: '',
            phase: 'Reintentando Forge...',
            isDownloading: true
          })

          try {
            await new Promise((resolve) => setTimeout(resolve, 750))
            await launcher.launch(opts)
            return
          } catch (retryError) {
            console.error('[Forge Retry] Error al reintentar arranque de Forge:', retryError)
            event.sender.send('minecraft-log', `[ERROR] Falló el reintento automático de Forge: ${retryError}`)
          }
        }

        if (sessionStartTime > 0) {
          const sessionTimeSeconds = Math.floor((Date.now() - sessionStartTime) / 1000);
          try {
            const instances = await getInstancesFromFile();
            const targetInstance = instances.find(i => i.id === instance.id);
            
            if (targetInstance) {
              targetInstance.playtime = (targetInstance.playtime || 0) + sessionTimeSeconds;
              await saveInstancesToFile(instances);
              await recordPlaytimeSession(sessionTimeSeconds);
              console.log(`[Playtime] Sesión de ${instance.name}: ${sessionTimeSeconds}s guardados. Total: ${targetInstance.playtime}s`);
            }
          } catch (err) {
            console.error('[Playtime] Error guardando tiempo de juego:', err);
          }
        }

        activeSocialGameSessions.delete(gameSessionId)
        event.sender.send('minecraft-log', `[SISTEMA] El juego se cerró con el código: ${code}`)
        emitLatestSocialGameActivity(event.sender)
        if (activeSocialGameSessions.size === 0) {
          setDiscordActivity('Navegando en el Launcher', 'Menú Principal', true)
          if (currentSettings.minimizeOnLaunch && mainWindowRef && !mainWindowRef.isDestroyed() && mainWindowRef.isMinimized()) {
            mainWindowRef.restore()
            mainWindowRef.focus()
          }
        }

        if (typeof code === 'number' && code !== 0) {
          try {
            const analysis = await analyzeMinecraftCrash(instance, instancePath, code, recentLauncherLogs)
            event.sender.send('minecraft-crash-report', analysis)
          } catch (crashErr) {
            console.error('[CrashAnalyzer] Error analizando crash:', crashErr)
          }
        }
      })

      let currentPhase = '';
      launcher.on('download-status', (status: Record<string, unknown>) => {
        try {
          console.log(`[Raw Status] Tipo: ${status.type} | Descargado: ${status.current} / ${status.total}`);

          const type = (status.type as string) || 'archivos';
          const current = Number(status.current) || 0;
          const total = Number(status.total) || 0;
          const currentTimestamp = Date.now();

          if (currentPhase !== type) {
            currentPhase = type;
            downloadTracker.lastBytesDownloaded = current;
            downloadTracker.lastTimestamp = currentTimestamp;
          }

          const phaseName = assetPhaseNames[type] || type;

          let percentage = total > 0 ? Math.round((current / total) * 100) : 0;
          let speed = '';
          const currentFile = typeof status.name === 'string' ? status.name : undefined;
          let downloadFile: string | undefined
          let remainingBytes: number | undefined
          let totalBytes: number | undefined

          if (type === 'assets') {
            downloadFile = resolveAssetDisplayName(currentFile, assetMetadata)
            if (assetTotal > 0) {
              percentage = Math.round((assetCount / assetTotal) * 100)
            }
          }

          if (total > 0) {
            const timeDelta = Math.max(currentTimestamp - downloadTracker.lastTimestamp, 1);
            const bytesDelta = Math.max(current - downloadTracker.lastBytesDownloaded, 0);

            if (timeDelta >= 500) {
              const speedMBps = (bytesDelta / timeDelta) * 1000 / (1024 * 1024);
              speed = `${speedMBps.toFixed(2)} MB/s`;
              downloadTracker.lastBytesDownloaded = current;
              downloadTracker.lastTimestamp = currentTimestamp;
            }
          }

          if (assetTotal > 0) {
            remainingBytes = Math.max(assetTotal - assetCount, 0)
            totalBytes = assetTotal
          }

          event.sender.send('download-progress', {
            percentage,
            speed,
            phase: `Descargando ${phaseName.toLowerCase()}...`,
            isDownloading: true,
            downloadFile,
            assetsCompleted: assetCount,
            assetsTotal: assetTotal,
            assetsRemaining: Math.max(assetTotal - assetCount, 0),
            remainingBytes,
            totalBytes
          });
        } catch (err) {
          console.error('Error calculando progreso visual:', err)
        }
      })

      console.log(`[Main Process] Iniciando motor de descarga (MCLC)...`)
      
      await launcher.launch(opts)

    } catch (error) {
      console.error(`[Main Process] Error FATAL al lanzar instancia: ${instance.name}`, error)
      event.sender.send('minecraft-log', `[ERROR] Falló al lanzar: ${error}`)
      
      activeSocialGameSessions.delete(gameSessionId)
      emitLatestSocialGameActivity(event.sender)
      event.sender.send('download-progress', {
          percentage: 0, speed: '', phase: 'Error al iniciar', isDownloading: false
      });
    }
  })

  ipcMain.handle('get-minecraft-versions', async () => {
    const versions = await fetchMinecraftVersions()
    return versions
  })

  ipcMain.handle('get-fabric-loaders', async (_, mcVersion: string) => {
    try {
      const loaders = await fetchFabricLoaders(mcVersion)
      return loaders
    } catch (error) {
      console.error('[IPC] Error en get-fabric-loaders:', error)
      return []
    }
  })

  ipcMain.handle('get-quilt-loaders', async (_, mcVersion: string) => {
    try {
      const loaders = await fetchQuiltLoaders(mcVersion)
      return loaders
    } catch (error) {
      console.error('[IPC] Error en get-quilt-loaders:', error)
      return []
    }
  })

  ipcMain.handle('get-forge-loaders', async (_, mcVersion: string) => {
    try {
      const loaders = await fetchForgeLoaders(mcVersion)
      return loaders
    } catch (error) {
      console.error('[IPC] Error en get-forge-loaders:', error)
      return []
    }
  })

  ipcMain.handle('get-neoforge-loaders', async (_, mcVersion: string) => {
    try {
      const loaders = await fetchNeoForgeLoaders(mcVersion)
      return loaders
    } catch (error) {
      console.error('[IPC] Error en get-neoforge-loaders:', error)
      return []
    }
  })

  ipcMain.handle('delete-instance', async (_, id: string) => {
    try {
      const instanceFolder = resolveInstanceSubdir(id)
      if (!instanceFolder) {
        return await getInstancesFromFile()
      }

      const instances = await getInstancesFromFile()
      const filteredInstances = instances.filter((instance) => instance.id !== id)
      await saveInstancesToFile(filteredInstances)

      fs.rm(instanceFolder, { recursive: true, force: true })
        .then(() => console.log(`[Main Process] Instancia ${id} eliminada del disco.`))
        .catch((error) => console.error(`[Main Process] Error eliminando carpeta de instancia ${id}:`, error))

      console.log(`[Main Process] Instancia ${id} eliminada de la lista.`)
      return filteredInstances
    } catch (error) {
      console.error(`[Main Process] Error al eliminar instancia: ${id}`, error)
      return await getInstancesFromFile()
    }
  })

  ipcMain.handle('clean-instance-logs', async (_, instanceId: string) => {
    try {
      const logsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'logs')
      
      if (!fsSync.existsSync(logsPath)) {
        return { success: true, mbFreed: 0, message: "No hay logs para limpiar." }
      }

      const files = await fs.readdir(logsPath)
      let bytesFreed = 0
      let filesDeleted = 0

      for (const file of files) {
        if (file.endsWith('.log.gz') || file.endsWith('.log')) {
          const filePath = path.join(logsPath, file)
          const stat = await fs.stat(filePath)
          
          await fs.unlink(filePath)
          bytesFreed += stat.size
          filesDeleted++
        }
      }

      const mbFreed = (bytesFreed / (1024 * 1024)).toFixed(2)
      console.log(`[Log Cleaner] Instancia ${instanceId}: ${filesDeleted} archivos borrados (${mbFreed} MB liberados)`)
      
      return { 
        success: true, 
        mbFreed: parseFloat(mbFreed), 
        message: `Se liberaron ${mbFreed} MB (${filesDeleted} archivos borrados)` 
      }
    } catch (error) {
      console.error(`[Log Cleaner] Error al limpiar logs de ${instanceId}:`, error)
      return { success: false, mbFreed: 0, message: "Error al limpiar los logs." }
    }
  })

  ipcMain.handle('get-screenshots', async (_, instanceId: string) => {
    return await getScreenshots(instanceId)
  })

  ipcMain.handle('delete-screenshot', async (_, instanceId: string, fileName: string) => {
    return await deleteScreenshot(instanceId, fileName)
  })

  ipcMain.handle('copy-screenshot-to-clipboard', async (_, instanceId: string, fileName: string) => {
    try {
      const screenshotsDir = resolveInstanceSubdir(instanceId, 'screenshots')
      const safeName = path.basename(String(fileName || ''))
      if (!screenshotsDir || !safeName || safeName !== fileName) {
        return { success: false, message: 'Ruta de captura invalida.' }
      }
      const filePath = path.resolve(screenshotsDir, safeName)
      if (!isPathInsideDir(filePath, screenshotsDir) || !(await pathExists(filePath))) {
        return { success: false, message: 'No se encontro la captura.' }
      }
      const image = nativeImage.createFromPath(filePath)
      if (image.isEmpty()) {
        return { success: false, message: 'No se pudo leer la imagen.' }
      }
      clipboard.writeImage(image)
      return { success: true }
    } catch (error: any) {
      return { success: false, message: error?.message || 'Error al copiar imagen.' }
    }
  })

  const favoriteServersFile = path.join(app.getPath('userData'), 'favorite-servers.json')

  ipcMain.handle('get-favorite-servers', async () => {
    try {
      if (!(await pathExists(favoriteServersFile))) return []
      const raw = await fs.readFile(favoriteServersFile, 'utf-8')
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  })

  ipcMain.handle(
    'save-favorite-servers',
    async (_, servers: Array<{ id: string; name: string; address: string; preferredInstanceId?: string }>) => {
      const safeList = (Array.isArray(servers) ? servers : [])
        .filter((s) => s && typeof s.name === 'string' && typeof s.address === 'string' && s.address.trim())
        .slice(0, 50)
        .map((s) => ({
          id: typeof s.id === 'string' && s.id.trim() ? s.id.trim() : `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: s.name.trim().slice(0, 50),
          address: s.address.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').slice(0, 120),
          preferredInstanceId: typeof s.preferredInstanceId === 'string' ? s.preferredInstanceId : undefined
        }))
      await fs.writeFile(favoriteServersFile, JSON.stringify(safeList, null, 2), 'utf-8')
      void rebuildTrayMenu()
      return safeList
    }
  )

  const encodeMcVarInt = (value: number): Buffer => {
    const bytes: number[] = []
    let v = value >>> 0
    while (true) {
      if ((v & ~0x7f) === 0) {
        bytes.push(v)
        break
      }
      bytes.push((v & 0x7f) | 0x80)
      v >>>= 7
    }
    return Buffer.from(bytes)
  }

  const readMcVarInt = (buf: Buffer, offset: number): { value: number; nextOffset: number } | null => {
    let numRead = 0
    let result = 0
    while (offset + numRead < buf.length && numRead < 5) {
      const read = buf[offset + numRead]
      result |= (read & 0x7f) << (7 * numRead)
      numRead++
      if ((read & 0x80) === 0) {
        return { value: result, nextOffset: offset + numRead }
      }
    }
    return null
  }

  const extractMcDescriptionText = (desc: any): string => {
    if (!desc) return ''
    if (typeof desc === 'string') return desc.replace(/§[0-9a-fk-or]/gi, '').trim()
    let out = typeof desc.text === 'string' ? desc.text : ''
    if (Array.isArray(desc.extra)) {
      for (const part of desc.extra) {
        out += extractMcDescriptionText(part)
      }
    }
    return out.replace(/§[0-9a-fk-or]/gi, '').replace(/\s+/g, ' ').trim()
  }

  const pingMinecraftServerDirect = async (
    rawAddress: string
  ): Promise<{
    online: boolean
    playersOnline: number
    playersMax: number
    motd: string
    version: string
    icon: string | null
    latencyMs: number | null
  } | null> => {
    let host = rawAddress
    let port = 25565
    let explicitPort = false

    const colonIdx = rawAddress.lastIndexOf(':')
    if (colonIdx > 0 && rawAddress.indexOf(':') === colonIdx) {
      const parsedPort = Number(rawAddress.slice(colonIdx + 1))
      if (Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535) {
        host = rawAddress.slice(0, colonIdx)
        port = parsedPort
        explicitPort = true
      }
    }

    let connectHost = host
    let connectPort = port

    if (!explicitPort && !nodeNet.isIP(host)) {
      try {
        const srv = await dns.resolveSrv(`_minecraft._tcp.${host}`)
        if (srv && srv.length > 0 && srv[0].name && srv[0].port) {
          connectHost = srv[0].name.replace(/\.$/, '')
          connectPort = srv[0].port
        }
      } catch {
        // No SRV record, use direct host:25565
      }
    }

    return await new Promise((resolve) => {
      let settled = false
      const finish = (
        result: {
          online: boolean
          playersOnline: number
          playersMax: number
          motd: string
          version: string
          icon: string | null
          latencyMs: number | null
        } | null
      ) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        socket.destroy()
        resolve(result)
      }

      const startTime = Date.now()
      const socket = nodeNet.createConnection({ host: connectHost, port: connectPort })
      const timer = setTimeout(() => finish(null), 4500)

      let chunks: Buffer[] = []
      let totalLen = 0

      socket.on('connect', () => {
        try {
          const hostBuf = Buffer.from(host, 'utf-8')
          const portBuf = Buffer.alloc(2)
          portBuf.writeUInt16BE(connectPort, 0)

          const handshakePayload = Buffer.concat([
            encodeMcVarInt(0x00),
            encodeMcVarInt(767),
            encodeMcVarInt(hostBuf.length),
            hostBuf,
            portBuf,
            encodeMcVarInt(1)
          ])
          const handshakePacket = Buffer.concat([encodeMcVarInt(handshakePayload.length), handshakePayload])
          const statusRequest = Buffer.from([0x01, 0x00])

          socket.write(Buffer.concat([handshakePacket, statusRequest]))
        } catch {
          finish(null)
        }
      })

      socket.on('data', (chunk) => {
        chunks.push(chunk)
        totalLen += chunk.length
        if (totalLen > 512 * 1024) {
          finish(null)
          return
        }

        const buf = Buffer.concat(chunks, totalLen)
        const packetLenInfo = readMcVarInt(buf, 0)
        if (!packetLenInfo) return
        if (buf.length < packetLenInfo.nextOffset + packetLenInfo.value) return

        const packetIdInfo = readMcVarInt(buf, packetLenInfo.nextOffset)
        if (!packetIdInfo || packetIdInfo.value !== 0x00) {
          finish(null)
          return
        }

        const strLenInfo = readMcVarInt(buf, packetIdInfo.nextOffset)
        if (!strLenInfo) return
        const jsonStart = strLenInfo.nextOffset
        const jsonEnd = jsonStart + strLenInfo.value
        if (buf.length < jsonEnd) return

        try {
          const jsonStr = buf.subarray(jsonStart, jsonEnd).toString('utf-8')
          const parsed = JSON.parse(jsonStr) as {
            version?: { name?: string }
            players?: { online?: number; max?: number }
            description?: unknown
            favicon?: string
          }
          const latencyMs = Math.max(1, Date.now() - startTime)
          finish({
            online: true,
            playersOnline: Number(parsed.players?.online || 0),
            playersMax: Number(parsed.players?.max || 0),
            motd: extractMcDescriptionText(parsed.description).slice(0, 140),
            version: typeof parsed.version?.name === 'string'
              ? parsed.version.name.replace(/§[0-9a-fk-or]/gi, '').trim().slice(0, 40)
              : '',
            icon: typeof parsed.favicon === 'string' && parsed.favicon.startsWith('data:image/') ? parsed.favicon : null,
            latencyMs
          })
        } catch {
          finish(null)
        }
      })

      socket.on('error', () => finish(null))
      socket.on('close', () => finish(null))
    })
  }

  ipcMain.handle('ping-minecraft-server', async (_, rawAddress: string) => {
    const cleanAddr = String(rawAddress || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    if (!/^[a-zA-Z0-9._:-]{1,120}$/.test(cleanAddr)) {
      return { online: false, playersOnline: 0, playersMax: 0, motd: '', version: '', icon: null, latencyMs: null }
    }

    // 1. Ping directo TCP en tiempo real (sin cache externa)
    const direct = await pingMinecraftServerDirect(cleanAddr)
    if (direct && direct.online) {
      return direct
    }

    // 2. Respaldo via mcsrvstat si el servidor bloquea SLP directo
    try {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 6000)
      const res = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(cleanAddr)}`, {
        headers: { 'User-Agent': `MangoLauncher/${app.getVersion()}` },
        signal: controller.signal
      })
      clearTimeout(timer)
      if (!res.ok) {
        return { online: false, playersOnline: 0, playersMax: 0, motd: '', version: '', icon: null, latencyMs: null }
      }
      const data = (await res.json()) as {
        online?: boolean
        players?: { online?: number; max?: number }
        motd?: { clean?: string[] }
        version?: string
        icon?: string
      }
      return {
        online: Boolean(data.online),
        playersOnline: Number(data.players?.online || 0),
        playersMax: Number(data.players?.max || 0),
        motd: Array.isArray(data.motd?.clean) ? data.motd.clean.join(' ').trim().slice(0, 140) : '',
        version: typeof data.version === 'string' ? data.version.slice(0, 40) : '',
        icon: typeof data.icon === 'string' && data.icon.startsWith('data:image/') ? data.icon : null,
        latencyMs: null
      }
    } catch {
      return { online: false, playersOnline: 0, playersMax: 0, motd: '', version: '', icon: null, latencyMs: null }
    }
  })

// --- BUSCAR MODS ---
  ipcMain.handle('search-mods', async (_, query: string, mcVersion?: string, loader?: string) => {
    try {
      const facets: string[][] = [["categories:fabric"]]
      const mappedVersion = normalizeModrinthVersion(mcVersion)
      const loaderCategory = normalizeModrinthLoader(loader)

      if (mappedVersion) {
        facets.unshift([`versions:${mappedVersion}`])
      }

      if (loaderCategory) {
        facets.push([`categories:${loaderCategory}`])
      }

      const params = new URLSearchParams({
        query: query || '',
        facets: JSON.stringify(facets),
        limit: '30',
        sort: 'downloads'
      })

      const url = `https://api.modrinth.com/v2/search?${params}`
      const response = await fetch(url)
      if (!response.ok) throw new Error(`Error: ${response.statusText}`)
      const data: ModrinthSearchResult = await response.json()

      const compatibleHits = data.hits.filter((hit) => {
        if (mappedVersion && Array.isArray(hit.versions) && !hit.versions.includes(mappedVersion)) {
          return false
        }
        if (loaderCategory && Array.isArray(hit.categories) && !hit.categories.includes(loaderCategory)) {
          return false
        }
        return true
      })

      return compatibleHits
    } catch (error) {
      console.error('[Modrinth] Error:', error)
      throw error
    }
  })

  ipcMain.handle('search-modpacks', async (_, query: string, mcVersion?: string, loader?: string) => {
    try {
      const facets: string[][] = [['project_type:modpack']]
      const mappedVersion = normalizeModrinthVersion(mcVersion)
      const loaderCategory = normalizeModrinthLoader(loader)

      if (mappedVersion) {
        facets.unshift([`versions:${mappedVersion}`])
      }

      if (loaderCategory) {
        facets.push([`categories:${loaderCategory}`])
      }

      const params = new URLSearchParams({
        query: query || '',
        facets: JSON.stringify(facets),
        limit: '24',
        sort: 'downloads'
      })

      const response = await fetch(`https://api.modrinth.com/v2/search?${params}`)
      if (!response.ok) throw new Error(`Error: ${response.statusText}`)

      const data: ModrinthSearchResult = await response.json()

      return data.hits.filter((hit) => {
        if (mappedVersion && Array.isArray(hit.versions) && !hit.versions.includes(mappedVersion)) {
          return false
        }

        if (loaderCategory && Array.isArray(hit.categories) && !hit.categories.includes(loaderCategory)) {
          return false
        }

        return true
      })
    } catch (error) {
      console.error('[Modrinth Modpacks] Error:', error)
      throw error
    }
  })

  ipcMain.handle('get-modpack-versions', async (_, projectId: string) => {
    try {
      const response = await fetch(`https://api.modrinth.com/v2/project/${projectId}/version`)
      if (!response.ok) throw new Error(`Error: ${response.statusText}`)

      const data = (await response.json()) as ModrinthProjectVersion[]
      return data.map((entry) => ({
        id: entry.id,
        name: entry.name,
        version_number: entry.version_number,
        game_versions: entry.game_versions ?? [],
        loaders: entry.loaders ?? [],
        date_published: entry.date_published,
        files: entry.files ?? []
      }))
    } catch (error) {
      console.error('[Modrinth Modpacks Versions] Error:', error)
      throw error
    }
  })

  ipcMain.handle('install-modpack', async (_, data) => {
    const result = await installModpackFromVersion(data)

    if (createInstanceWin) {
      createInstanceWin.close()
    }

    return result
  })

  ipcMain.handle('open-external-url', async (_, url: string) => {
    if (!isSafeExternalUrl(url)) {
      console.warn('[Security] URL externa bloqueada por protocolo no permitido:', url)
      return false
    }
    await shell.openExternal(url.trim())
    return true
  })

  // --- INSTALAR MOD Y SUS DEPENDENCIAS (RECURSIVO) ---
// --- INSTALAR MOD Y SUS DEPENDENCIAS (RECURSIVO) ---
  ipcMain.handle('install-mod', async (_, projectId: string, instanceId: string, mcVersion: string, loader: string) => {
    try {
      const loaderParam = normalizeModrinthLoader(loader) || 'fabric'
      const modsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'mods')

      await fsSync.promises.mkdir(modsPath, { recursive: true })

      const mappedVersion = normalizeModrinthVersion(mcVersion) || mcVersion

      const processedProjects = new Set<string>()
      const downloadedFiles: string[] = []

      const downloadModWithDeps = async (id: string, isVersionId: boolean = false) => {
        if (processedProjects.has(id)) return

        let versionData: any
        if (isVersionId) {
          const res = await fetch(`https://api.modrinth.com/v2/version/${id}`)
          if (!res.ok) throw new Error(`Failed to fetch version ${id}: ${res.status}`)
          versionData = await res.json()
        } else {
          const params = new URLSearchParams({
            game_versions: JSON.stringify([mappedVersion]),
            loaders: JSON.stringify([loaderParam])
          })
          const url = `https://api.modrinth.com/v2/project/${id}/version?${params}`
          const res = await fetch(url)
          if (!res.ok) throw new Error(`Failed to fetch project ${id}: ${res.status}`)
          const versions = await res.json()
          if (!Array.isArray(versions) || versions.length === 0) {
            throw new Error(`No compatible Modrinth version found for project ${id} with MC ${mappedVersion} and loader ${loaderParam}`)
          }
          versionData = versions[0]
        }

        const projectIdToMark = versionData.project_id || id
        if (!projectIdToMark) throw new Error('No project_id available for downloaded version')
        processedProjects.add(projectIdToMark)

        const files = Array.isArray(versionData.files) ? versionData.files : []
        const validFiles = files.filter((file: any) => typeof file.filename === 'string' && file.filename.toLowerCase().endsWith('.jar'))
        if (validFiles.length === 0) {
          throw new Error(`No valid .jar files available for project ${projectIdToMark}`)
        }

        const primaryFile = validFiles.find((file: any) => file.primary) || validFiles[0]
        if (!primaryFile || !primaryFile.url) {
          throw new Error(`No downloadable primary .jar found for project ${projectIdToMark}`)
        }

        const filePath = path.join(modsPath, primaryFile.filename)
        if (!fsSync.existsSync(filePath)) {
          console.log(`[Modrinth] Descargando: ${primaryFile.filename}...`)
          const fileResponse = await fetch(primaryFile.url)
          if (!fileResponse.ok) {
            throw new Error(`Failed to download ${primaryFile.filename}: ${fileResponse.status}`)
          }

          const fileStream = fsSync.createWriteStream(filePath)
          const body = Readable.fromWeb(fileResponse.body as any)
          body.pipe(fileStream)
          await finished(fileStream)
          downloadedFiles.push(primaryFile.filename)
        }

        if (Array.isArray(versionData.dependencies)) {
          for (const dep of versionData.dependencies) {
            if (dep.dependency_type !== 'required') continue
            if (dep.version_id) {
              await downloadModWithDeps(dep.version_id, true)
            } else if (dep.project_id) {
              await downloadModWithDeps(dep.project_id, false)
            }
          }
        }
      }

      await downloadModWithDeps(projectId, false)

      if (downloadedFiles.length === 0) {
        return {
          success: false,
          message: 'No se descargó ningún archivo válido. Puede que la versión no sea compatible o el mod no tenga un .jar instalable.',
          downloadedFiles: []
        }
      }

      return {
        success: true,
        message: downloadedFiles.length === 1 ? `Mod instalado: ${downloadedFiles[0]}` : `Se instalaron ${downloadedFiles.length} archivos.`,
        downloadedFiles
      }
    } catch (error: any) {
      console.error('[Modrinth] Error instalando mod:', error)
      return { success: false, message: error.message || 'Error desconocido instalando mod.', downloadedFiles: [] }
    }
  })

  // --- GESTIÓN DE MODS INSTALADOS ---
  ipcMain.handle('get-installed-mods', async (_, instanceId: string) => {
    try {
      const modsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'mods')
      if (!fsSync.existsSync(modsPath)) return []
      
      const files = await fs.readdir(modsPath)
      return files
        .filter(file => file.endsWith('.jar') || file.endsWith('.jar.disabled'))
        .map(file => ({
          fileName: file,
          isEnabled: !file.endsWith('.disabled')
        }))
    } catch (error) {
      console.error('[Mods] Error leyendo carpeta de mods:', error)
      return []
    }
  })

  ipcMain.handle(
    'update-instance-mods',
    async (_, instanceId: string, mcVersion: string, loader: string) => {
      try {
        const modsPath = resolveInstanceSubdir(instanceId, 'mods')
        if (!modsPath || !(await pathExists(modsPath))) {
          return {
            success: true,
            updatedCount: 0,
            upToDateCount: 0,
            skippedCount: 0,
            updatedMods: [],
            message: 'No hay mods instalados en esta instancia.'
          }
        }

        const loaderParam = normalizeModrinthLoader(loader)
        if (!loaderParam || loaderParam === 'vanilla') {
          return {
            success: false,
            updatedCount: 0,
            upToDateCount: 0,
            skippedCount: 0,
            updatedMods: [],
            message: 'Las instancias Vanilla no usan mods.'
          }
        }

        const mappedVersion = normalizeModrinthVersion(mcVersion) || mcVersion
        const entries = await fs.readdir(modsPath)
        const jarFiles = entries.filter((f) => f.endsWith('.jar'))
        if (jarFiles.length === 0) {
          return {
            success: true,
            updatedCount: 0,
            upToDateCount: 0,
            skippedCount: 0,
            updatedMods: [],
            message: 'No hay mods activos para actualizar.'
          }
        }

        const hashToFile = new Map<string, string>()
        for (const fileName of jarFiles) {
          const fullPath = path.resolve(modsPath, fileName)
          if (!isPathInsideDir(fullPath, modsPath)) continue
          const buf = await fs.readFile(fullPath)
          const sha1 = createHash('sha1').update(buf).digest('hex').toLowerCase()
          hashToFile.set(sha1, fileName)
        }

        const hashes = Array.from(hashToFile.keys())
        const res = await fetch('https://api.modrinth.com/v2/version_files/update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'MangoLauncher/1.6.0'
          },
          body: JSON.stringify({
            hashes,
            algorithm: 'sha1',
            loaders: [loaderParam],
            game_versions: [mappedVersion]
          })
        })

        if (!res.ok) {
          throw new Error(`Modrinth devolvio HTTP ${res.status}`)
        }

        const latestByHash = (await res.json()) as Record<
          string,
          {
            files?: Array<{
              url?: string
              filename?: string
              primary?: boolean
              hashes?: { sha1?: string; sha512?: string }
            }>
          }
        >

        let updatedCount = 0
        let upToDateCount = 0
        let skippedCount = 0
        const updatedMods: Array<{ oldFile: string; newFile: string }> = []

        for (const [oldHash, oldFileName] of hashToFile.entries()) {
          const versionObj = latestByHash[oldHash]
          if (!versionObj || !Array.isArray(versionObj.files) || versionObj.files.length === 0) {
            skippedCount += 1
            continue
          }

          const primaryFile =
            versionObj.files.find((f) => f.primary && typeof f.filename === 'string' && f.filename.endsWith('.jar')) ||
            versionObj.files.find((f) => typeof f.filename === 'string' && f.filename.endsWith('.jar'))

          if (!primaryFile?.url || !primaryFile?.filename || !isTrustedModpackDownloadUrl(primaryFile.url)) {
            skippedCount += 1
            continue
          }

          const latestSha1 = primaryFile.hashes?.sha1?.toLowerCase()
          if (latestSha1 && latestSha1 === oldHash) {
            upToDateCount += 1
            continue
          }

          const safeNewName = path.basename(primaryFile.filename)
          const newPath = path.resolve(modsPath, safeNewName)
          const oldPath = path.resolve(modsPath, oldFileName)
          if (!isPathInsideDir(newPath, modsPath) || !isPathInsideDir(oldPath, modsPath)) {
            skippedCount += 1
            continue
          }

          await downloadUrlToFile(primaryFile.url, newPath)
          if (safeNewName !== oldFileName && (await pathExists(oldPath))) {
            await fs.unlink(oldPath).catch(() => undefined)
          }

          updatedCount += 1
          updatedMods.push({ oldFile: oldFileName, newFile: safeNewName })
        }

        const message =
          updatedCount > 0
            ? `Se actualizaron ${updatedCount} mod${updatedCount === 1 ? '' : 's'} (${upToDateCount} ya estaban al dia).`
            : `Todos tus mods reconocidos (${upToDateCount}) ya estan en su ultima version.`

        return {
          success: true,
          updatedCount,
          upToDateCount,
          skippedCount,
          updatedMods,
          message
        }
      } catch (error: any) {
        console.error('[Mods] Error actualizando mods:', error)
        return {
          success: false,
          updatedCount: 0,
          upToDateCount: 0,
          skippedCount: 0,
          updatedMods: [],
          message: error?.message || 'No se pudieron buscar actualizaciones de mods.'
        }
      }
    }
  )

  ipcMain.handle('toggle-mod', async (_, instanceId: string, fileName: string) => {
    try {
      const safeInstanceId = path.basename(String(instanceId || ''))
      const safeFileName = path.basename(String(fileName || ''))
      if (!safeInstanceId || !safeFileName || safeFileName !== fileName) {
        return { success: false, message: 'Nombre de archivo invalido.' }
      }

      const modsPath = path.resolve(app.getPath('userData'), 'instances', safeInstanceId, 'mods')
      const oldPath = path.resolve(modsPath, safeFileName)
      const isCurrentlyDisabled = safeFileName.endsWith('.disabled')

      const newFileName = isCurrentlyDisabled
        ? safeFileName.slice(0, -'.disabled'.length)
        : `${safeFileName}.disabled`

      const newPath = path.resolve(modsPath, newFileName)
      if (!isPathInsideDir(oldPath, modsPath) || !isPathInsideDir(newPath, modsPath)) {
        return { success: false, message: 'Ruta de mod fuera del directorio permitido.' }
      }

      await fsSync.promises.rename(oldPath, newPath)
      return { success: true, newFileName }
    } catch (error: any) {
      console.error('[Mods] Error al alternar mod:', error)
      return { success: false, message: error.message }
    }
  })

  ipcMain.handle('delete-mod', async (_, instanceId: string, fileName: string) => {
    try {
      const safeInstanceId = path.basename(String(instanceId || ''))
      const safeFileName = path.basename(String(fileName || ''))
      if (!safeInstanceId || !safeFileName || safeFileName !== fileName) {
        return { success: false, message: 'Nombre de archivo invalido.' }
      }

      const modsPath = path.resolve(app.getPath('userData'), 'instances', safeInstanceId, 'mods')
      const filePath = path.resolve(modsPath, safeFileName)
      if (!isPathInsideDir(filePath, modsPath)) {
        return { success: false, message: 'Ruta de mod fuera del directorio permitido.' }
      }

      await fsSync.promises.unlink(filePath)
      return { success: true }
    } catch (error: any) {
      console.error('[Mods] Error al borrar mod:', error)
      return { success: false, message: error.message }
    }
  })

  // --- IMPORTAR ARCHIVO .MRPACK LOCAL ---
  ipcMain.handle('select-and-import-mrpack', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const dialogResult = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Seleccionar Modpack (.mrpack)',
      properties: ['openFile'],
      filters: [{ name: 'Modrinth Modpack', extensions: ['mrpack', 'zip'] }]
    })

    if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
      return { canceled: true }
    }

    const result = await installModpackFromArchive(dialogResult.filePaths[0])
    return { canceled: false, ...result }
  })

  ipcMain.handle('import-mrpack-file', async (_, filePath: string) => {
    if (!filePath || typeof filePath !== 'string') {
      throw new Error('Ruta de archivo .mrpack invalida.')
    }
    const lower = filePath.toLowerCase()
    if (!lower.endsWith('.mrpack') && !lower.endsWith('.zip')) {
      throw new Error('Solo se admiten archivos .mrpack o .zip de Modrinth/Prism.')
    }
    if (!(await pathExists(filePath))) {
      throw new Error('No se encontro el archivo seleccionado.')
    }
    const result = await installModpackFromArchive(filePath)
    return { canceled: false, ...result }
  })

  // --- SHADERS Y RESOURCE PACKS (MODRINTH) ---
  const getContentFolderName = (contentType: 'shader' | 'resourcepack'): string =>
    contentType === 'shader' ? 'shaderpacks' : 'resourcepacks'

  const installShaderEngineIfNeeded = async (
    instanceId: string,
    mcVersion: string,
    loader?: string
  ): Promise<string | undefined> => {
    const loaderParam = normalizeModrinthLoader(loader)
    if (!loaderParam || loaderParam === 'vanilla') return undefined

    const modsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'mods')
    await fsSync.promises.mkdir(modsPath, { recursive: true })
    const existingMods = await fs.readdir(modsPath).catch(() => [] as string[])
    const hasEngine = existingMods.some((name) => /iris|oculus|optifine/i.test(name) && !name.endsWith('.disabled'))
    if (hasEngine) return undefined

    // Iris (YL57xq9U) soporta Fabric, Quilt y NeoForge; Oculus (G1hIVOrD) soporta Forge.
    const engineProjectId = loaderParam === 'forge' ? 'G1hIVOrD' : 'YL57xq9U'
    const engineLabel = loaderParam === 'forge' ? 'Oculus' : 'Iris'
    const mappedVersion = normalizeModrinthVersion(mcVersion) || mcVersion

    try {
      const processed = new Set<string>()
      const downloadDep = async (id: string, isVersionId: boolean): Promise<boolean> => {
        if (processed.has(id)) return false
        let versionData: any
        if (isVersionId) {
          const res = await fetch(`https://api.modrinth.com/v2/version/${id}`)
          if (!res.ok) return false
          versionData = await res.json()
        } else {
          const params = new URLSearchParams({
            game_versions: JSON.stringify([mappedVersion]),
            loaders: JSON.stringify([loaderParam])
          })
          const res = await fetch(`https://api.modrinth.com/v2/project/${id}/version?${params}`)
          if (!res.ok) return false
          const versions = await res.json()
          if (!Array.isArray(versions) || versions.length === 0) return false
          versionData = versions[0]
        }

        processed.add(versionData.project_id || id)
        const files = Array.isArray(versionData.files) ? versionData.files : []
        const jarFiles = files.filter((f: any) => typeof f.filename === 'string' && f.filename.toLowerCase().endsWith('.jar'))
        const primary = jarFiles.find((f: any) => f.primary) || jarFiles[0]
        if (!primary?.url) return false

        const targetPath = path.join(modsPath, path.basename(primary.filename))
        if (!fsSync.existsSync(targetPath)) {
          await downloadUrlToFile(primary.url, targetPath)
        }

        if (Array.isArray(versionData.dependencies)) {
          for (const dep of versionData.dependencies) {
            if (dep.dependency_type !== 'required') continue
            if (dep.version_id) {
              await downloadDep(dep.version_id, true)
            } else if (dep.project_id) {
              await downloadDep(dep.project_id, false)
            }
          }
        }
        return true
      }

      const installed = await downloadDep(engineProjectId, false)
      return installed ? engineLabel : undefined
    } catch (error) {
      console.warn(`[Shaders] No se pudo auto-instalar ${engineLabel}:`, error)
      return undefined
    }
  }

  ipcMain.handle(
    'search-modrinth-content',
    async (_, query: string, contentType: 'shader' | 'resourcepack', mcVersion?: string) => {
      try {
        const facets: string[][] = [[`project_type:${contentType}`]]
        const mappedVersion = normalizeModrinthVersion(mcVersion)
        if (mappedVersion) {
          facets.push([`versions:${mappedVersion}`])
        }

        const params = new URLSearchParams({
          query: query || '',
          facets: JSON.stringify(facets),
          limit: '30',
          sort: 'downloads'
        })

        const response = await fetch(`https://api.modrinth.com/v2/search?${params}`)
        if (!response.ok) throw new Error(`Error: ${response.statusText}`)
        const data: ModrinthSearchResult = await response.json()
        return data.hits
      } catch (error) {
        console.error(`[Modrinth ${contentType}] Error:`, error)
        throw error
      }
    }
  )

  ipcMain.handle(
    'install-modrinth-content',
    async (
      _,
      projectId: string,
      instanceId: string,
      contentType: 'shader' | 'resourcepack',
      mcVersion: string,
      loader?: string
    ) => {
      try {
        const folderName = getContentFolderName(contentType)
        const targetDir = path.join(app.getPath('userData'), 'instances', instanceId, folderName)
        await fsSync.promises.mkdir(targetDir, { recursive: true })

        const mappedVersion = normalizeModrinthVersion(mcVersion) || mcVersion
        const versionParams = new URLSearchParams({
          game_versions: JSON.stringify([mappedVersion])
        })

        let response = await fetch(`https://api.modrinth.com/v2/project/${projectId}/version?${versionParams}`)
        let versions = response.ok ? ((await response.json()) as any[]) : []

        // Algunos shaders/resourcepacks funcionan en multiples versiones aunque no listen la ultima exacta.
        if (!Array.isArray(versions) || versions.length === 0) {
          response = await fetch(`https://api.modrinth.com/v2/project/${projectId}/version`)
          if (!response.ok) throw new Error(`No se pudieron obtener versiones (${response.status})`)
          versions = (await response.json()) as any[]
        }

        if (!Array.isArray(versions) || versions.length === 0) {
          throw new Error('No se encontro ninguna version descargable en Modrinth.')
        }

        const versionData = versions[0]
        const files = Array.isArray(versionData.files) ? versionData.files : []
        const primaryFile = files.find((f: any) => f.primary) || files[0]
        if (!primaryFile?.url || !primaryFile?.filename) {
          throw new Error('No se encontro un archivo descargable valido.')
        }

        const safeName = path.basename(primaryFile.filename)
        const destPath = path.join(targetDir, safeName)
        await downloadUrlToFile(primaryFile.url, destPath)

        let shaderEngineInstalled: string | undefined
        if (contentType === 'shader') {
          shaderEngineInstalled = await installShaderEngineIfNeeded(instanceId, mcVersion, loader)
        }

        const label = contentType === 'shader' ? 'Shader' : 'Resource Pack'
        return {
          success: true,
          fileName: safeName,
          shaderEngineInstalled,
          message: shaderEngineInstalled
            ? `${label} instalado: ${safeName} (+ ${shaderEngineInstalled} instalado automaticamente)`
            : `${label} instalado: ${safeName}`
        }
      } catch (error: any) {
        console.error(`[Modrinth ${contentType}] Error instalando:`, error)
        return { success: false, message: error.message || 'Error al instalar contenido.' }
      }
    }
  )

  ipcMain.handle('get-installed-content', async (_, instanceId: string, contentType: 'shader' | 'resourcepack') => {
    try {
      const folderName = getContentFolderName(contentType)
      const targetDir = path.join(app.getPath('userData'), 'instances', instanceId, folderName)
      if (!fsSync.existsSync(targetDir)) return []

      const files = await fs.readdir(targetDir)
      return files
        .filter((file) => {
          const lower = file.toLowerCase()
          return lower.endsWith('.zip') || lower.endsWith('.zip.disabled')
        })
        .map((file) => ({
          fileName: file,
          isEnabled: !file.endsWith('.disabled')
        }))
    } catch (error) {
      console.error(`[Content ${contentType}] Error leyendo carpeta:`, error)
      return []
    }
  })

  ipcMain.handle(
    'toggle-content',
    async (_, instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => {
      try {
        const folderName = getContentFolderName(contentType)
        const targetDir = resolveInstanceSubdir(instanceId, folderName)
        const safeName = path.basename(String(fileName || ''))
        if (!targetDir || !safeName || safeName !== fileName) {
          return { success: false, message: 'Ruta o nombre de archivo invalido.' }
        }
        const oldPath = path.resolve(targetDir, safeName)
        const isDisabled = safeName.endsWith('.disabled')
        const newFileName = isDisabled ? safeName.replace(/\.disabled$/, '') : `${safeName}.disabled`
        const newPath = path.resolve(targetDir, newFileName)
        if (!isPathInsideDir(oldPath, targetDir) || !isPathInsideDir(newPath, targetDir)) {
          return { success: false, message: 'Archivo fuera del directorio permitido.' }
        }
        await fsSync.promises.rename(oldPath, newPath)
        return { success: true, newFileName }
      } catch (error: any) {
        return { success: false, message: error.message }
      }
    }
  )

  ipcMain.handle(
    'delete-content',
    async (_, instanceId: string, contentType: 'shader' | 'resourcepack', fileName: string) => {
      try {
        const folderName = getContentFolderName(contentType)
        const targetDir = resolveInstanceSubdir(instanceId, folderName)
        const safeName = path.basename(String(fileName || ''))
        if (!targetDir || !safeName || safeName !== fileName) {
          return { success: false, message: 'Ruta o nombre de archivo invalido.' }
        }
        const filePath = path.resolve(targetDir, safeName)
        if (!isPathInsideDir(filePath, targetDir)) {
          return { success: false, message: 'Archivo fuera del directorio permitido.' }
        }
        await fsSync.promises.unlink(filePath)
        return { success: true }
      } catch (error: any) {
        return { success: false, message: error.message }
      }
    }
  )

  ipcMain.on('open-content-folder', (_, instanceId: string, contentType: 'shader' | 'resourcepack') => {
    const folderName = getContentFolderName(contentType)
    const targetPath = resolveInstanceSubdir(instanceId, folderName)
    if (!targetPath) return
    if (!fsSync.existsSync(targetPath)) {
      fsSync.mkdirSync(targetPath, { recursive: true })
    }
    void shell.openPath(targetPath)
  })

  // --- GESTOR DE SKINS 3D ---
  interface SavedSkinRecord {
    id: string
    name: string
    variant: 'classic' | 'slim'
    fileName: string
    createdAt: number
  }

  const skinsDir = path.join(app.getPath('userData'), 'skins')
  const skinsMetaFile = path.join(skinsDir, 'skins.json')

  const readSavedSkinsMeta = async (): Promise<SavedSkinRecord[]> => {
    try {
      if (!fsSync.existsSync(skinsMetaFile)) return []
      const raw = await fs.readFile(skinsMetaFile, 'utf-8')
      const parsed = JSON.parse(raw)
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const writeSavedSkinsMeta = async (records: SavedSkinRecord[]): Promise<void> => {
    await fs.mkdir(skinsDir, { recursive: true })
    await fs.writeFile(skinsMetaFile, JSON.stringify(records, null, 2), 'utf-8')
  }

  const hydrateSavedSkins = async (records: SavedSkinRecord[]) => {
    const hydrated: Array<{
      id: string
      name: string
      variant: 'classic' | 'slim'
      dataUrl: string
      createdAt: number
    }> = []

    for (const rec of records) {
      const pngPath = path.join(skinsDir, path.basename(rec.fileName))
      if (!fsSync.existsSync(pngPath)) continue
      try {
        const buf = await fs.readFile(pngPath)
        hydrated.push({
          id: rec.id,
          name: rec.name,
          variant: rec.variant === 'slim' ? 'slim' : 'classic',
          dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
          createdAt: rec.createdAt
        })
      } catch {
        // Ignore unreadable skin file
      }
    }
    return hydrated
  }

  ipcMain.handle('get-saved-skins', async () => {
    const records = await readSavedSkinsMeta()
    return await hydrateSavedSkins(records)
  })

  ipcMain.handle('import-skin-file', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    const dialogResult = await dialog.showOpenDialog(win ?? undefined!, {
      title: 'Seleccionar Skin de Minecraft (.png)',
      properties: ['openFile'],
      filters: [{ name: 'Skin PNG', extensions: ['png'] }]
    })

    if (dialogResult.canceled || dialogResult.filePaths.length === 0) {
      return { canceled: true }
    }

    const sourcePath = dialogResult.filePaths[0]
    const buffer = await fs.readFile(sourcePath)
    if (buffer.byteLength < 64 || buffer.byteLength > 1024 * 1024) {
      throw new Error('El archivo PNG debe pesar menos de 1 MB.')
    }
    // Verificar firma PNG (89 50 4E 47)
    if (buffer[0] !== 0x89 || buffer[1] !== 0x50 || buffer[2] !== 0x4e || buffer[3] !== 0x47) {
      throw new Error('El archivo seleccionado no es un PNG valido.')
    }

    await fs.mkdir(skinsDir, { recursive: true })
    const id = `skin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const fileName = `${id}.png`
    await fs.writeFile(path.join(skinsDir, fileName), buffer)

    const baseName = path.basename(sourcePath, path.extname(sourcePath)).slice(0, 40) || 'Mi Skin'
    const records = await readSavedSkinsMeta()
    const nextRecord: SavedSkinRecord = {
      id,
      name: baseName,
      variant: 'classic',
      fileName,
      createdAt: Date.now()
    }
    const updated = [nextRecord, ...records]
    await writeSavedSkinsMeta(updated)

    return {
      canceled: false,
      skinId: id,
      skins: await hydrateSavedSkins(updated)
    }
  })

  ipcMain.handle('import-skin-by-username', async (_, rawUsername: string) => {
    const username = typeof rawUsername === 'string' ? rawUsername.trim() : ''
    if (!/^[a-zA-Z0-9_]{3,16}$/.test(username)) {
      throw new Error('Ingresa un username de Minecraft valido (3 a 16 caracteres).')
    }

    const res = await fetch(`https://mc-heads.net/skin/${encodeURIComponent(username)}`)
    if (!res.ok) {
      throw new Error(`No se pudo descargar la skin de ${username} (${res.status}).`)
    }

    const buffer = Buffer.from(await res.arrayBuffer())
    if (buffer.byteLength < 64 || buffer[0] !== 0x89 || buffer[1] !== 0x50) {
      throw new Error(`No se encontro una skin PNG valida para ${username}.`)
    }

    await fs.mkdir(skinsDir, { recursive: true })
    const id = `skin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const fileName = `${id}.png`
    await fs.writeFile(path.join(skinsDir, fileName), buffer)

    const records = await readSavedSkinsMeta()
    const nextRecord: SavedSkinRecord = {
      id,
      name: username,
      variant: 'classic',
      fileName,
      createdAt: Date.now()
    }
    const updated = [nextRecord, ...records]
    await writeSavedSkinsMeta(updated)

    return {
      skinId: id,
      skins: await hydrateSavedSkins(updated)
    }
  })

  ipcMain.handle('update-skin-variant', async (_, skinId: string, variant: 'classic' | 'slim') => {
    const records = await readSavedSkinsMeta()
    const updated = records.map((rec) =>
      rec.id === skinId ? { ...rec, variant: variant === 'slim' ? ('slim' as const) : ('classic' as const) } : rec
    )
    await writeSavedSkinsMeta(updated)
    return await hydrateSavedSkins(updated)
  })

  ipcMain.handle('delete-saved-skin', async (_, skinId: string) => {
    const records = await readSavedSkinsMeta()
    const target = records.find((rec) => rec.id === skinId)
    const updated = records.filter((rec) => rec.id !== skinId)
    await writeSavedSkinsMeta(updated)
    if (target) {
      await fs.unlink(path.join(skinsDir, path.basename(target.fileName))).catch(() => undefined)
    }
    return await hydrateSavedSkins(updated)
  })

  const capeDataUrlCache = new Map<string, string>()

  ipcMain.handle('get-active-minecraft-skin', async () => {
    const authData = await getAuthData()
    const refreshed = await refreshSelectedMicrosoftAccount(authData)
    if (refreshed.changed) {
      await saveAuthData(refreshed.data)
    }
    const account = refreshed.data.accounts.find((a) => a.uuid === refreshed.data.selectedId)
    if (!account) {
      return { hasAccount: false, isMicrosoft: false, username: null, skinUrl: null, variant: 'classic' as const }
    }

    let remoteSkinUrl: string | null = null
    let variant: 'classic' | 'slim' = 'classic'
    let sessionExpired = false
    const capes: Array<{
      id: string
      alias: string
      state: 'ACTIVE' | 'INACTIVE'
      url: string
      dataUrl: string | null
    }> = []

    if (account.type === 'microsoft' && account.access_token) {
      try {
        const profileRes = await fetch('https://api.minecraftservices.com/minecraft/profile', {
          headers: { Authorization: `Bearer ${account.access_token}` }
        })
        if (profileRes.status === 401) {
          sessionExpired = true
        } else if (profileRes.ok) {
          const profile = (await profileRes.json()) as {
            skins?: Array<{ state?: string; url?: string; variant?: string }>
            capes?: Array<{ id?: string; state?: string; url?: string; alias?: string }>
          }
          const activeSkin = profile.skins?.find((s) => s.state === 'ACTIVE') || profile.skins?.[0]
          if (activeSkin?.url) {
            remoteSkinUrl = activeSkin.url.replace(/^http:\/\//i, 'https://')
            variant = activeSkin.variant?.toLowerCase() === 'slim' ? 'slim' : 'classic'
          }
          if (Array.isArray(profile.capes)) {
            const validCapes = profile.capes.filter((c) => Boolean(c?.id && c?.url))
            const resolvedCapes = await Promise.all(
              validCapes.map(async (cape) => {
                const httpsUrl = cape.url!.replace(/^http:\/\//i, 'https://')
                let capeDataUrl: string | null = capeDataUrlCache.get(httpsUrl) ?? null
                if (!capeDataUrl) {
                  try {
                    const cRes = await fetch(httpsUrl)
                    if (cRes.ok) {
                      const cBuf = Buffer.from(await cRes.arrayBuffer())
                      if (cBuf.byteLength >= 32) {
                        capeDataUrl = `data:image/png;base64,${cBuf.toString('base64')}`
                        capeDataUrlCache.set(httpsUrl, capeDataUrl)
                      }
                    }
                  } catch {
                    // Keep null dataUrl fallback
                  }
                }
                return {
                  id: cape.id!,
                  alias: cape.alias || 'Capa Oficial',
                  state: cape.state === 'ACTIVE' ? ('ACTIVE' as const) : ('INACTIVE' as const),
                  url: httpsUrl,
                  dataUrl: capeDataUrl
                }
              })
            )
            capes.push(...resolvedCapes)
          }
        }
      } catch (err) {
        console.warn('[Skins] Error consultando perfil de Mojang:', err)
      }
    }

    const candidateUrls = [
      ...(remoteSkinUrl ? [remoteSkinUrl] : []),
      `https://mc-heads.net/skin/${encodeURIComponent(account.username)}`
    ]

    let skinBuffer: Buffer | null = null
    for (const url of candidateUrls) {
      try {
        const res = await fetch(url)
        if (!res.ok) continue
        const buf = Buffer.from(await res.arrayBuffer())
        if (buf.byteLength >= 64 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
          skinBuffer = buf
          break
        }
      } catch {
        // Try next candidate
      }
    }

    let skinDataUrl: string | null = null
    let savedSkins: Array<{
      id: string
      name: string
      variant: 'classic' | 'slim'
      dataUrl: string
      createdAt: number
    }> | undefined

    if (skinBuffer) {
      skinDataUrl = `data:image/png;base64,${skinBuffer.toString('base64')}`

      // Guardar automaticamente en la biblioteca local si aun no existe una skin con el mismo SHA-1
      try {
        const newHash = createHash('sha1').update(skinBuffer).digest('hex')
        const records = await readSavedSkinsMeta()
        let alreadySaved = false

        for (const rec of records) {
          const existingPath = path.join(skinsDir, path.basename(rec.fileName))
          if (!fsSync.existsSync(existingPath)) continue
          try {
            const existingBuf = await fs.readFile(existingPath)
            if (createHash('sha1').update(existingBuf).digest('hex') === newHash) {
              alreadySaved = true
              break
            }
          } catch {
            // Ignore unreadable file
          }
        }

        if (!alreadySaved) {
          await fs.mkdir(skinsDir, { recursive: true })
          const id = `skin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
          const fileName = `${id}.png`
          await fs.writeFile(path.join(skinsDir, fileName), skinBuffer)
          const updated: SavedSkinRecord[] = [
            {
              id,
              name: `${account.username} (Actual)`,
              variant,
              fileName,
              createdAt: Date.now()
            },
            ...records
          ]
          await writeSavedSkinsMeta(updated)
          savedSkins = await hydrateSavedSkins(updated)
        } else {
          savedSkins = await hydrateSavedSkins(records)
        }
      } catch (err) {
        console.warn('[Skins] No se pudo auto-guardar la skin actual:', err)
      }
    }

    return {
      hasAccount: true,
      isMicrosoft: account.type === 'microsoft',
      username: account.username,
      skinUrl: skinDataUrl,
      variant,
      capes,
      sessionExpired,
      skins: savedSkins
    }
  })

  ipcMain.handle('set-minecraft-cape', async (_, capeId: string | null) => {
    try {
      const authData = await getAuthData()
      const refreshed = await refreshSelectedMicrosoftAccount(authData)
      if (refreshed.changed) {
        await saveAuthData(refreshed.data)
      }

      const account = refreshed.data.accounts.find((a) => a.uuid === refreshed.data.selectedId)
      if (!account || account.type !== 'microsoft' || !account.access_token) {
        return {
          success: false,
          message: 'Necesitas una cuenta Microsoft (Premium) activa para cambiar tu capa.'
        }
      }

      if (!capeId) {
        const res = await fetch('https://api.minecraftservices.com/minecraft/profile/capes/active', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${account.access_token}` }
        })
        if (!res.ok) {
          return { success: false, message: `Mojang rechazo quitar la capa (HTTP ${res.status}).` }
        }
        return { success: true, message: 'Capa ocultada correctamente en tu cuenta Microsoft.' }
      }

      const res = await fetch('https://api.minecraftservices.com/minecraft/profile/capes/active', {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${account.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ capeId })
      })

      if (!res.ok) {
        return { success: false, message: `Mojang rechazo el cambio de capa (HTTP ${res.status}).` }
      }

      return { success: true, message: 'Capa actualizada en tu cuenta Microsoft.' }
    } catch (error: any) {
      return { success: false, message: error?.message || 'Error al cambiar la capa.' }
    }
  })

  ipcMain.handle('apply-minecraft-skin', async (_, skinId: string, overrideVariant?: 'classic' | 'slim') => {
    try {
      const authData = await getAuthData()
      const refreshed = await refreshSelectedMicrosoftAccount(authData)
      if (refreshed.changed) {
        await saveAuthData(refreshed.data)
      }

      const account = refreshed.data.accounts.find((a) => a.uuid === refreshed.data.selectedId)
      if (!account || account.type !== 'microsoft' || !account.access_token) {
        return {
          success: false,
          message: 'Necesitas tener una cuenta Microsoft (premium) activa para cambiar tu skin oficial.'
        }
      }

      const records = await readSavedSkinsMeta()
      const target = records.find((rec) => rec.id === skinId)
      if (!target) {
        return { success: false, message: 'No se encontro la skin seleccionada.' }
      }

      const pngPath = path.join(skinsDir, path.basename(target.fileName))
      const buffer = await fs.readFile(pngPath)
      const variant = overrideVariant || target.variant || 'classic'

      const form = new FormData()
      form.append('variant', variant)
      form.append('file', new Blob([new Uint8Array(buffer)], { type: 'image/png' }), 'skin.png')

      const response = await fetch('https://api.minecraftservices.com/minecraft/profile/skins', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${account.access_token}`
        },
        body: form
      })

      if (!response.ok) {
        const text = await response.text().catch(() => '')
        return {
          success: false,
          message: `Mojang rechazo el cambio de skin (${response.status}). ${text.slice(0, 120)}`
        }
      }

      return {
        success: true,
        message: `Skin "${target.name}" aplicada a tu cuenta ${account.username}.`
      }
    } catch (error: any) {
      return {
        success: false,
        message: error?.message || 'Error al aplicar la skin en Minecraft.'
      }
    }
  })

  // --- COMPARTIR INSTANCIAS / MODPACKS POR CHAT (1 CLIC) ---
  ipcMain.handle('export-instance-share-manifest', async (_, instanceId: string) => {
    const instances = await getInstancesFromFile()
    const instance = instances.find((item) => item.id === instanceId)
    if (!instance) {
      throw new Error('No se encontro la instancia seleccionada.')
    }

    const modsDir = path.join(app.getPath('userData'), 'instances', instance.id, 'mods')
    const resolvedMods: Array<{ projectId: string; versionId?: string; fileName: string }> = []
    let unresolvedCount = 0

    if (fsSync.existsSync(modsDir)) {
      const files = (await fs.readdir(modsDir)).filter((f) => f.toLowerCase().endsWith('.jar'))
      const hashToFile = new Map<string, string>()

      for (const fileName of files) {
        try {
          const buf = await fs.readFile(path.join(modsDir, fileName))
          const sha1 = createHash('sha1').update(buf).digest('hex')
          hashToFile.set(sha1, fileName)
        } catch {
          unresolvedCount += 1
        }
      }

      const hashes = Array.from(hashToFile.keys())
      if (hashes.length > 0) {
        const res = await fetch('https://api.modrinth.com/v2/version_files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hashes, algorithm: 'sha1' })
        })

        if (res.ok) {
          const matched = (await res.json()) as Record<string, { id?: string; project_id?: string }>
          const seenProjects = new Set<string>()
          for (const [hash, fileName] of hashToFile.entries()) {
            const hit = matched[hash]
            if (hit?.project_id && !seenProjects.has(hit.project_id)) {
              seenProjects.add(hit.project_id)
              resolvedMods.push({
                projectId: hit.project_id,
                versionId: hit.id,
                fileName
              })
            } else if (!hit?.project_id) {
              unresolvedCount += 1
            }
          }
        } else {
          unresolvedCount += hashes.length
        }
      }
    }

    return {
      name: instance.name,
      version: instance.version,
      loader: instance.loader || 'Vanilla',
      loaderVersion: instance.loaderVersion,
      mods: resolvedMods,
      unresolvedCount
    }
  })

  ipcMain.handle(
    'install-shared-instance',
    async (
      _,
      manifest: {
        name: string
        version: string
        loader: string
        loaderVersion?: string
        mods?: Array<{ projectId: string; versionId?: string; fileName?: string }>
      }
    ) => {
      let createdId: string | null = null
      try {
        const name = (manifest?.name || 'Instancia Compartida').trim().slice(0, 60)
        const version = (manifest?.version || '').trim()
        const loader = (manifest?.loader || 'Vanilla').trim()
        if (!version) {
          throw new Error('La instancia compartida no tiene una version de Minecraft valida.')
        }

        const created = await createInstanceRecord({
          name,
          version,
          loader,
          loaderVersion: manifest.loaderVersion,
          icon: '📦'
        })
        createdId = created.newInstance.id

        const modsDir = path.join(app.getPath('userData'), 'instances', createdId, 'mods')
        const mods = Array.isArray(manifest.mods) ? manifest.mods : []
        let installedMods = 0

        if (mods.length > 0 && loader.toLowerCase() !== 'vanilla') {
          await fs.mkdir(modsDir, { recursive: true })
          const mappedVersion = normalizeModrinthVersion(version) || version
          const loaderParam = normalizeModrinthLoader(loader) || 'fabric'

          for (const mod of mods) {
            try {
              let versionData: any = null
              if (mod.versionId) {
                const res = await fetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(mod.versionId)}`)
                if (res.ok) versionData = await res.json()
              }
              if (!versionData && mod.projectId) {
                const params = new URLSearchParams({
                  game_versions: JSON.stringify([mappedVersion]),
                  loaders: JSON.stringify([loaderParam])
                })
                const res = await fetch(
                  `https://api.modrinth.com/v2/project/${encodeURIComponent(mod.projectId)}/version?${params}`
                )
                if (res.ok) {
                  const list = (await res.json()) as any[]
                  if (Array.isArray(list) && list.length > 0) versionData = list[0]
                }
              }
              const files = Array.isArray(versionData?.files) ? versionData.files : []
              const jar =
                files.find((f: any) => f.primary && typeof f.filename === 'string' && f.filename.endsWith('.jar')) ||
                files.find((f: any) => typeof f.filename === 'string' && f.filename.endsWith('.jar'))
              if (jar?.url && jar?.filename) {
                const dest = path.join(modsDir, path.basename(jar.filename))
                if (!fsSync.existsSync(dest)) {
                  await downloadUrlToFile(jar.url, dest)
                }
                installedMods += 1
              }
            } catch (modErr) {
              console.warn(`[SharedInstance] No se pudo descargar mod ${mod.projectId}:`, modErr)
            }
          }
        }

        return {
          success: true,
          instanceId: createdId,
          instanceName: created.newInstance.name,
          installedMods,
          message:
            mods.length > 0
              ? `Instancia "${created.newInstance.name}" creada con ${installedMods}/${mods.length} mods.`
              : `Instancia "${created.newInstance.name}" (${loader} ${version}) creada.`
        }
      } catch (error: any) {
        if (createdId) {
          await removeInstanceRecord(createdId).catch(() => undefined)
        }
        return {
          success: false,
          message: error?.message || 'No se pudo instalar la instancia compartida.'
        }
      }
    }
  )

  ipcMain.on('open-screenshots-folder', (_, instanceId: string) => {
    let targetPath: string;

  // Si el ID es 'root' o 'root_folder', abrimos la raíz del launcher
  if (instanceId === 'root' || instanceId === 'root_folder') {
    targetPath = app.getPath('userData'); // Esto es AppData\Roaming\mangolauncher
  } else {
    // Si es una instancia normal, abrimos sus capturas
    targetPath = path.join(app.getPath('userData'), 'instances', instanceId, 'screenshots');
  }
  
  // Crear la carpeta si no existe (por si las moscas)
  if (!fsSync.existsSync(targetPath)) {
    fsSync.mkdirSync(targetPath, { recursive: true });
  }
  
  shell.openPath(targetPath).catch(err => {
    console.error('[Explorer] Error al abrir carpeta:', err);
  });
})

  // --- LISTENER PARA ABRIR LA CARPETA RAÍZ DE DATOS DEL LAUNCHER ---
  ipcMain.on('open-data-folder', () => {
    shell.openPath(app.getPath('userData')).catch(err => console.error(err));
  })

  createWindow()
  initSystemTray()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  isQuittingApp = true
  if (appTray && !appTray.isDestroyed()) {
    appTray.destroy()
    appTray = null
  }
})

ipcMain.on('open-mods-folder', (_, instanceId: string) => {
    const modsPath = path.join(app.getPath('userData'), 'instances', instanceId, 'mods');
    
    // Si la carpeta no existe (instancia nueva), la creamos para que no de error
    if (!fsSync.existsSync(modsPath)) {
      fsSync.mkdirSync(modsPath, { recursive: true });
    }
    
    shell.openPath(modsPath).catch(err => {
      console.error('[Explorer] Error al abrir carpeta de mods:', err);
    });
  });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

