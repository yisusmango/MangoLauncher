import { useEffect, useMemo, useState } from 'react'
import { playSocialSound, setSocialSoundConfig } from '../../utils/socialSounds'

interface SettingsState {
  javaMinMemory: string
  javaMaxMemory: string
  theme: string
  autoUpdate: boolean
  shareServerAddress: boolean
  readReceiptsEnabled: boolean
  minimizeOnLaunch: boolean
  socialSoundEnabled: boolean
  socialSoundVolume: number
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
    badge: 'Principal',
    swatch: '#ff9a3c',
    bgPreview: '#1e1611',
    description: 'La paleta insignia del launcher, con tonos mango y ambiente acogedor.'
  },
  {
    value: 'emerald',
    label: 'Esmeralda',
    swatch: '#10b981',
    bgPreview: '#0e1c16',
    description: 'Verde bosque profundo inspirado en esmeraldas y biomas de jungla.'
  },
  {
    value: 'end',
    label: 'End',
    swatch: '#c084fc',
    bgPreview: '#161023',
    description: 'Obsidiana oscura con destellos purpura del End.'
  },
  {
    value: 'diamond',
    label: 'Diamante',
    swatch: '#38bdf8',
    bgPreview: '#0d1a26',
    description: 'Azul oceano tecnico con acentos azul diamante.'
  },
  {
    value: 'nether',
    label: 'Nether',
    swatch: '#f43f5e',
    bgPreview: '#211012',
    description: 'Basalto oscuro con tonos carmesi y lava.'
  },
  {
    value: 'dark',
    label: 'Oscuro',
    swatch: '#7068ff',
    bgPreview: '#12141b',
    description: 'Contraste fuerte con fondo profundo y acento indigo.'
  },
  {
    value: 'light',
    label: 'Claro',
    swatch: '#c76d2d',
    bgPreview: '#fffaf2',
    description: 'Interfaz suave y mas luminosa.'
  },
  {
    value: 'auto',
    label: 'Automatico',
    swatch: '#ff9a3c',
    bgPreview: '#261c16',
    description: 'Cambia automaticamente entre Mango y Claro segun tu sistema.'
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
    socialSoundEnabled: true,
    socialSoundVolume: 100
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
          socialSoundEnabled: soundEnabled,
          socialSoundVolume: soundVolume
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
  const activeThemeMeta =
    themeOptions.find((option) => option.value === activeTheme) ?? themeOptions[0]

  const maxMemorySliderLimit = useMemo(() => {
    if (!systemInfo) return 16
    return Math.max(2, Math.min(32, systemInfo.recommendedMaxMemoryGb))
  }, [systemInfo])

  const minMemorySliderLimit = useMemo(() => {
    return Math.max(1, Math.min(8, maxMemorySliderLimit))
  }, [maxMemorySliderLimit])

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
    void saveAndApplySettings({
      ...settings,
      autoUpdate: !settings.autoUpdate
    })
  }

  const handleMinimizeOnLaunchToggle = () => {
    void saveAndApplySettings({
      ...settings,
      minimizeOnLaunch: !settings.minimizeOnLaunch
    })
  }

  const handleShareServerToggle = () => {
    void saveAndApplySettings({
      ...settings,
      shareServerAddress: !settings.shareServerAddress
    })
  }

  const handleReadReceiptsToggle = () => {
    const nextValue = !settings.readReceiptsEnabled
    void saveAndApplySettings({
      ...settings,
      readReceiptsEnabled: nextValue
    })
    window.dispatchEvent(
      new CustomEvent('mango-social-preferences-changed', {
        detail: { readReceiptsEnabled: nextValue }
      })
    )
  }

  const handleSocialSoundToggle = () => {
    const nextEnabled = !settings.socialSoundEnabled
    setSocialSoundConfig({ enabled: nextEnabled, volume: settings.socialSoundVolume })
    void saveAndApplySettings({
      ...settings,
      socialSoundEnabled: nextEnabled
    })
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

  const handleThemeSelectChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    applyThemeChoice(event.target.value)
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
    <div className="mx-auto w-full max-w-6xl pb-10">
      <section className="relative overflow-hidden rounded-[34px] border border-[color:var(--app-border)] bg-[linear-gradient(135deg,var(--app-surface)_0%,var(--app-surface-2)_58%,var(--app-surface)_100%)] px-8 py-9 shadow-[0_30px_90px_var(--app-glow)]">
        <div className="pointer-events-none absolute -left-8 top-0 h-44 w-44 rounded-full bg-[var(--app-accent-haze)] blur-3xl" />
        <div className="pointer-events-none absolute right-0 top-0 h-36 w-40 rounded-full bg-white/6 blur-3xl" />

        <div className="relative flex flex-col gap-8 xl:flex-row xl:items-end xl:justify-between">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-[color:var(--app-border-soft)] bg-white/5 px-3 py-1 text-[11px] uppercase tracking-[0.34em] text-[var(--app-subtle)]">
              Centro de control
            </span>
            <h2 className="mt-4 text-4xl font-semibold tracking-tight text-[var(--app-text)] sm:text-5xl">
              Ajustes
            </h2>
            <p className="mt-3 max-w-2xl text-base leading-7 text-[var(--app-muted)] sm:text-lg">
              Configura la experiencia del launcher: temas visuales, memoria real de tu PC, sonidos
              sociales y limpieza de espacio en disco.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[440px]">
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                Tema activo
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">{activeThemeMeta.label}</p>
            </div>
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                RAM asignada
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">
                {settings.javaMaxMemory} GB
                {systemInfo ? (
                  <span className="ml-1.5 text-xs font-normal text-[var(--app-muted)]">
                    / {systemInfo.totalMemoryGb} GB
                  </span>
                ) : null}
              </p>
            </div>
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                Espacio usado
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">
                {storage ? formatBytes(storage.totalBytes) : '...'}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-[1.18fr_0.82fr]">
        <section className="rounded-[30px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">General</p>
              <h3 className="mt-2 text-2xl font-semibold text-[var(--app-text)]">
                Apariencia y comportamiento
              </h3>
              <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
                Mango es el tema principal por defecto, pero puedes cambiar entre varios estilos
                visuales y ajustar el comportamiento al jugar.
              </p>
            </div>

            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                Tema aplicado
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--app-text)]">
                {getThemeLabel(resolvedTheme)}
              </p>
            </div>
          </div>

          <div className="mt-8 space-y-6">
            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">Tema visual</label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Haz clic en cualquier tarjeta para cambiar el estilo al instante.
                  </p>
                </div>

                <div className="w-full max-w-xs">
                  <select
                    value={activeTheme}
                    onChange={handleThemeSelectChange}
                    className="w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 py-3 text-sm font-medium text-[var(--app-text)] outline-none transition-colors focus:border-[var(--app-accent)]"
                  >
                    {themeOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {themeOptions.map((option) => {
                  const isSelected = activeTheme === option.value

                  return (
                    <button
                      type="button"
                      key={option.value}
                      onClick={() => applyThemeChoice(option.value)}
                      className={`rounded-2xl border px-4 py-3 text-left transition-all ${
                        isSelected
                          ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] shadow-[0_14px_34px_var(--app-glow)]'
                          : 'border-[color:var(--app-border-soft)] bg-white/5 hover:border-[color:var(--app-border)] hover:bg-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="inline-flex h-4 w-4 shrink-0 rounded-full border border-white/25"
                            style={{
                              background: `linear-gradient(135deg, ${option.swatch} 55%, ${option.bgPreview} 55%)`
                            }}
                          />
                          <p className="text-sm font-semibold text-[var(--app-text)]">{option.label}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {option.badge && !isSelected && (
                            <span className="rounded-full border border-[color:var(--app-border)] px-2 py-0.5 text-[10px] uppercase tracking-[0.18em] text-[var(--app-subtle)]">
                              {option.badge}
                            </span>
                          )}
                          {isSelected && (
                            <span className="rounded-full border border-[color:var(--app-accent)] px-2.5 py-0.5 text-[10px] uppercase tracking-[0.22em] text-[var(--app-accent)]">
                              Activo
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="mt-2 text-xs leading-5 text-[var(--app-muted)]">
                        {option.description}
                      </p>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">
                    Minimizar al abrir Minecraft
                  </label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Minimiza Mango Launcher automaticamente cuando inicia el juego para ahorrar
                    recursos y vuelve a mostrarlo cuando cierras Minecraft.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleMinimizeOnLaunchToggle}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-all ${
                    settings.minimizeOnLaunch
                      ? 'bg-[var(--app-accent)] shadow-[0_10px_26px_var(--app-glow)]'
                      : 'bg-[var(--app-surface-3)]'
                  }`}
                  aria-label="Alternar minimizar al abrir Minecraft"
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.minimizeOnLaunch ? 'translate-x-8' : 'translate-x-1.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">
                    Sonidos de Mango Social
                  </label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Controla el volumen o silencia las alertas de mensajes, solicitudes y amigos
                    conectados sin activar No molestar.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleSocialSoundToggle}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-all ${
                    settings.socialSoundEnabled
                      ? 'bg-[var(--app-accent)] shadow-[0_10px_26px_var(--app-glow)]'
                      : 'bg-[var(--app-surface-3)]'
                  }`}
                  aria-label="Silenciar o activar sonidos de Mango Social"
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.socialSoundEnabled ? 'translate-x-8' : 'translate-x-1.5'
                    }`}
                  />
                </button>
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <div className="mb-2 flex items-center justify-between text-xs text-[var(--app-muted)]">
                    <span>Volumen de efectos sociales</span>
                    <span className="font-semibold text-[var(--app-text)]">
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
                  className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] disabled:opacity-40"
                >
                  Probar sonido
                </button>
              </div>
            </div>

            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">
                    Actualizacion automatica
                  </label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Mantiene Mango Launcher al dia sin que tengas que revisar manualmente cada
                    nueva version.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleAutoUpdateToggle}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-all ${
                    settings.autoUpdate
                      ? 'bg-[var(--app-accent)] shadow-[0_10px_26px_var(--app-glow)]'
                      : 'bg-[var(--app-surface-3)]'
                  }`}
                  aria-label="Alternar actualizacion automatica"
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.autoUpdate ? 'translate-x-8' : 'translate-x-1.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">
                    Mostrar servidor de Minecraft a mis amigos
                  </label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Comparte automaticamente la IP del servidor multijugador en tu presencia social
                    para que tus amigos puedan copiarla o unirse.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleShareServerToggle}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-all ${
                    settings.shareServerAddress
                      ? 'bg-[var(--app-accent)] shadow-[0_10px_26px_var(--app-glow)]'
                      : 'bg-[var(--app-surface-3)]'
                  }`}
                  aria-label="Alternar visibilidad de servidor de Minecraft"
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.shareServerAddress ? 'translate-x-8' : 'translate-x-1.5'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">
                    Confirmaciones de lectura (Visto)
                  </label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Si lo desactivas, tus amigos no veran cuando lees sus mensajes y tu tampoco
                    veras si leyeron los tuyos.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleReadReceiptsToggle}
                  className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-all ${
                    settings.readReceiptsEnabled
                      ? 'bg-[var(--app-accent)] shadow-[0_10px_26px_var(--app-glow)]'
                      : 'bg-[var(--app-surface-3)]'
                  }`}
                  aria-label="Alternar confirmaciones de lectura"
                >
                  <span
                    className={`inline-block h-5 w-5 rounded-full bg-white transition-transform ${
                      settings.readReceiptsEnabled ? 'translate-x-8' : 'translate-x-1.5'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="grid content-start gap-6">
          <section className="rounded-[30px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">Java</p>
                <h3 className="mt-2 text-2xl font-semibold text-[var(--app-text)]">Memoria RAM</h3>
              </div>
              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-white/5 px-3 py-1 text-xs text-[var(--app-muted)]">
                {systemInfo ? `${systemInfo.totalMemoryGb} GB en tu PC` : 'Detectando...'}
              </span>
            </div>

            {systemInfo && (
              <p className="mt-3 text-xs leading-5 text-[var(--app-muted)]">
                Tu equipo cuenta con <strong className="text-[var(--app-text)]">{systemInfo.totalMemoryGb} GB</strong> de
                RAM ({systemInfo.freeMemoryGb} GB libres ahora). El limite seguro recomendado para
                Minecraft es de hasta{' '}
                <strong className="text-[var(--app-text)]">{maxMemorySliderLimit} GB</strong>.
              </p>
            )}

            <div className="mt-6 space-y-5">
              <div className="rounded-[24px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <label className="text-sm font-semibold text-[var(--app-text)]">
                    Memoria minima
                  </label>
                  <span className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-1.5 text-sm font-semibold text-[var(--app-text)]">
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

              <div className="rounded-[24px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
                <div className="mb-4 flex items-center justify-between gap-3">
                  <label className="text-sm font-semibold text-[var(--app-text)]">
                    Memoria maxima
                  </label>
                  <span className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-1.5 text-sm font-semibold text-[var(--app-text)]">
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

          <section className="rounded-[30px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">
                  Almacenamiento
                </p>
                <h3 className="mt-2 text-2xl font-semibold text-[var(--app-text)]">
                  Limpiador de espacio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => void refreshStorage()}
                disabled={isLoadingStorage}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)] disabled:opacity-50"
              >
                {isLoadingStorage ? 'Analizando...' : 'Actualizar'}
              </button>
            </div>

            <p className="mt-3 text-sm leading-6 text-[var(--app-muted)]">
              Elimina logs antiguos, reportes de crash y archivos temporales de modpacks en 1 clic
              sin tocar tus mundos, mods ni capturas.
            </p>

            {storage && (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--app-subtle)]">
                      Total launcher
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[var(--app-text)]">
                      {formatBytes(storage.totalBytes)}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3">
                    <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--app-subtle)]">
                      Espacio liberable
                    </p>
                    <p className="mt-1 text-lg font-semibold text-[var(--app-accent)]">
                      {formatBytes(storage.reclaimableBytes)}
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4 text-xs text-[var(--app-muted)]">
                  <div className="flex items-center justify-between py-1">
                    <span>Logs de instancias</span>
                    <span className="font-medium text-[var(--app-text)]">{formatBytes(storage.logsBytes)}</span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span>Crash reports</span>
                    <span className="font-medium text-[var(--app-text)]">
                      {formatBytes(storage.crashReportsBytes)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <span>Temporales de importacion</span>
                    <span className="font-medium text-[var(--app-text)]">{formatBytes(storage.tempBytes)}</span>
                  </div>
                </div>

                {storage.instances.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                      Peso por instancia
                    </p>
                    <div className="max-h-40 space-y-2 overflow-y-auto pr-1">
                      {storage.instances.map((inst) => {
                        const pct =
                          storage.totalBytes > 0
                            ? Math.min(100, Math.max(4, Math.round((inst.totalBytes / storage.totalBytes) * 100)))
                            : 0
                        return (
                          <div
                            key={inst.id}
                            className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-medium text-[var(--app-text)]">{inst.name}</span>
                              <span className="shrink-0 text-[var(--app-muted)]">
                                {formatBytes(inst.totalBytes)}
                              </span>
                            </div>
                            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                              <div
                                className="h-full rounded-full bg-[var(--app-accent)]"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {cleanFeedback && (
              <div className="mt-4 rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-4 py-3 text-xs font-medium text-[var(--app-text)]">
                {cleanFeedback}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleCleanStorage()}
              disabled={isCleaningStorage}
              className="mt-5 w-full rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] shadow-[0_14px_34px_var(--app-glow)] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
            >
              {isCleaningStorage ? 'Limpiando espacio...' : 'Limpiar logs y temporales (1 clic)'}
            </button>
          </section>

          <section className="rounded-[30px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">Sistema</p>
            <h3 className="mt-2 text-2xl font-semibold text-[var(--app-text)]">Acciones utiles</h3>
            <p className="mt-3 text-sm leading-6 text-[var(--app-muted)]">
              Abre la carpeta principal del launcher o lanza la comprobacion manual de
              actualizaciones cuando quieras verificar una nueva build.
            </p>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => window.api.openDataFolder()}
                className="w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-3 text-sm font-medium text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-3)]"
              >
                Abrir carpeta de datos
              </button>
              <button
                type="button"
                onClick={() => window.api.startDownloadUpdate()}
                className="w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 py-3 text-sm font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)]"
              >
                Buscar actualizaciones
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default SettingsView
