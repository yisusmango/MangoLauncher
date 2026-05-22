import { useState, useEffect } from 'react'
import Sidebar from './components/layout/Sidebar'
import InstancesView from './components/views/InstancesView'
import SettingsView from './components/views/SettingsView'
import UpdatesView from './components/views/UpdatesView'
import GalleryView from './components/views/GalleryView'
import UpdateToast from './components/layout/UpdateToast'
import LogConsole from './components/layout/LogConsole'

// NUEVO: Importamos las vistas dedicadas para ventanas secundarias
import CreateInstanceWindow from './components/views/CreateInstanceWindow'
import ModsManagerWindow from './components/views/ModsManagerWindow'

type ViewType = 'instances' | 'settings' | 'updates' | 'gallery'
type ThemePreference = 'dark' | 'light' | 'warm' | 'auto'
type ResolvedTheme = Exclude<ThemePreference, 'auto'>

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
    case 'light':
    case 'dark':
    case 'warm':
    case 'auto':
      return theme
    case 'calor':
      return 'warm'
    default:
      return 'dark'
  }
}

function resolveThemePreference(theme: ThemePreference, prefersDark: boolean): ResolvedTheme {
  if (theme === 'auto') {
    return prefersDark ? 'dark' : 'light'
  }

  return theme
}

function App(): React.JSX.Element {
  // === NUEVO: DETECCIÓN DE VENTANA ===
  const [secondaryRoute, setSecondaryRoute] = useState<'create-instance' | 'mods-manager' | null>(null)

  const [currentView, setCurrentView] = useState<ViewType>('instances')
  const [themePreference, setThemePreference] = useState<ThemePreference>('dark')
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('dark')
  
  // === ESTADOS PARA LA CONSOLA ===
  const [logs, setLogs] = useState<string[]>([])
  const [isConsoleOpen, setIsConsoleOpen] = useState(false)
  
  const [updateVersion, setUpdateVersion] = useState<string | null>(null)
  const [isUpdateReady, setIsUpdateReady] = useState(false)
  const [showUpdateToast, setShowUpdateToast] = useState(false)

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
    }

    void loadThemePreference()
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

  // === NAVEGACIÓN Y DISCORD RPC ===
  const handleNavigation = (route: string): void => {
    if (route === 'instances' || route === 'settings' || route === 'updates' || route === 'gallery') {
      setCurrentView(route as ViewType)
      
      const statusMap: Record<string, string> = {
        instances: 'Gestionando Instancias',
        settings: 'Configurando el Motor',
        updates: 'Viendo Notas de Versión',
        gallery: 'Viendo sus Capturas'
      }
      
      if (typeof window !== 'undefined' && window.api && window.api.updateDiscordStatus) {
        window.api.updateDiscordStatus('Navegando en el Launcher', statusMap[route])
      }
    }
  }

  useEffect(() => {
    // Si estamos en la ventana secundaria, no necesitamos escuchar descargas ni updates aquí
    if (secondaryRoute) return

    if (typeof window !== 'undefined' && window.api) {
      window.api.onDownloadProgress((data: any) => {
        const remaining = typeof data.assetsRemaining === 'number' && typeof data.assetsTotal === 'number'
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
          assetsCompleted: typeof data.assetsCompleted === 'number' ? data.assetsCompleted : prevState.assetsCompleted,
          assetsTotal: typeof data.assetsTotal === 'number' ? data.assetsTotal : prevState.assetsTotal,
          assetsRemaining: typeof data.assetsRemaining === 'number' ? data.assetsRemaining : prevState.assetsRemaining,
          downloadRemaining: remaining,
          isDownloading: data.isDownloading !== false 
        }))
      })

      window.api.onMinecraftLog((log: string) => {
        setLogs(prev => {
          const newLogs = [...prev, log]
          return newLogs.slice(-500)
        })
        if (log.includes('[ERROR]')) setIsConsoleOpen(true)
      })

      window.api.onUpdateAvailable((version: string) => {
        setUpdateVersion(version)
        setShowUpdateToast(true)
      })

      window.api.onUpdateReady(() => {
        setIsUpdateReady(true)
        setShowUpdateToast(true)
      })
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

  const renderView = (): React.JSX.Element => {
    switch (currentView) {
      case 'instances': return <InstancesView />
      case 'settings':
        return (
          <SettingsView
            currentTheme={themePreference}
            resolvedTheme={resolvedTheme}
            onThemeChange={handleThemePreferenceChange}
          />
        )
      case 'updates': return <UpdatesView />
      case 'gallery': return <GalleryView />
      default: return <InstancesView />
    }
  }

  // === RENDERIZADO CONDICIONAL PARA VENTANA SECUNDARIA ===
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

  // === RENDERIZADO NORMAL DEL LAUNCHER ===
  return (
    <div className="relative flex h-screen select-none overflow-hidden border bg-[var(--app-bg)] text-[var(--app-text)] border-[color:var(--app-border-soft)]">
      <Sidebar 
        activeView={currentView} 
        onNavigate={handleNavigation} 
        onToggleConsole={() => setIsConsoleOpen(!isConsoleOpen)}
        isConsoleOpen={isConsoleOpen}
      />

      <main className="custom-scrollbar flex-1 overflow-auto bg-[var(--app-bg)]">
        <div className="p-8">{renderView()}</div>
      </main>

      <LogConsole 
        logs={logs} 
        isOpen={isConsoleOpen} 
        onClose={() => setIsConsoleOpen(false)} 
      />

      {showUpdateToast && updateVersion && (
        <UpdateToast 
          version={updateVersion} 
          isReady={isUpdateReady} 
          onAction={handleUpdateAction}
          onDismiss={() => setShowUpdateToast(false)}
        />
      )}

      {appState.isDownloading && (
        <div className="absolute bottom-6 right-6 z-50 w-80 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] p-5 shadow-2xl backdrop-blur">
          <div className="flex justify-between items-center mb-3">
            <span className="truncate pr-2 text-sm font-medium text-[var(--app-text)]">
              {appState.downloadPhase}
            </span>
            <span className="whitespace-nowrap text-xs font-semibold text-[var(--app-accent)]">
              {appState.downloadSpeed}
            </span>
          </div>

          {appState.downloadFile && (
            <div className="mb-2 break-words text-sm text-[var(--app-muted)]">
              Descargando archivo: <span className="font-semibold text-[var(--app-text)]">{appState.downloadFile}</span>
            </div>
          )}

          {appState.assetsTotal > 0 && (
            <div className="mb-3 text-xs text-[var(--app-subtle)]">
              Faltan <span className="font-semibold text-[var(--app-text)]">{appState.assetsRemaining}</span> de <span className="font-semibold text-[var(--app-text)]">{appState.assetsTotal}</span> assets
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
              <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
            </div>
          </div>
          <div className="text-right">
            <span className="text-xs font-medium text-[var(--app-subtle)]">
              {appState.downloadProgress}% completado
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

export default App
