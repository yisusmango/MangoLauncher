import { useEffect, useMemo, useState } from 'react'
import Sidebar from './components/layout/Sidebar'
import InstancesView from './components/views/InstancesView'
import FriendsView from './components/views/FriendsView'
import SettingsView from './components/views/SettingsView'
import UpdatesView from './components/views/UpdatesView'
import GalleryView from './components/views/GalleryView'
import SkinsView from './components/views/SkinsView'
import ServersView from './components/views/ServersView'
import UpdateToast from './components/layout/UpdateToast'
import LogConsole from './components/layout/LogConsole'
import SocialNotificationToast, {
  type SocialToastItem
} from './components/layout/SocialNotificationToast'
import CreateInstanceWindow from './components/views/CreateInstanceWindow'
import ModsManagerWindow from './components/views/ModsManagerWindow'
import { playSocialSound, primeSocialSounds, setSocialSoundConfig } from './utils/socialSounds'

type ViewType = 'instances' | 'servers' | 'skins' | 'settings' | 'updates' | 'gallery'
type ThemePreference = 'warm' | 'dark' | 'light' | 'emerald' | 'end' | 'diamond' | 'nether' | 'auto'
type ResolvedTheme = Exclude<ThemePreference, 'auto'>

interface SocialPresenceContext {
  status: 'online' | 'in_game'
  launcherState: string
  instanceId?: string | null
  currentInstance: string | null
  mcVersion: string | null
  loader: string | null
  serverAddress: string | null
  lanPort?: number | null
}

interface SocialGameActivity {
  state: 'playing' | 'launcher'
  instanceId?: string
  instanceName?: string
  version?: string
  loader?: string
  serverAddress?: string | null
  lanPort?: number | null
}

interface SocialStats {
  onlineUsers: number
  launcherUsers?: number
  playingUsers?: number
}

interface AppState {
  downloadProgress: number
  downloadSpeed: string
  downloadPhase: string
  downloadFile: string
  downloadRemaining: string
  assetsCompleted: number
  assetsTotal: number
  assetsRemaining: number
  isDownloading: boolean
}

function normalizeThemePreference(theme?: string): ThemePreference {
  switch (theme) {
    case 'warm':
    case 'dark':
    case 'light':
    case 'emerald':
    case 'end':
    case 'diamond':
    case 'nether':
    case 'auto':
      return theme
    case 'calor':
      return 'warm'
    default:
      return 'warm'
  }
}

function resolveThemePreference(theme: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (theme === 'auto') {
    return prefersDark ? 'warm' : 'light'
  }

  return theme
}

function App(): React.JSX.Element {
  const [secondaryRoute, setSecondaryRoute] = useState<'create-instance' | 'mods-manager' | null>(null)
  const [currentView, setCurrentView] = useState<ViewType>('instances')
  const [isFriendsOpen, setIsFriendsOpen] = useState(false)
  const [themePreference, setThemePreference] = useState<ThemePreference>('warm')
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('warm')
  const [logs, setLogs] = useState<string[]>([])
  const [isConsoleOpen, setIsConsoleOpen] = useState(false)
  const [crashReport, setCrashReport] = useState<{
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
  } | null>(null)
  const [crashActionFeedback, setCrashActionFeedback] = useState<string | null>(null)
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [isUpdateReady, setIsUpdateReady] = useState(false)
  const [showUpdateToast, setShowUpdateToast] = useState(false)
  const [socialToasts, setSocialToasts] = useState<SocialToastItem[]>([])
  const [socialStats, setSocialStats] = useState<SocialStats | null>(null)
  const [adminDailyStats, setAdminDailyStats] = useState<{
    uniqueUsers: number
    peakOnline: number
    adminUrl: string
  } | null>(null)
  const [socialBadgeCount, setSocialBadgeCount] = useState(0)
  const [isLauncherIdle, setIsLauncherIdle] = useState(false)
  const [socialGameActivity, setSocialGameActivity] = useState<SocialGameActivity | null>(null)
  const [appState, setAppState] = useState<AppState>({
    downloadProgress: 0,
    downloadSpeed: '0.00 MB/s',
    downloadPhase: '',
    downloadFile: '',
    downloadRemaining: '',
    assetsCompleted: 0,
    assetsTotal: 0,
    assetsRemaining: 0,
    isDownloading: false
  })

  useEffect(() => {
    const handleShareScreenshot = () => setIsFriendsOpen(true)
    window.addEventListener('mango-share-screenshot', handleShareScreenshot)
    return () => window.removeEventListener('mango-share-screenshot', handleShareScreenshot)
  }, [])

  const updateDiscordForRoute = (route: ViewType | 'friends'): void => {
    const statusMap: Record<ViewType | 'friends', string> = {
      instances: 'Gestionando Instancias',
      servers: 'Explorando Servidores',
      skins: 'Editando Skins 3D',
      friends: 'Viendo a sus Amigos',
      settings: 'Configurando el Motor',
      updates: 'Viendo Notas de Versión',
      gallery: 'Viendo sus Capturas'
    }

    if (typeof window !== 'undefined' && window.api && window.api.updateDiscordStatus) {
      window.api.updateDiscordStatus('Navegando en el Launcher', statusMap[route])
    }
  }

  useEffect(() => {
    const hash = window.location.hash.toLowerCase()
    if (hash.includes('create-instance')) {
      setSecondaryRoute('create-instance')
    } else if (hash.includes('mods-manager')) {
      setSecondaryRoute('mods-manager')
    }
  }, [])

  useEffect(() => {
    const loadThemePreference = async () => {
      const savedSettings = await window.api.getSettings()
      setThemePreference(normalizeThemePreference(savedSettings?.theme))
      setSocialSoundConfig({
        enabled: savedSettings?.socialSoundEnabled !== false,
        volume: typeof savedSettings?.socialSoundVolume === 'number' ? savedSettings.socialSoundVolume : 100
      })
    }

    void loadThemePreference()
    primeSocialSounds()
  }, [])

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')

    const applyTheme = () => {
      const nextTheme = resolveThemePreference(themePreference, mediaQuery.matches)
      document.documentElement.dataset.theme = nextTheme
      document.documentElement.style.colorScheme = nextTheme === 'light' ? 'light' : 'dark'
      setResolvedTheme(nextTheme)
    }

    applyTheme()

    if (themePreference === 'auto') {
      mediaQuery.addEventListener('change', applyTheme)
      return () => mediaQuery.removeEventListener('change', applyTheme)
    }

    return undefined
  }, [themePreference])

  const handleNavigation = (route: string): void => {
    if (route === 'friends') {
      const nextOpen = !isFriendsOpen
      setIsFriendsOpen(nextOpen)
      if (nextOpen) {
        void playSocialSound('panelOpen')
      }
      updateDiscordForRoute(nextOpen ? 'friends' : currentView)
      return
    }

    if (
      route === 'instances' ||
      route === 'servers' ||
      route === 'skins' ||
      route === 'settings' ||
      route === 'updates' ||
      route === 'gallery'
    ) {
      setCurrentView(route as ViewType)
      updateDiscordForRoute(route as ViewType)
    }
  }

  useEffect(() => {
    if (secondaryRoute) return

    if (typeof window !== 'undefined' && window.api) {
      window.api.onDownloadProgress((data: any) => {
        const remaining =
          typeof data.assetsRemaining === 'number' && typeof data.assetsTotal === 'number'
            ? `Faltan ${data.assetsRemaining} de ${data.assetsTotal} assets`
            : typeof data.remainingBytes === 'number' && typeof data.totalBytes === 'number'
              ? `${(data.remainingBytes / (1024 * 1024)).toFixed(2)} MB faltantes de ${(data.totalBytes / (1024 * 1024)).toFixed(2)} MB`
              : ''

        setAppState((prevState) => ({
          ...prevState,
          downloadProgress: data.percentage,
          downloadSpeed: data.speed,
          downloadPhase: data.phase || 'Descargando...',
          downloadFile: data.downloadFile || '',
          assetsCompleted:
            typeof data.assetsCompleted === 'number' ? data.assetsCompleted : prevState.assetsCompleted,
          assetsTotal: typeof data.assetsTotal === 'number' ? data.assetsTotal : prevState.assetsTotal,
          assetsRemaining:
            typeof data.assetsRemaining === 'number' ? data.assetsRemaining : prevState.assetsRemaining,
          downloadRemaining: remaining,
          isDownloading: data.isDownloading !== false
        }))
      })

      window.api.onMinecraftLog((log: string) => {
        setLogs((prev) => {
          const newLogs = [...prev, log]
          return newLogs.slice(-500)
        })
        if (log.includes('[ERROR]')) setIsConsoleOpen(true)
      })

      window.api.onMinecraftCrashReport?.((report) => {
        setCrashReport(report)
        setCrashActionFeedback(null)
      })

      window.api.onUpdateAvailable((version: string) => {
        setUpdateVersion(version)
        setShowUpdateToast(true)
      })

      window.api.onUpdateReady(() => {
        setIsUpdateReady(true)
        setShowUpdateToast(true)
      })

      window.api.onSocialGameActivity((data) => {
        if (data.state === 'launcher') {
          setSocialGameActivity(null)
          return
        }

        setSocialGameActivity(data)
      })
    }
  }, [secondaryRoute])

  useEffect(() => {
    const handleSocialToast = (event: Event) => {
      const customEvent = event as CustomEvent<SocialToastItem>
      if (!customEvent.detail) return

      setSocialToasts((previous) => [customEvent.detail, ...previous].slice(0, 3))
    }

    window.addEventListener('mango-social-toast', handleSocialToast as EventListener)
    return () => window.removeEventListener('mango-social-toast', handleSocialToast as EventListener)
  }, [])

  useEffect(() => {
    if (secondaryRoute) return

    let idleTimer: number | null = null

    const scheduleIdle = () => {
      if (idleTimer) window.clearTimeout(idleTimer)
      idleTimer = window.setTimeout(() => {
        setIsLauncherIdle(true)
      }, 5 * 60 * 1000)
    }

    const markActive = () => {
      setIsLauncherIdle(false)
      scheduleIdle()
    }

    scheduleIdle()

    const events: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'keydown', 'scroll', 'focus']
    for (const eventName of events) {
      window.addEventListener(eventName, markActive, { passive: true })
    }

    return () => {
      if (idleTimer) window.clearTimeout(idleTimer)
      for (const eventName of events) {
        window.removeEventListener(eventName, markActive)
      }
    }
  }, [secondaryRoute])

  const handleUpdateAction = () => {
    if (isUpdateReady) {
      window.api.installUpdate()
    } else {
      window.api.startDownloadUpdate()
      setShowUpdateToast(false)
    }
  }

  const handleThemePreferenceChange = (theme: string) => {
    setThemePreference(normalizeThemePreference(theme))
  }

  const handleCloseSocialToast = (id: string) => {
    setSocialToasts((previous) => previous.filter((item) => item.id !== id))
  }

  const socialPresenceContext: SocialPresenceContext = useMemo(() => {
    if (socialGameActivity?.state === 'playing') {
      return {
        status: 'in_game',
        launcherState: 'playing',
        instanceId: socialGameActivity.instanceId ?? null,
        currentInstance: socialGameActivity.instanceName ?? null,
        mcVersion: socialGameActivity.version ?? null,
        loader: socialGameActivity.loader ?? null,
        serverAddress: socialGameActivity.serverAddress ?? null,
        lanPort: socialGameActivity.lanPort ?? null
      }
    }

    if (isLauncherIdle) {
      return {
        status: 'online',
        launcherState: 'idle',
        instanceId: null,
        currentInstance: null,
        mcVersion: null,
        loader: null,
        serverAddress: null,
        lanPort: null
      }
    }

    const launcherState = isConsoleOpen
      ? 'console'
      : isFriendsOpen
        ? 'friends'
        : currentView

    return {
      status: 'online',
      launcherState,
      instanceId: null,
      currentInstance: null,
      mcVersion: null,
      loader: null,
      serverAddress: null,
      lanPort: null
    }
  }, [currentView, isConsoleOpen, isFriendsOpen, isLauncherIdle, socialGameActivity])

  const renderView = (): React.JSX.Element => {
    switch (currentView) {
      case 'instances':
        return <InstancesView />
      case 'servers':
        return <ServersView />
      case 'skins':
        return <SkinsView />
      case 'settings':
        return (
          <SettingsView
            currentTheme={themePreference}
            resolvedTheme={resolvedTheme}
            onThemeChange={handleThemePreferenceChange}
          />
        )
      case 'updates':
        return <UpdatesView />
      case 'gallery':
        return <GalleryView />
      default:
        return <InstancesView />
    }
  }

  if (secondaryRoute === 'create-instance') {
    return (
      <div className="h-screen w-screen overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]">
        <CreateInstanceWindow />
      </div>
    )
  }

  if (secondaryRoute === 'mods-manager') {
    return (
      <div className="h-screen w-screen overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]">
        <ModsManagerWindow />
      </div>
    )
  }

  return (
    <div className="relative flex h-screen select-none overflow-hidden border border-[color:var(--app-border-soft)] bg-[var(--app-bg)] text-[var(--app-text)]">
      <Sidebar
        activeView={currentView}
        onNavigate={handleNavigation}
        onToggleConsole={() => setIsConsoleOpen(!isConsoleOpen)}
        isConsoleOpen={isConsoleOpen}
        isFriendsOpen={isFriendsOpen}
        socialBadgeCount={socialBadgeCount}
      />

      <main className="custom-scrollbar flex-1 overflow-auto bg-[var(--app-bg)]">
        {currentView === 'instances' && socialStats && (
          <div className="fixed right-8 top-10 z-30 flex items-center gap-2.5">
            {adminDailyStats && (
              <button
                type="button"
                onClick={() => void window.api?.openExternalUrl?.(adminDailyStats.adminUrl)}
                title="Estadísticas privadas (solo visible para admin) — clic para abrir el panel web"
                className="flex items-center gap-2.5 rounded-full border border-amber-300/25 bg-[color:var(--app-surface-overlay)] px-4 py-2 text-left shadow-[0_18px_45px_rgba(0,0,0,0.28)] backdrop-blur-xl transition-all hover:border-amber-300/60"
              >
                <div className="leading-none">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-amber-300/90">
                    Hoy (Privado)
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[var(--app-text)]">
                    {adminDailyStats.uniqueUsers}{' '}
                    <span className="text-[11px] font-normal text-[var(--app-muted)]">
                      · pico {adminDailyStats.peakOnline}
                    </span>
                  </p>
                </div>
              </button>
            )}
            <div className="pointer-events-none flex items-center gap-3 rounded-full border border-[color:var(--app-border-soft)] bg-[color:var(--app-surface-overlay)] px-4 py-2 shadow-[0_18px_45px_rgba(0,0,0,0.28)] backdrop-blur-xl">
              <span className="relative flex h-3 w-3">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex h-3 w-3 rounded-full border border-emerald-100/70 bg-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.65)]" />
              </span>
              <div className="leading-none">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                  Usuarios online
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--app-text)]">
                  {socialStats.onlineUsers}
                </p>
              </div>
            </div>
          </div>
        )}
        <div className="p-8">{renderView()}</div>
      </main>

      <LogConsole logs={logs} isOpen={isConsoleOpen} onClose={() => setIsConsoleOpen(false)} />

      <FriendsView
        isOpen={isFriendsOpen}
        presenceContext={socialPresenceContext}
        onStatsChange={setSocialStats}
        onAdminDailyStatsChange={setAdminDailyStats}
        onBadgeCountChange={setSocialBadgeCount}
        onClose={() => {
          setIsFriendsOpen(false)
          updateDiscordForRoute(currentView)
        }}
      />

      {showUpdateToast && updateVersion && (
        <UpdateToast
          version={updateVersion}
          isReady={isUpdateReady}
          onAction={handleUpdateAction}
          onDismiss={() => setShowUpdateToast(false)}
        />
      )}

      {socialToasts.map((item, index) => (
        <SocialNotificationToast
          key={item.id}
          item={item}
          index={index}
          isFriendsOpen={isFriendsOpen}
          onClose={handleCloseSocialToast}
        />
      ))}

      {appState.isDownloading && (
        <div className="absolute bottom-6 right-6 z-50 w-80 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] p-5 shadow-2xl backdrop-blur">
          <div className="mb-3 flex items-center justify-between">
            <span className="truncate pr-2 text-sm font-medium text-[var(--app-text)]">
              {appState.downloadPhase}
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-[var(--app-accent)]">
              {appState.downloadSpeed}
            </span>
          </div>

          {appState.downloadFile && (
            <div className="mb-2 break-words text-sm text-[var(--app-muted)]">
              Descargando archivo:{' '}
              <span className="font-semibold text-[var(--app-text)]">{appState.downloadFile}</span>
            </div>
          )}

          {appState.assetsTotal > 0 && (
            <div className="mb-3 text-xs text-[var(--app-subtle)]">
              Faltan <span className="font-semibold text-[var(--app-text)]">{appState.assetsRemaining}</span>{' '}
              de <span className="font-semibold text-[var(--app-text)]">{appState.assetsTotal}</span>{' '}
              assets
            </div>
          )}

          {appState.downloadRemaining && appState.assetsTotal === 0 && (
            <div className="mb-3 text-xs text-[var(--app-subtle)]">{appState.downloadRemaining}</div>
          )}

          <div className="mb-2 h-2.5 w-full overflow-hidden rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]">
            <div
              className="relative h-full overflow-hidden rounded-full bg-[var(--app-accent)] transition-all duration-300"
              style={{ width: `${appState.downloadProgress}%` }}
            >
              <div className="absolute inset-0 animate-pulse bg-white/20"></div>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs font-medium text-[var(--app-subtle)]">
              {appState.downloadProgress}% completado
            </span>
          </div>
        </div>
      )}

      {crashReport && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[28px] border border-red-400/30 bg-[var(--app-surface)] p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-[color:var(--app-border-soft)] pb-4">
              <div>
                <span className="inline-flex items-center rounded-full border border-red-400/30 bg-red-500/15 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.2em] text-red-200">
                  Detector de Crashes · Código {crashReport.exitCode}
                </span>
                <h3 className="mt-2 text-lg font-bold text-[var(--app-text)]">{crashReport.title}</h3>
                <p className="mt-0.5 text-xs text-[var(--app-subtle)]">
                  {crashReport.instanceName} · Minecraft {crashReport.version} ({crashReport.loader})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCrashReport(null)}
                className="rounded-xl p-1.5 text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <p className="leading-6 text-[var(--app-text)]">{crashReport.summary}</p>
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5 text-xs leading-5 text-[var(--app-muted)]">
                <strong className="text-[var(--app-accent)]">Solución recomendada: </strong>
                {crashReport.suggestion}
              </div>

              {crashReport.excerpt && (
                <div className="rounded-xl border border-red-400/20 bg-black/40 p-3 font-mono text-[11px] text-red-200/90 break-words">
                  {crashReport.excerpt}
                </div>
              )}

              {crashActionFeedback && (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-medium text-emerald-100">
                  {crashActionFeedback}
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--app-border-soft)] pt-4">
              {crashReport.culpritFileName && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await window.api.toggleMod(crashReport.instanceId, crashReport.culpritFileName!)
                    if (res.success) {
                      setCrashActionFeedback(
                        `Mod "${crashReport.culpritFileName}" desactivado. Ya puedes volver a intentar abrir la instancia.`
                      )
                    } else {
                      setCrashActionFeedback(res.message || 'No se pudo desactivar el mod.')
                    }
                  }}
                  className="rounded-xl border border-amber-400/35 bg-amber-500/20 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-500/30"
                >
                  Desactivar {crashReport.culpritFileName}
                </button>
              )}

              {crashReport.loader.toLowerCase() !== 'vanilla' && (
                <button
                  type="button"
                  onClick={() => {
                    window.api.openModsManagerWindow(
                      crashReport.instanceId,
                      crashReport.instanceName,
                      crashReport.version,
                      crashReport.loader
                    )
                    setCrashReport(null)
                  }}
                  className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] hover:border-[var(--app-accent)]"
                >
                  Abrir Gestor de Mods
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setIsConsoleOpen(true)
                  setCrashReport(null)
                }}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] hover:border-[var(--app-accent)]"
              >
                Ver consola
              </button>

              <button
                type="button"
                onClick={() => setCrashReport(null)}
                className="rounded-xl bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)]"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
