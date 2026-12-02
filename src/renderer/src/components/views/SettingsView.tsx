import { useEffect, useMemo, useState } from 'react'

interface SettingsState {
  javaMinMemory: string
  javaMaxMemory: string
  theme: string
  autoUpdate: boolean
  shareServerAddress: boolean
  readReceiptsEnabled: boolean
}

interface SettingsViewProps {
  currentTheme?: string
  resolvedTheme?: string
  onThemeChange?: (theme: string) => void
}

const themeOptions = [
  {
    value: 'dark',
    label: 'Oscuro',
    description: 'Contraste fuerte con fondo profundo.'
  },
  {
    value: 'warm',
    label: 'Mango',
    description: 'La paleta insignia del launcher, con tonos mango y ambiente acogedor.'
  },
  {
    value: 'light',
    label: 'Claro',
    description: 'Interfaz suave y mas luminosa.'
  },
  {
    value: 'auto',
    label: 'Automatico',
    description: 'Se adapta al tema del sistema.'
  }
]

function normalizeThemeValue(theme?: string): string {
  switch (theme) {
    case 'dark':
    case 'light':
    case 'warm':
    case 'auto':
      return theme
    case 'calor':
      return 'warm'
    default:
      return 'dark'
  }
}

function SettingsView({
  currentTheme = 'dark',
  resolvedTheme = 'dark',
  onThemeChange
}: SettingsViewProps): React.JSX.Element {
  const [settings, setSettings] = useState<SettingsState>({
    javaMinMemory: '2',
    javaMaxMemory: '4',
    theme: normalizeThemeValue(currentTheme),
    autoUpdate: true,
    shareServerAddress: true,
    readReceiptsEnabled: true
  })

  useEffect(() => {
    const loadSettings = async () => {
      const savedSettings = await window.api.getSettings()

      if (!savedSettings) {
        return
      }

      setSettings({
        javaMinMemory: savedSettings.javaMinMemory ?? '2',
        javaMaxMemory: savedSettings.javaMaxMemory ?? '4',
        theme: normalizeThemeValue(savedSettings.theme),
        autoUpdate: savedSettings.autoUpdate ?? true,
        shareServerAddress: savedSettings.shareServerAddress ?? true,
        readReceiptsEnabled: savedSettings.readReceiptsEnabled ?? true
      })
    }

    void loadSettings()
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

  const handleThemeSelectChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const nextTheme = normalizeThemeValue(event.target.value)
    const nextSettings = { ...settings, theme: nextTheme }

    onThemeChange?.(nextTheme)
    void saveAndApplySettings(nextSettings)
  }

  return (
    <div className="mx-auto w-full max-w-6xl">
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
              Configura la experiencia del launcher con una vista mas limpia, centrada y lista
              para cambiar entre temas, RAM y operaciones del sistema.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-3 xl:min-w-[420px]">
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                Tema activo
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">{activeThemeMeta.label}</p>
            </div>
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                RAM maxima
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">{settings.javaMaxMemory} GB</p>
            </div>
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-white/5 px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                Actualizacion
              </p>
              <p className="mt-2 text-lg font-semibold text-[var(--app-text)]">
                {settings.autoUpdate ? 'Activa' : 'Manual'}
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
                Elige el ambiente visual del launcher y define si Mango se actualiza sin pedirte
                permiso cada vez.
              </p>
            </div>

            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3">
              <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                Tema aplicado
              </p>
              <p className="mt-1 text-sm font-medium text-[var(--app-text)]">
                {resolvedTheme === 'warm'
                  ? 'Mango'
                  : resolvedTheme === 'light'
                    ? 'Claro'
                    : 'Oscuro'}
              </p>
            </div>
          </div>

          <div className="mt-8 space-y-6">
            <div className="rounded-[26px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-xl">
                  <label className="block text-sm font-semibold text-[var(--app-text)]">Tema</label>
                  <p className="mt-1 text-sm text-[var(--app-muted)]">
                    Cambia el estilo visual del launcher. La opcion Mango aplica una paleta mango
                    mas viva y ya no se queda atrapada en el modo oscuro.
                  </p>
                </div>

                <div className="w-full max-w-sm">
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
                    <div
                      key={option.value}
                      className={`rounded-2xl border px-4 py-3 transition-all ${
                        isSelected
                          ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] shadow-[0_14px_34px_var(--app-glow)]'
                          : 'border-[color:var(--app-border-soft)] bg-white/5'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[var(--app-text)]">{option.label}</p>
                        {isSelected && (
                          <span className="rounded-full border border-[color:var(--app-accent)] px-2.5 py-0.5 text-[10px] uppercase tracking-[0.22em] text-[var(--app-accent)]">
                            Activo
                          </span>
                        )}
                      </div>
                      <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
                        {option.description}
                      </p>
                    </div>
                  )
                })}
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
                  onClick={handleAutoUpdateToggle}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full transition-all ${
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
                  onClick={handleShareServerToggle}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full transition-all ${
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
                  onClick={handleReadReceiptsToggle}
                  className={`relative inline-flex h-8 w-14 items-center rounded-full transition-all ${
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

        <div className="grid gap-6">
          <section className="rounded-[30px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-7 shadow-[0_24px_70px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">Java</p>
                <h3 className="mt-2 text-2xl font-semibold text-[var(--app-text)]">Memoria</h3>
              </div>
              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-white/5 px-3 py-1 text-xs text-[var(--app-muted)]">
                Perfil actual
              </span>
            </div>

            <div className="mt-7 space-y-6">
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
                  max="8"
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
                  max="16"
                  value={settings.javaMaxMemory}
                  onChange={(event) => handleMemoryChange('max', event.target.value)}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                />
              </div>
            </div>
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
                onClick={() => window.api.openDataFolder()}
                className="w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-3 text-sm font-medium text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-3)]"
              >
                Abrir carpeta de datos
              </button>
              <button
                onClick={() => window.api.startDownloadUpdate()}
                className="w-full rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] shadow-[0_18px_40px_var(--app-glow)] transition-transform hover:-translate-y-0.5"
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
