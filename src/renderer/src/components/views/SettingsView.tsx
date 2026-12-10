import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  Cpu,
  Download,
  FolderOpen,
  HardDrive,
  Palette,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Volume2
} from 'lucide-react'
import { playSocialSound, setSocialSoundConfig } from '../../utils/socialSounds'
import { applyCustomAccentColor } from '../../utils/customAccent'

const ACCENT_PRESETS = [
  { label: 'Mango', hex: '#ff9a3c' },
  { label: 'Esmeralda', hex: '#10b981' },
  { label: 'Cian', hex: '#06b6d4' },
  { label: 'Índigo', hex: '#6366f1' },
  { label: 'Fucsia', hex: '#ec4899' },
  { label: 'Carmesí', hex: '#f43f5e' },
  { label: 'Oro', hex: '#eab308' },
  { label: 'Lima', hex: '#84cc16' }
]

interface SettingsState {
  javaMinMemory: string
  javaMaxMemory: string
  theme: string
  autoUpdate: boolean
  shareServerAddress: boolean
  readReceiptsEnabled: boolean
  minimizeOnLaunch: boolean
  closeToTray: boolean
  socialSoundEnabled: boolean
  socialSoundVolume: number
  customAccentColor: string | null
}

interface SettingsViewProps {
  currentTheme?: string
  resolvedTheme?: string
  onThemeChange?: (theme: string) => void
}

interface SystemInfoState {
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

interface StorageBreakdownState {
  totalBytes: number
  reclaimableBytes: number
  logsBytes: number
  crashReportsBytes: number
  tempBytes: number
  instances: StorageInstanceItem[]
}

const themeOptions = [
  {
    value: 'warm',
    label: 'Mango',
    badge: 'Default',
    swatch: '#ff9a3c',
    bgPreview: '#1e1611',
    surfacePreview: '#2b2019'
  },
  {
    value: 'emerald',
    label: 'Esmeralda',
    swatch: '#10b981',
    bgPreview: '#0e1c16',
    surfacePreview: '#152a21'
  },
  {
    value: 'end',
    label: 'End',
    swatch: '#c084fc',
    bgPreview: '#161023',
    surfacePreview: '#211834'
  },
  {
    value: 'diamond',
    label: 'Diamante',
    swatch: '#38bdf8',
    bgPreview: '#0d1a26',
    surfacePreview: '#142738'
  },
  {
    value: 'nether',
    label: 'Nether',
    swatch: '#f43f5e',
    bgPreview: '#211012',
    surfacePreview: '#31181c'
  },
  {
    value: 'dark',
    label: 'Oscuro',
    swatch: '#7068ff',
    bgPreview: '#12141b',
    surfacePreview: '#1c1f29'
  },
  {
    value: 'light',
    label: 'Claro',
    swatch: '#c76d2d',
    bgPreview: '#fffaf2',
    surfacePreview: '#f5eadb'
  },
  {
    value: 'auto',
    label: 'Automático',
    swatch: '#ff9a3c',
    bgPreview: '#261c16',
    surfacePreview: '#f5eadb'
  }
]

function normalizeThemeValue(theme?: string): string {
  switch (theme) {
    case 'warm':
    case 'emerald':
    case 'end':
    case 'diamond':
    case 'nether':
    case 'dark':
    case 'light':
    case 'auto':
      return theme
    case 'calor':
      return 'warm'
    default:
      return 'warm'
  }
}

function getThemeLabel(themeKey?: string): string {
  const found = themeOptions.find((option) => option.value === themeKey)
  return found ? found.label : 'Mango'
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB'
  const gb = bytes / (1024 * 1024 * 1024)
  if (gb >= 1) return `${gb.toFixed(2)} GB`
  const mb = bytes / (1024 * 1024)
  if (mb >= 0.1) return `${mb.toFixed(1)} MB`
  const kb = bytes / 1024
  return `${Math.max(1, Math.round(kb))} KB`
}

function ToggleSwitch({
  checked,
  onClick,
  ariaLabel
}: {
  checked: boolean
  onClick: () => void
  ariaLabel: string
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
        checked ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-surface-3)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  )
}

function SettingsView({
  currentTheme = 'warm',
  resolvedTheme = 'warm',
  onThemeChange
}: SettingsViewProps): React.JSX.Element {
  const [settings, setSettings] = useState<SettingsState>({
    javaMinMemory: '2',
    javaMaxMemory: '4',
    theme: normalizeThemeValue(currentTheme),
    autoUpdate: true,
    shareServerAddress: true,
    readReceiptsEnabled: true,
    minimizeOnLaunch: false,
    closeToTray: false,
    socialSoundEnabled: true,
    socialSoundVolume: 100,
    customAccentColor: null
  })

  const [systemInfo, setSystemInfo] = useState<SystemInfoState | null>(null)
  const [storage, setStorage] = useState<StorageBreakdownState | null>(null)
  const [isLoadingStorage, setIsLoadingStorage] = useState<boolean>(false)
  const [isCleaningStorage, setIsCleaningStorage] = useState<boolean>(false)
  const [cleanFeedback, setCleanFeedback] = useState<string | null>(null)

  const refreshStorage = async () => {
    setIsLoadingStorage(true)
    try {
      const breakdown = await window.api.getStorageBreakdown()
      setStorage(breakdown)
    } catch (error) {
      console.error('Error analizando espacio en disco:', error)
    } finally {
      setIsLoadingStorage(false)
    }
  }

  useEffect(() => {
    const loadAll = async () => {
      const [savedSettings, sysInfo] = await Promise.all([
        window.api.getSettings(),
        window.api.getSystemInfo().catch(() => null)
      ])

      if (sysInfo) {
        setSystemInfo(sysInfo)
      }

      if (savedSettings) {
        const soundEnabled = savedSettings.socialSoundEnabled !== false
        const soundVolume =
          typeof savedSettings.socialSoundVolume === 'number' ? savedSettings.socialSoundVolume : 100

        setSocialSoundConfig({ enabled: soundEnabled, volume: soundVolume })

        const maxAllowed = sysInfo ? Math.max(2, sysInfo.recommendedMaxMemoryGb) : 16
        const clampedMax = Math.min(maxAllowed, Math.max(2, Number(savedSettings.javaMaxMemory ?? '4')))
        const clampedMin = Math.min(clampedMax, Math.max(1, Number(savedSettings.javaMinMemory ?? '2')))

        setSettings({
          javaMinMemory: String(clampedMin),
          javaMaxMemory: String(clampedMax),
          theme: normalizeThemeValue(savedSettings.theme),
          autoUpdate: savedSettings.autoUpdate ?? true,
          shareServerAddress: savedSettings.shareServerAddress ?? true,
          readReceiptsEnabled: savedSettings.readReceiptsEnabled ?? true,
          minimizeOnLaunch: savedSettings.minimizeOnLaunch ?? false,
          closeToTray: savedSettings.closeToTray ?? false,
          socialSoundEnabled: soundEnabled,
          socialSoundVolume: soundVolume,
          customAccentColor: savedSettings.customAccentColor ?? null
        })
      }
    }

    void loadAll()
    void refreshStorage()
  }, [])

  useEffect(() => {
    setSettings((previous) => ({
      ...previous,
      theme: normalizeThemeValue(currentTheme)
    }))
  }, [currentTheme])

  const activeTheme = useMemo(() => normalizeThemeValue(settings.theme), [settings.theme])

  const maxMemorySliderLimit = useMemo(() => {
    if (!systemInfo) return 16
    return Math.max(2, Math.min(32, systemInfo.recommendedMaxMemoryGb))
  }, [systemInfo])

  const minMemorySliderLimit = useMemo(() => {
    return Math.max(1, Math.min(8, maxMemorySliderLimit))
  }, [maxMemorySliderLimit])

  const ramAssignedPercent = useMemo(() => {
    const total = systemInfo?.totalMemoryGb || 16
    return Math.min(100, Math.max(6, Math.round((Number(settings.javaMaxMemory) / total) * 100)))
  }, [settings.javaMaxMemory, systemInfo])

  const saveAndApplySettings = async (nextSettings: SettingsState) => {
    setSettings(nextSettings)
    await window.api.saveSettings(nextSettings)
  }

  const handleMemoryChange = (type: 'min' | 'max', value: string) => {
    const numericValue = Number(value)
    const currentMin = Number(settings.javaMinMemory)
    const currentMax = Number(settings.javaMaxMemory)

    const nextSettings: SettingsState = { ...settings }

    if (type === 'min') {
      nextSettings.javaMinMemory = String(numericValue)
      if (numericValue > currentMax) {
        nextSettings.javaMaxMemory = String(numericValue)
      }
    } else {
      nextSettings.javaMaxMemory = String(numericValue)
      if (numericValue < currentMin) {
        nextSettings.javaMinMemory = String(numericValue)
      }
    }

    void saveAndApplySettings(nextSettings)
  }

  const handleAutoUpdateToggle = () => {
    void saveAndApplySettings({ ...settings, autoUpdate: !settings.autoUpdate })
  }

  const handleMinimizeOnLaunchToggle = () => {
    void saveAndApplySettings({ ...settings, minimizeOnLaunch: !settings.minimizeOnLaunch })
  }

  const handleShareServerToggle = () => {
    void saveAndApplySettings({ ...settings, shareServerAddress: !settings.shareServerAddress })
  }

  const handleReadReceiptsToggle = () => {
    const nextValue = !settings.readReceiptsEnabled
    void saveAndApplySettings({ ...settings, readReceiptsEnabled: nextValue })
    window.dispatchEvent(
      new CustomEvent('mango-social-preferences-changed', {
        detail: { readReceiptsEnabled: nextValue }
      })
    )
  }

  const handleSocialSoundToggle = () => {
    const nextEnabled = !settings.socialSoundEnabled
    setSocialSoundConfig({ enabled: nextEnabled, volume: settings.socialSoundVolume })
    void saveAndApplySettings({ ...settings, socialSoundEnabled: nextEnabled })
  }

  const handleSocialVolumeChange = (value: string) => {
    const nextVolume = Math.max(0, Math.min(100, Number(value) || 0))
    const nextEnabled = nextVolume > 0 ? true : settings.socialSoundEnabled
    setSocialSoundConfig({ enabled: nextEnabled, volume: nextVolume })
    void saveAndApplySettings({
      ...settings,
      socialSoundEnabled: nextEnabled,
      socialSoundVolume: nextVolume
    })
  }

  const applyThemeChoice = (rawTheme: string) => {
    const nextTheme = normalizeThemeValue(rawTheme)
    const nextSettings = { ...settings, theme: nextTheme }
    onThemeChange?.(nextTheme)
    void saveAndApplySettings(nextSettings)
  }

  const handleCleanStorage = async () => {
    if (isCleaningStorage) return
    setIsCleaningStorage(true)
    setCleanFeedback(null)
    try {
      const result = await window.api.cleanStorage()
      setStorage(result.breakdown)
      setCleanFeedback(result.message)
    } catch (error) {
      console.error('Error limpiando espacio en disco:', error)
      setCleanFeedback('No se pudo completar la limpieza de archivos temporales.')
    } finally {
      setIsCleaningStorage(false)
    }
  }

  return (
    <div className="flex w-full flex-col pb-8">
      {/* Unified Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">Ajustes</h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            Personalización visual, memoria RAM, privacidad social y almacenamiento
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3 py-1.5 text-[var(--app-muted)]">
            Tema: <strong className="text-[var(--app-text)]">{getThemeLabel(resolvedTheme)}</strong>
          </span>
          <span className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3 py-1.5 tabular-nums text-[var(--app-muted)]">
            RAM: <strong className="text-[var(--app-text)]">{settings.javaMaxMemory} GB</strong>
          </span>
        </div>
      </div>

      {/* Main 2-Column Grid */}
      <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
        {/* Left Column: Themes + Behavior + Social Audio */}
        <div className="space-y-5">
          {/* Theme Picker with Mini-Window Previews */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <Palette className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--app-text)]">Tema Visual</h3>
                  <p className="text-[11px] text-[var(--app-muted)]">
                    Mango es el tema principal por defecto · Cambio instantáneo
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {themeOptions.map((option) => {
                const isSelected = activeTheme === option.value
                return (
                  <button
                    type="button"
                    key={option.value}
                    onClick={() => applyThemeChoice(option.value)}
                    className={`group flex flex-col overflow-hidden rounded-xl border p-2 text-left transition-all ${
                      isSelected
                        ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]'
                        : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 hover:border-[color:var(--app-border)]'
                    }`}
                  >
                    {/* Mini Window Preview */}
                    <div
                      className="mb-2 flex h-12 w-full overflow-hidden rounded-lg border border-white/10"
                      style={{ backgroundColor: option.bgPreview }}
                    >
                      <div
                        className="flex w-3.5 flex-col items-center gap-1 border-r border-white/10 py-1.5"
                        style={{ backgroundColor: option.surfacePreview }}
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: option.swatch }}
                        />
                        <span className="h-1 w-1.5 rounded-full bg-white/25" />
                        <span className="h-1 w-1.5 rounded-full bg-white/15" />
                      </div>
                      <div className="flex flex-1 flex-col justify-between p-1.5">
                        <div className="flex items-center justify-between">
                          <span className="h-1.5 w-7 rounded-full bg-white/20" />
                          <span
                            className="h-2 w-4 rounded"
                            style={{ backgroundColor: option.swatch }}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          <span
                            className="h-3.5 rounded"
                            style={{ backgroundColor: option.surfacePreview }}
                          />
                          <span
                            className="h-3.5 rounded"
                            style={{ backgroundColor: option.surfacePreview }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-1 px-0.5">
                      <span className="truncate text-xs font-semibold text-[var(--app-text)]">
                        {option.label}
                      </span>
                      {isSelected ? (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[var(--app-accent)]" />
                      ) : option.badge ? (
                        <span className="text-[9px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          {option.badge}
                        </span>
                      ) : null}
                    </div>
                  </button>
                )
              })}
            </div>

            {/* Custom Accent Color Picker */}
            <div className="mt-4 border-t border-[color:var(--app-border-soft)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Color de acento personalizado
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Personaliza botones y brillos sobre cualquier tema
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {ACCENT_PRESETS.map((preset) => {
                    const isActive = settings.customAccentColor?.toLowerCase() === preset.hex
                    return (
                      <button
                        key={preset.hex}
                        type="button"
                        title={preset.label}
                        onClick={() => {
                          applyCustomAccentColor(preset.hex)
                          void saveAndApplySettings({ ...settings, customAccentColor: preset.hex })
                        }}
                        className={`flex h-6 w-6 items-center justify-center rounded-full border transition-transform hover:scale-110 ${
                          isActive ? 'scale-110 border-white ring-2 ring-[var(--app-accent)]' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: preset.hex }}
                      >
                        {isActive && <Check className="h-3 w-3 text-black/80" />}
                      </button>
                    )
                  })}

                  <label
                    title="Elegir cualquier color"
                    className="relative flex h-6 w-6 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[10px] font-bold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
                  >
                    <span>+</span>
                    <input
                      type="color"
                      value={settings.customAccentColor || '#ff9a3c'}
                      onChange={(e) => {
                        const hex = e.target.value
                        applyCustomAccentColor(hex)
                        void saveAndApplySettings({ ...settings, customAccentColor: hex })
                      }}
                      className="absolute inset-0 cursor-pointer opacity-0"
                    />
                  </label>

                  {settings.customAccentColor && (
                    <button
                      type="button"
                      onClick={() => {
                        applyCustomAccentColor(null)
                        void saveAndApplySettings({ ...settings, customAccentColor: null })
                      }}
                      className="ml-1 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
                    >
                      Restablecer
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Behavior & Privacy */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
            <div className="mb-3 flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                <SlidersHorizontal className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[var(--app-text)]">Comportamiento y Privacidad</h3>
                <p className="text-[11px] text-[var(--app-muted)]">
                  Controla cómo se comporta el launcher y qué ven tus amigos
                </p>
              </div>
            </div>

            <div className="divide-y divide-[color:var(--app-border-soft)]">
              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Minimizar al abrir Minecraft
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Oculta el launcher al iniciar el juego para ahorrar recursos y vuelve al cerrar.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.minimizeOnLaunch}
                  onClick={handleMinimizeOnLaunchToggle}
                  ariaLabel="Alternar minimizar al abrir Minecraft"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Minimizar a la bandeja del sistema al cerrar (System Tray)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Al cerrar la ventana con X, Mango sigue disponible en el icono de la barra de tareas para lanzar instancias o servidores con clic derecho.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.closeToTray}
                  onClick={() =>
                    void saveAndApplySettings({ ...settings, closeToTray: !settings.closeToTray })
                  }
                  ariaLabel="Alternar minimizar a la bandeja al cerrar"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Actualización automática
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Avisa y prepara nuevas versiones de Mango Launcher automáticamente.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.autoUpdate}
                  onClick={handleAutoUpdateToggle}
                  ariaLabel="Alternar actualización automática"
                />
              </div>

              <div className="flex items-center justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Mostrar servidor multijugador a mis amigos
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Comparte el servidor donde juegas para que puedan copiar la IP o unirse.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.shareServerAddress}
                  onClick={handleShareServerToggle}
                  ariaLabel="Alternar visibilidad de servidor"
                />
              </div>

              <div className="flex items-center justify-between gap-4 pt-3">
                <div>
                  <p className="text-xs font-semibold text-[var(--app-text)]">
                    Confirmaciones de lectura (Visto)
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                    Privacidad recíproca en el chat: si lo apagas, tampoco verás si leyeron tus mensajes.
                  </p>
                </div>
                <ToggleSwitch
                  checked={settings.readReceiptsEnabled}
                  onClick={handleReadReceiptsToggle}
                  ariaLabel="Alternar confirmaciones de lectura"
                />
              </div>
            </div>
          </section>

          {/* Social Audio */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <Volume2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--app-text)]">Sonidos de Mango Social</h3>
                  <p className="text-[11px] text-[var(--app-muted)]">
                    Alertas de mensajes, solicitudes e invitaciones
                  </p>
                </div>
              </div>

              <ToggleSwitch
                checked={settings.socialSoundEnabled}
                onClick={handleSocialSoundToggle}
                ariaLabel="Silenciar o activar sonidos de Mango Social"
              />
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex-1">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--app-muted)]">
                  <span>Volumen</span>
                  <span className="font-semibold tabular-nums text-[var(--app-text)]">
                    {settings.socialSoundEnabled ? `${settings.socialSoundVolume}%` : 'Silenciado'}
                  </span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  disabled={!settings.socialSoundEnabled}
                  value={settings.socialSoundVolume}
                  onChange={(event) => handleSocialVolumeChange(event.target.value)}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)] disabled:opacity-40"
                />
              </div>
              <button
                type="button"
                disabled={!settings.socialSoundEnabled || settings.socialSoundVolume <= 0}
                onClick={() => void playSocialSound('confirmAction')}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] disabled:opacity-40"
              >
                Probar sonido
              </button>
            </div>
          </section>
        </div>

        {/* Right Column: RAM + Storage + System Actions */}
        <div className="space-y-5">
          {/* RAM */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <Cpu className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--app-text)]">Memoria RAM (Java)</h3>
                  <p className="text-[11px] text-[var(--app-muted)]">
                    {systemInfo
                      ? `${systemInfo.totalMemoryGb} GB totales · ${systemInfo.freeMemoryGb} GB libres`
                      : 'Detectando RAM del sistema...'}
                  </p>
                </div>
              </div>
            </div>

            {/* Visual PC RAM Allocation Bar */}
            <div className="mt-4 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px]">
                <span className="text-[var(--app-muted)]">Asignado a Minecraft</span>
                <span className="font-semibold tabular-nums text-[var(--app-text)]">
                  {settings.javaMinMemory} – {settings.javaMaxMemory} GB
                  {systemInfo ? ` de ${systemInfo.totalMemoryGb} GB` : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                <div
                  className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-300"
                  style={{ width: `${ramAssignedPercent}%` }}
                />
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--app-muted)]">Memoria mínima</span>
                  <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-text)]">
                    {settings.javaMinMemory} GB
                  </span>
                </div>
                <input
                  type="range"
                  min="1"
                  max={String(minMemorySliderLimit)}
                  value={settings.javaMinMemory}
                  onChange={(event) => handleMemoryChange('min', event.target.value)}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--app-muted)]">Memoria máxima</span>
                  <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-text)]">
                    {settings.javaMaxMemory} GB
                  </span>
                </div>
                <input
                  type="range"
                  min="2"
                  max={String(maxMemorySliderLimit)}
                  value={settings.javaMaxMemory}
                  onChange={(event) => handleMemoryChange('max', event.target.value)}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                />
              </div>
            </div>
          </section>

          {/* Storage Cleaner */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <HardDrive className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--app-text)]">Almacenamiento</h3>
                  <p className="text-[11px] text-[var(--app-muted)]">
                    Limpia logs y temporales sin tocar mundos ni mods
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshStorage()}
                disabled={isLoadingStorage}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)] disabled:opacity-50"
                title="Actualizar análisis"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isLoadingStorage ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {storage && (
              <div className="mt-4 space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                      Uso total
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[var(--app-text)]">
                      {formatBytes(storage.totalBytes)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                      Liberable
                    </p>
                    <p className="mt-0.5 text-base font-bold tabular-nums text-[var(--app-accent)]">
                      {formatBytes(storage.reclaimableBytes)}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2.5 text-[11px] text-[var(--app-muted)]">
                  <div className="flex justify-between py-1">
                    <span>Logs de instancias</span>
                    <span className="font-semibold tabular-nums text-[var(--app-text)]">
                      {formatBytes(storage.logsBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Crash reports</span>
                    <span className="font-semibold tabular-nums text-[var(--app-text)]">
                      {formatBytes(storage.crashReportsBytes)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span>Temporales</span>
                    <span className="font-semibold tabular-nums text-[var(--app-text)]">
                      {formatBytes(storage.tempBytes)}
                    </span>
                  </div>
                </div>

                {storage.instances.length > 0 && (
                  <div className="custom-scrollbar max-h-36 space-y-2 overflow-y-auto pr-1">
                    {storage.instances.map((inst) => {
                      const pct =
                        storage.totalBytes > 0
                          ? Math.min(100, Math.max(4, Math.round((inst.totalBytes / storage.totalBytes) * 100)))
                          : 0
                      return (
                        <div key={inst.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="truncate font-medium text-[var(--app-text)]">{inst.name}</span>
                            <span className="shrink-0 tabular-nums text-[var(--app-subtle)]">
                              {formatBytes(inst.totalBytes)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                            <div
                              className="h-full rounded-full bg-[var(--app-accent)]"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {cleanFeedback && (
              <div className="mt-3 rounded-xl border border-[color:var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-3 py-2 text-xs font-medium text-[var(--app-text)]">
                {cleanFeedback}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCleanStorage()}
              disabled={isCleaningStorage}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--app-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {isCleaningStorage ? 'Limpiando espacio...' : 'Limpiar logs y temporales (1 clic)'}
            </button>
          </section>

          {/* System Quick Actions */}
          <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => window.api.openDataFolder()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                Carpeta de datos
              </button>
              <button
                type="button"
                onClick={() => window.api.startDownloadUpdate()}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
              >
                <Download className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                Actualizar
              </button>
            </div>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent('mango-open-onboarding'))}
              className="mt-2.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 px-3 py-2 text-xs font-medium text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent)]" />
              Ver tour de bienvenida (Onboarding)
            </button>
          </section>
        </div>
      </div>
    </div>
  )
}

export default SettingsView
