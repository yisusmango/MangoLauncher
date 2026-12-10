import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { IdleAnimation, RunningAnimation, SkinViewer, WalkingAnimation } from 'skinview3d'
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Cpu,
  Feather,
  Gamepad2,
  Globe,
  Layers,
  Palette,
  Rocket,
  ShieldCheck,
  Shirt,
  Sparkles,
  UserCheck,
  Users,
  X
} from 'lucide-react'

interface OnboardingModalProps {
  currentTheme: string
  onThemeChange: (theme: string) => void
  onComplete: () => void
}

interface UserAccount {
  type: 'microsoft' | 'offline' | 'premium'
  username: string
  uuid: string
}

interface AuthData {
  selectedId: string | null
  accounts: UserAccount[]
}

interface MinecraftCape {
  id: string
  alias: string
  state: 'ACTIVE' | 'INACTIVE'
  url: string
  dataUrl: string | null
}

interface ActiveAccountSkin {
  hasAccount: boolean
  isMicrosoft: boolean
  username: string | null
  skinUrl: string | null
  variant: 'classic' | 'slim'
  sessionExpired?: boolean
  capes?: MinecraftCape[]
}

const STEPS = [
  { id: 0, label: 'Bienvenida' },
  { id: 1, label: 'Tu Cuenta' },
  { id: 2, label: 'Skin y Capas' },
  { id: 3, label: 'Estilo y RAM' },
  { id: 4, label: 'Explora Mango' }
] as const

const THEME_PREVIEWS = [
  { value: 'warm', label: 'Mango', badge: 'Default', swatch: '#ff9a3c', bg: '#1e1611', surface: '#2b2019' },
  { value: 'emerald', label: 'Esmeralda', swatch: '#10b981', bg: '#0e1c16', surface: '#152a21' },
  { value: 'end', label: 'End', swatch: '#c084fc', bg: '#161023', surface: '#211834' },
  { value: 'diamond', label: 'Diamante', swatch: '#38bdf8', bg: '#0d1a26', surface: '#142738' },
  { value: 'nether', label: 'Nether', swatch: '#f43f5e', bg: '#211012', surface: '#31181c' },
  { value: 'dark', label: 'Oscuro', swatch: '#7068ff', bg: '#12141b', surface: '#1c1f29' },
  { value: 'light', label: 'Claro', swatch: '#c76d2d', bg: '#fffaf2', surface: '#f5eadb' }
]

function CapeThumbnail({ src }: { src: string | null }): React.JSX.Element {
  if (!src) {
    return (
      <span className="inline-flex h-7 w-[18px] shrink-0 items-center justify-center rounded border border-dashed border-[color:var(--app-border)] bg-black/30 text-[9px] text-[var(--app-subtle)]">
        ∅
      </span>
    )
  }
  return (
    <span
      className="inline-block shrink-0 rounded-[3px] border border-white/15 bg-black/40 shadow-sm"
      style={{
        width: '18px',
        height: '28px',
        backgroundImage: `url("${src}")`,
        backgroundSize: '115.2px 57.6px',
        backgroundPosition: '-1.8px -1.8px',
        backgroundRepeat: 'no-repeat',
        imageRendering: 'pixelated'
      }}
    />
  )
}

export default function OnboardingModal({
  currentTheme,
  onThemeChange,
  onComplete
}: OnboardingModalProps): React.JSX.Element {
  const [step, setStep] = useState<number>(0)

  // Auth state
  const [authData, setAuthData] = useState<AuthData>({ selectedId: null, accounts: [] })
  const [offlineName, setOfflineName] = useState('')
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [authFeedback, setAuthFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  // Skin & Capes state
  const [activeSkin, setActiveSkin] = useState<ActiveAccountSkin | null>(null)
  const [isLoadingSkin, setIsLoadingSkin] = useState(false)
  const [selectedCapeId, setSelectedCapeId] = useState<string | null>(null)
  const [capeEquipment, setCapeEquipment] = useState<'cape' | 'elytra'>('cape')
  const [poseMode, setPoseMode] = useState<'walk' | 'run' | 'idle'>('walk')

  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewerRef = useRef<SkinViewer | null>(null)

  // Theme & RAM state
  const [selectedTheme, setSelectedTheme] = useState<string>(currentTheme || 'warm')
  const [totalRamGb, setTotalRamGb] = useState<number>(16)
  const [maxRamLimit, setMaxRamLimit] = useState<number>(16)
  const [ramMaxGb, setRamMaxGb] = useState<number>(4)

  const activeAccount = authData.accounts.find((a) => a.uuid === authData.selectedId) ?? null
  const availableCapes = activeSkin?.capes ?? []
  const selectedCape = availableCapes.find((c) => c.id === selectedCapeId) ?? null

  const refreshSkinAndCapes = async () => {
    setIsLoadingSkin(true)
    try {
      const data = await window.api.getActiveMinecraftSkin()
      setActiveSkin(data)
      const activeCape = data.capes?.find((c) => c.state === 'ACTIVE') ?? data.capes?.[0] ?? null
      setSelectedCapeId(activeCape ? activeCape.id : null)
    } catch (err) {
      console.error('[Onboarding] Error cargando skin:', err)
    } finally {
      setIsLoadingSkin(false)
    }
  }

  useEffect(() => {
    const init = async () => {
      const [auth, sysInfo, savedSettings] = await Promise.all([
        window.api.getAuthData().catch(() => ({ selectedId: null, accounts: [] })),
        window.api.getSystemInfo().catch(() => null),
        window.api.getSettings().catch(() => null)
      ])
      if (auth) setAuthData(auth)
      if (sysInfo) {
        setTotalRamGb(sysInfo.totalMemoryGb)
        const limit = Math.max(2, Math.min(32, sysInfo.recommendedMaxMemoryGb))
        setMaxRamLimit(limit)
        const savedMax = Number(savedSettings?.javaMaxMemory || 4)
        setRamMaxGb(Math.min(limit, Math.max(2, savedMax)))
      }
      if (savedSettings?.theme) {
        setSelectedTheme(savedSettings.theme)
      }
      if (auth?.selectedId) {
        void refreshSkinAndCapes()
      }
    }
    void init()
  }, [])

  // Initialize 3D Skin Viewer when Step 2 (Skin y Capas) is active
  useEffect(() => {
    if (step !== 2) {
      if (viewerRef.current) {
        viewerRef.current.dispose()
        viewerRef.current = null
      }
      return
    }

    const canvas = canvasRef.current
    if (!canvas) return

    const viewer = new SkinViewer({
      canvas,
      width: 220,
      height: 270
    })
    viewer.zoom = 0.85
    viewer.fov = 50
    viewer.autoRotate = true
    viewer.autoRotateSpeed = 0.7
    viewer.animation = new WalkingAnimation()
    viewerRef.current = viewer

    if (activeSkin?.skinUrl) {
      void viewer.loadSkin(activeSkin.skinUrl, {
        model: activeSkin.variant === 'slim' ? 'slim' : 'default'
      })
    }

    return () => {
      viewer.dispose()
      viewerRef.current = null
    }
  }, [step])

  // Sync skin texture onto 3D viewer
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || step !== 2 || !activeSkin?.skinUrl) return
    void viewer.loadSkin(activeSkin.skinUrl, {
      model: activeSkin.variant === 'slim' ? 'slim' : 'default'
    })
  }, [activeSkin?.skinUrl, activeSkin?.variant, step])

  // Sync cape & elytra onto 3D viewer
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || step !== 2) return
    const capeSource = selectedCape?.dataUrl || selectedCape?.url || null
    if (!capeSource) {
      viewer.loadCape(null)
      return
    }
    void viewer.loadCape(capeSource, { backEquipment: capeEquipment })
  }, [selectedCape, capeEquipment, step])

  // Sync pose animation
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || step !== 2) return
    if (poseMode === 'walk') viewer.animation = new WalkingAnimation()
    else if (poseMode === 'run') viewer.animation = new RunningAnimation()
    else viewer.animation = new IdleAnimation()
  }, [poseMode, step])

  const handleMicrosoftLogin = async () => {
    if (isLoggingIn) return
    setIsLoggingIn(true)
    setAuthFeedback(null)
    try {
      const newData = await window.api.loginMicrosoft()
      if (newData) {
        setAuthData(newData)
        window.dispatchEvent(new CustomEvent('mango-auth-changed'))
        setAuthFeedback({ kind: 'success', text: '¡Sesión de Microsoft iniciada! Cargando tu skin y capas...' })
        void refreshSkinAndCapes()
      } else {
        setAuthFeedback({ kind: 'error', text: 'No se completó el inicio de sesión con Microsoft.' })
      }
    } catch {
      setAuthFeedback({ kind: 'error', text: 'Ocurrió un error al conectar con Xbox Live.' })
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleOfflineLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!offlineName.trim() || isLoggingIn) return
    setIsLoggingIn(true)
    setAuthFeedback(null)
    try {
      const newData = await window.api.loginOffline(offlineName.trim())
      setAuthData(newData)
      setOfflineName('')
      window.dispatchEvent(new CustomEvent('mango-auth-changed'))
      setAuthFeedback({ kind: 'success', text: 'Perfil Offline creado correctamente.' })
      void refreshSkinAndCapes()
    } catch {
      setAuthFeedback({ kind: 'error', text: 'No se pudo crear el perfil Offline.' })
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleThemePick = async (themeVal: string) => {
    setSelectedTheme(themeVal)
    onThemeChange(themeVal)
    await window.api.saveSettings({ theme: themeVal } as any)
  }

  const handleRamChange = async (value: number) => {
    setRamMaxGb(value)
    const minVal = Math.min(2, value)
    await window.api.saveSettings({
      javaMinMemory: String(minVal),
      javaMaxMemory: String(value)
    } as any)
  }

  const handleFinish = async () => {
    await window.api.saveSettings({ onboardingCompleted: true } as any)
    onComplete()
  }

  const getAvatarUrl = (acc: UserAccount) => {
    const id = acc.type === 'microsoft' ? acc.uuid : acc.username
    return `https://mc-heads.net/avatar/${id}/48`
  }

  const ramPct = Math.min(100, Math.max(8, Math.round((ramMaxGb / Math.max(2, totalRamGb)) * 100)))

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      {/* Ambient theme glow behind modal */}
      <div
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          background: 'radial-gradient(50% 45% at 50% 25%, var(--app-glow) 0%, transparent 100%)'
        }}
      />

      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_32px_90px_rgba(0,0,0,0.55)]">
        {/* Top Header + Discord-style Step Progress */}
        <div className="border-b border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/50 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-base">
                🥭
              </span>
              <div>
                <p className="text-xs font-bold tracking-tight text-[var(--app-text)]">Mango Launcher</p>
                <p className="text-[11px] text-[var(--app-subtle)]">
                  Paso {step + 1} de {STEPS.length} · {STEPS[step].label}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-border)] hover:text-[var(--app-text)]"
            >
              Saltar
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Segmented progress bar */}
          <div className="mt-3.5 grid grid-cols-5 gap-1.5">
            {STEPS.map((item) => {
              const isDone = item.id < step
              const isCurrent = item.id === step
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStep(item.id)}
                  className="group flex flex-col gap-1 text-left"
                >
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        isDone || isCurrent ? 'w-full bg-[var(--app-accent)]' : 'w-0'
                      }`}
                    />
                  </div>
                </button>
              )
            })}
          </div>
        </div>

        {/* Body Content */}
        <div className="custom-scrollbar flex-1 overflow-y-auto px-6 py-6 sm:px-8">
          {/* STEP 0: WELCOME */}
          {step === 0 && (
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl border border-[color:var(--app-accent)]/35 bg-[var(--app-accent-soft)] text-3xl shadow-[0_14px_34px_var(--app-glow)]">
                🥭
              </div>
              <span className="rounded-full border border-[color:var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[var(--app-accent)]">
                Bienvenido a Mango Launcher
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--app-text)] sm:text-3xl">
                Tu nueva casa para Minecraft
              </h2>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-[var(--app-muted)] sm:text-sm">
                En menos de un minuto dejaremos todo listo: inicia sesión, mira tu skin y capas en 3D, elige tu tema favorito y descubre todo lo que puedes hacer aquí.
              </p>

              <div className="mt-6 grid w-full gap-3 text-left sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Layers className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">Instancias, Mods y .mrpack</h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      Vanilla, Fabric, Forge, Quilt y NeoForge con Modrinth integrado en 1 clic.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Shirt className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">Skins 3D y Capas Oficiales</h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      Cambia de skin y equipa tus capas de Microsoft con vista previa de Elytra.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Globe className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">Servidores Quick Join</h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      Ping en vivo con latencia ms y entrada directa al servidor en 1 clic.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">Mango Social y Mundos P2P</h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      Chat, parties, compartir modpacks y mundos singleplayer en LAN sin abrir puertos.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 1: ACCOUNT LOGIN */}
          {step === 1 && (
            <div className="mx-auto max-w-md">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <UserCheck className="h-6 w-6" />
                </div>
                <h2 className="text-xl font-bold text-[var(--app-text)]">Conecta tu cuenta</h2>
                <p className="mt-1 text-xs text-[var(--app-muted)]">
                  Inicia sesión ahora para que en el siguiente paso veas tu skin 3D y tus capas oficiales en vivo.
                </p>
              </div>

              {activeAccount && (
                <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <img
                      src={getAvatarUrl(activeAccount)}
                      alt={activeAccount.username}
                      className="h-11 w-11 shrink-0 rounded-xl bg-black/30 [image-rendering:pixelated]"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[var(--app-text)]">
                        {activeAccount.username}
                      </p>
                      <p className="text-[11px] font-medium text-emerald-400">
                        {activeAccount.type === 'microsoft'
                          ? 'Cuenta Microsoft · Premium activa'
                          : 'Cuenta Offline activa'}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    Lista
                  </span>
                </div>
              )}

              {authFeedback && (
                <div
                  className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    authFeedback.kind === 'success'
                      ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                      : 'border-red-500/30 bg-red-500/15 text-red-300'
                  }`}
                >
                  {authFeedback.text}
                </div>
              )}

              <div className="mt-5 space-y-4">
                <button
                  type="button"
                  disabled={isLoggingIn}
                  onClick={() => void handleMicrosoftLogin()}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#00a4ef] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:brightness-110 disabled:opacity-50"
                >
                  <Gamepad2 className="h-4.5 w-4.5" />
                  {isLoggingIn
                    ? 'Abriendo inicio de sesión de Xbox Live...'
                    : activeAccount?.type === 'microsoft'
                      ? 'Volver a iniciar / Cambiar cuenta Microsoft'
                      : 'Iniciar sesión con Microsoft'}
                </button>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                  <span className="mx-3 shrink-0 text-[10px] font-semibold uppercase tracking-widest text-[var(--app-subtle)]">
                    O crea un perfil offline
                  </span>
                  <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                </div>

                <form onSubmit={(e) => void handleOfflineLogin(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={offlineName}
                    onChange={(e) => setOfflineName(e.target.value)}
                    placeholder="Nombre de usuario..."
                    disabled={isLoggingIn}
                    className="flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none focus:border-[var(--app-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={isLoggingIn || !offlineName.trim()}
                    className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)] disabled:opacity-50"
                  >
                    Entrar
                  </button>
                </form>

                <p className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--app-subtle)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Tus credenciales se cifran localmente y nunca se comparten.
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: LIVE 3D SKIN & CAPES */}
          {step === 2 && (
            <div>
              <div className="mb-4 text-center sm:text-left">
                <h2 className="text-xl font-bold text-[var(--app-text)]">Tu Skin 3D y Capas Oficiales</h2>
                <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                  Previsualiza tu personaje en 3D, prueba tus capas de Microsoft y activa el modo Elytra al instante.
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-[240px_minmax(0,1fr)]">
                {/* 3D Canvas */}
                <div className="flex flex-col items-center rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-3">
                  <div
                    className="relative flex items-center justify-center overflow-hidden rounded-xl border border-[color:var(--app-border-soft)]"
                    style={{
                      background:
                        'radial-gradient(circle at 50% 35%, var(--app-accent-soft) 0%, var(--app-surface) 75%)'
                    }}
                  >
                    <canvas ref={canvasRef} className="cursor-grab active:cursor-grabbing" />
                    {isLoadingSkin && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white backdrop-blur-xs">
                        Cargando skin...
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 flex w-full items-center justify-center gap-1">
                    {(['walk', 'run', 'idle'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPoseMode(mode)}
                        className={`rounded-lg px-2 py-1 text-[10px] font-semibold transition-colors ${
                          poseMode === mode
                            ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)]'
                            : 'bg-[var(--app-surface)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {mode === 'walk' ? 'Caminar' : mode === 'run' ? 'Correr' : 'Quieto'}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={!selectedCape}
                      onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition-colors disabled:opacity-40 ${
                        capeEquipment === 'elytra' && selectedCape
                          ? 'border-sky-400/50 bg-sky-500/15 text-sky-400'
                          : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-muted)]'
                      }`}
                    >
                      <Feather className="h-3 w-3" />
                      {capeEquipment === 'elytra' ? 'Elytra' : 'Capa'}
                    </button>
                  </div>
                </div>

                {/* Right: Account & Capes */}
                <div className="flex flex-col justify-between gap-4">
                  <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          Jugador activo
                        </p>
                        <p className="mt-0.5 text-base font-bold text-[var(--app-text)]">
                          {activeSkin?.username || activeAccount?.username || 'Invitado'}
                        </p>
                      </div>
                      {activeSkin?.isMicrosoft ? (
                        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          Microsoft
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setStep(1)}
                          className="rounded-lg border border-[color:var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)]"
                        >
                          Iniciar sesión
                        </button>
                      )}
                    </div>

                    <div className="mt-4 border-t border-[color:var(--app-border-soft)] pt-3.5">
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                          Tus Capas Oficiales ({availableCapes.length})
                        </span>
                        {selectedCape && (
                          <button
                            type="button"
                            onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
                            className="text-[11px] font-semibold text-[var(--app-accent)] hover:underline"
                          >
                            Ver como {capeEquipment === 'cape' ? 'Elytra' : 'Capa'}
                          </button>
                        )}
                      </div>

                      {!activeSkin?.isMicrosoft ? (
                        <p className="text-xs leading-relaxed text-[var(--app-muted)]">
                          Inicia sesión con una cuenta de Microsoft en el paso anterior para ver y probar todas tus capas oficiales aquí en 3D.
                        </p>
                      ) : activeSkin.sessionExpired ? (
                        <div className="space-y-2">
                          <p className="text-xs text-amber-400">
                            Tu sesión de Microsoft expiró. Vuelve al paso anterior e inicia sesión para cargar tus capas.
                          </p>
                          <button
                            type="button"
                            onClick={() => setStep(1)}
                            className="rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)]"
                          >
                            Ir a iniciar sesión
                          </button>
                        </div>
                      ) : availableCapes.length === 0 ? (
                        <p className="text-xs text-[var(--app-muted)]">
                          Esta cuenta aún no tiene capas desbloqueadas, pero podrás cambiar de skin PNG o importar por username desde la pestaña Skins 3D.
                        </p>
                      ) : (
                        <div className="custom-scrollbar grid max-h-40 grid-cols-2 gap-2 overflow-y-auto pr-1">
                          {availableCapes.map((cape) => {
                            const isPicked = selectedCapeId === cape.id
                            return (
                              <button
                                key={cape.id}
                                type="button"
                                onClick={() => setSelectedCapeId(cape.id)}
                                className={`flex items-center gap-2.5 rounded-xl border p-2 text-left transition-all ${
                                  isPicked
                                    ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)]'
                                    : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] hover:border-[color:var(--app-border)]'
                                }`}
                              >
                                <CapeThumbnail src={cape.dataUrl || cape.url} />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-[var(--app-text)]">
                                    {cape.alias}
                                  </p>
                                  {cape.state === 'ACTIVE' && (
                                    <span className="text-[10px] font-medium text-emerald-400">Equipada</span>
                                  )}
                                </div>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-[11px] text-[var(--app-subtle)]">
                    Tip: En la pestaña <strong>Skins 3D</strong> podrás guardar tu biblioteca local, importar skins por username y aplicarlas directo a Mojang en 1 clic.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: THEME & RAM */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[var(--app-text)]">Hazlo tuyo</h2>
                <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                  Elige el tema visual del launcher (se aplica en vivo) y ajusta la memoria RAM para Minecraft.
                </p>
              </div>

              {/* Live Theme Grid */}
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[var(--app-accent)]" />
                  <span className="text-xs font-bold text-[var(--app-text)]">Tema Visual</span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {THEME_PREVIEWS.map((t) => {
                    const isPicked = selectedTheme === t.value
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => void handleThemePick(t.value)}
                        className={`flex flex-col overflow-hidden rounded-xl border p-2 text-left transition-all ${
                          isPicked
                            ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]'
                            : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] hover:border-[color:var(--app-border)]'
                        }`}
                      >
                        <div
                          className="mb-1.5 flex h-10 w-full overflow-hidden rounded-md border border-white/10"
                          style={{ backgroundColor: t.bg }}
                        >
                          <div
                            className="flex w-3 flex-col items-center gap-1 border-r border-white/10 py-1"
                            style={{ backgroundColor: t.surface }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: t.swatch }} />
                            <span className="h-1 w-1.5 rounded-full bg-white/20" />
                          </div>
                          <div className="flex flex-1 flex-col justify-between p-1.5">
                            <span className="h-1.5 w-6 rounded-full" style={{ backgroundColor: t.swatch }} />
                            <div className="grid grid-cols-2 gap-1">
                              <span className="h-2.5 rounded" style={{ backgroundColor: t.surface }} />
                              <span className="h-2.5 rounded" style={{ backgroundColor: t.surface }} />
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between px-0.5">
                          <span className="truncate text-[11px] font-semibold text-[var(--app-text)]">
                            {t.label}
                          </span>
                          {isPicked ? (
                            <Check className="h-3 w-3 text-[var(--app-accent)]" />
                          ) : t.badge ? (
                            <span className="text-[9px] font-semibold text-[var(--app-subtle)]">{t.badge}</span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* RAM Slider */}
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-[var(--app-accent)]" />
                    <span className="text-xs font-bold text-[var(--app-text)]">Memoria RAM para Minecraft</span>
                  </div>
                  <span className="rounded-md bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--app-accent)]">
                    {ramMaxGb} GB / {totalRamGb} GB en tu PC
                  </span>
                </div>

                <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                  <div
                    className="h-full rounded-full bg-[var(--app-accent)] transition-all duration-200"
                    style={{ width: `${ramPct}%` }}
                  />
                </div>

                <input
                  type="range"
                  min={2}
                  max={maxRamLimit}
                  value={ramMaxGb}
                  onChange={(e) => void handleRamChange(Number(e.target.value))}
                  className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                />
                <p className="mt-2 text-[11px] text-[var(--app-subtle)]">
                  Recomendado: 4 GB para Vanilla/Fabric ligero, 6–8 GB para modpacks grandes. Puedes cambiarlo por instancia después.
                </p>
              </div>
            </div>
          )}

          {/* STEP 4: READY / FULL SHOWCASE */}
          {step === 4 && (
            <div className="flex flex-col items-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)] shadow-[0_12px_28px_var(--app-glow)]">
                <Rocket className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-bold text-[var(--app-text)]">¡Todo listo para jugar!</h2>
              <p className="mt-1 max-w-md text-xs text-[var(--app-muted)]">
                Aquí tienes un resumen rápido de todas las herramientas que ya tienes disponibles en Mango Launcher:
              </p>

              <div className="mt-5 grid w-full gap-3 text-left sm:grid-cols-2">
                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Layers className="h-4 w-4 text-[var(--app-accent)]" />
                    Instancias + Detector de Crashes
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    Arrastra archivos <span className="font-mono text-[var(--app-text)]">.mrpack</span>, cambia de loader sin perder mundos y actualiza tus mods de Modrinth en 1 clic.
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Globe className="h-4 w-4 text-[var(--app-accent)]" />
                    Servidores Quick Join
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    Guarda tus servidores favoritos, revisa jugadores en vivo y latencia real, y entra directo sin pasar por el menú principal.
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Users className="h-4 w-4 text-[var(--app-accent)]" />
                    Mango Social & World Share P2P
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    Agrega amigos, arma parties, manda tus modpacks por chat y abre tus mundos Singleplayer en LAN P2P sin contratar servidor.
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Camera className="h-4 w-4 text-[var(--app-accent)]" />
                    Galería Pro y Limpiador
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    Copia capturas F2 al portapapeles en 1 clic, compártelas en el chat y libera espacio de logs antiguos desde Ajustes.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between gap-3 border-t border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/50 px-6 py-4">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((prev) => Math.max(0, prev - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] disabled:pointer-events-none disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Anterior
          </button>

          <div className="flex items-center gap-1.5">
            {STEPS.map((item) => (
              <span
                key={item.id}
                className={`h-1.5 rounded-full transition-all ${
                  item.id === step ? 'w-5 bg-[var(--app-accent)]' : 'w-1.5 bg-[var(--app-border)]'
                }`}
              />
            ))}
          </div>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((prev) => Math.min(STEPS.length - 1, prev + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-5 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90"
            >
              Siguiente
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-5 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90"
            >
              ¡Empezar a jugar!
              <Rocket className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
