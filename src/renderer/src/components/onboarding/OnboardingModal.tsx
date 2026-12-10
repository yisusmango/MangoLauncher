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
  Languages,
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
import { useI18n, type AppLanguage } from '../../i18n'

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

const THEME_PREVIEWS = [
  { value: 'warm', labelEs: 'Mango', labelEn: 'Mango', badgeEs: 'Default', badgeEn: 'Default', swatch: '#ff9a3c', bg: '#1e1611', surface: '#2b2019' },
  { value: 'emerald', labelEs: 'Esmeralda', labelEn: 'Emerald', swatch: '#10b981', bg: '#0e1c16', surface: '#152a21' },
  { value: 'end', labelEs: 'End', labelEn: 'End', swatch: '#c084fc', bg: '#161023', surface: '#211834' },
  { value: 'diamond', labelEs: 'Diamante', labelEn: 'Diamond', swatch: '#38bdf8', bg: '#0d1a26', surface: '#142738' },
  { value: 'nether', labelEs: 'Nether', labelEn: 'Nether', swatch: '#f43f5e', bg: '#211012', surface: '#31181c' },
  { value: 'dark', labelEs: 'Oscuro', labelEn: 'Dark', swatch: '#7068ff', bg: '#12141b', surface: '#1c1f29' },
  { value: 'light', labelEs: 'Claro', labelEn: 'Light', swatch: '#c76d2d', bg: '#fffaf2', surface: '#f5eadb' }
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
  const { lang, setLang, tr } = useI18n()
  const [step, setStep] = useState<number>(0)

  const STEPS = [
    { id: 0, label: tr('Idioma', 'Language') },
    { id: 1, label: tr('Bienvenida', 'Welcome') },
    { id: 2, label: tr('Tu Cuenta', 'Account') },
    { id: 3, label: tr('Skin y Capas', 'Skin & Capes') },
    { id: 4, label: tr('Estilo y RAM', 'Style & RAM') },
    { id: 5, label: tr('Explora Mango', 'Explore Mango') }
  ]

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

  // Initialize 3D Skin Viewer when Step 3 (Skin & Capes) is active
  useEffect(() => {
    if (step !== 3) {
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
    if (!viewer || step !== 3 || !activeSkin?.skinUrl) return
    void viewer.loadSkin(activeSkin.skinUrl, {
      model: activeSkin.variant === 'slim' ? 'slim' : 'default'
    })
  }, [activeSkin?.skinUrl, activeSkin?.variant, step])

  // Sync cape & elytra onto 3D viewer
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || step !== 3) return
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
    if (!viewer || step !== 3) return
    if (poseMode === 'walk') viewer.animation = new WalkingAnimation()
    else if (poseMode === 'run') viewer.animation = new RunningAnimation()
    else viewer.animation = new IdleAnimation()
  }, [poseMode, step])

  const handleLanguagePick = async (nextLang: AppLanguage) => {
    await setLang(nextLang)
  }

  const handleMicrosoftLogin = async () => {
    if (isLoggingIn) return
    setIsLoggingIn(true)
    setAuthFeedback(null)
    try {
      const newData = await window.api.loginMicrosoft()
      if (newData) {
        setAuthData(newData)
        window.dispatchEvent(new CustomEvent('mango-auth-changed'))
        setAuthFeedback({
          kind: 'success',
          text: tr(
            '¡Sesión de Microsoft iniciada! Cargando tu skin y capas...',
            'Microsoft sign-in complete! Loading your skin and capes...'
          )
        })
        void refreshSkinAndCapes()
      } else {
        setAuthFeedback({
          kind: 'error',
          text: tr(
            'No se completó el inicio de sesión con Microsoft.',
            'Microsoft sign-in was not completed.'
          )
        })
      }
    } catch {
      setAuthFeedback({
        kind: 'error',
        text: tr('Ocurrió un error al conectar con Xbox Live.', 'Error connecting to Xbox Live.')
      })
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
      setAuthFeedback({
        kind: 'success',
        text: tr('Perfil Offline creado correctamente.', 'Offline profile created successfully.')
      })
      void refreshSkinAndCapes()
    } catch {
      setAuthFeedback({
        kind: 'error',
        text: tr('No se pudo crear el perfil Offline.', 'Could not create offline profile.')
      })
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleThemePick = async (themeVal: string) => {
    setSelectedTheme(themeVal)
    onThemeChange(themeVal)
    await window.api.saveSettings({ theme: themeVal })
  }

  const handleRamChange = async (value: number) => {
    setRamMaxGb(value)
    const minVal = Math.min(2, value)
    await window.api.saveSettings({
      javaMinMemory: String(minVal),
      javaMaxMemory: String(value)
    })
  }

  const handleFinish = async () => {
    await window.api.saveSettings({ onboardingCompleted: true })
    onComplete()
  }

  const getAvatarUrl = (acc: UserAccount) => {
    const id = acc.type === 'microsoft' ? acc.uuid : acc.username
    return `https://mc-heads.net/avatar/${id}/48`
  }

  const ramPct = Math.min(100, Math.max(8, Math.round((ramMaxGb / Math.max(2, totalRamGb)) * 100)))

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div
        className="pointer-events-none fixed inset-0 opacity-45"
        style={{
          background: 'radial-gradient(50% 45% at 50% 25%, var(--app-glow) 0%, transparent 100%)'
        }}
      />

      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_32px_90px_rgba(0,0,0,0.55)]">
        {/* Top Header + Step Progress */}
        <div className="border-b border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/50 px-6 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-base">
                🥭
              </span>
              <div>
                <p className="text-xs font-bold tracking-tight text-[var(--app-text)]">Mango Launcher</p>
                <p className="text-[11px] text-[var(--app-subtle)]">
                  {tr(`Paso ${step + 1} de ${STEPS.length}`, `Step ${step + 1} of ${STEPS.length}`)} ·{' '}
                  {STEPS[step].label}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-border)] hover:text-[var(--app-text)]"
            >
              {tr('Saltar', 'Skip')}
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Segmented progress bar */}
          <div className="mt-3.5 grid grid-cols-6 gap-1.5">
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
          {/* STEP 0: LANGUAGE PICKER */}
          {step === 0 && (
            <div className="mx-auto flex max-w-lg flex-col items-center py-4 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[color:var(--app-accent)]/35 bg-[var(--app-accent-soft)] text-[var(--app-accent)] shadow-[0_12px_28px_var(--app-glow)]">
                <Languages className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
                Elige tu idioma / Choose your language
              </h2>
              <p className="mt-1.5 text-xs text-[var(--app-muted)]">
                {tr(
                  'Puedes cambiar el idioma en cualquier momento desde Ajustes.',
                  'You can change the language anytime in Settings.'
                )}
              </p>

              <div className="mt-7 grid w-full gap-3.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => void handleLanguagePick('es')}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-5 transition-all ${
                    lang === 'es'
                      ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]'
                      : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 hover:border-[color:var(--app-border)]'
                  }`}
                >
                  <span className="text-3xl">🇲🇽</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-[var(--app-text)]">Español</span>
                    {lang === 'es' && <Check className="h-4 w-4 text-[var(--app-accent)]" />}
                  </div>
                  <span className="text-[11px] text-[var(--app-muted)]">
                    Interfaz completa en español
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleLanguagePick('en')}
                  className={`flex flex-col items-center gap-2 rounded-2xl border p-5 transition-all ${
                    lang === 'en'
                      ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] ring-1 ring-[var(--app-accent)]'
                      : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 hover:border-[color:var(--app-border)]'
                  }`}
                >
                  <span className="text-3xl">🇺🇸</span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-[var(--app-text)]">English</span>
                    {lang === 'en' && <Check className="h-4 w-4 text-[var(--app-accent)]" />}
                  </div>
                  <span className="text-[11px] text-[var(--app-muted)]">
                    Full launcher interface in English
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* STEP 1: WELCOME */}
          {step === 1 && (
            <div className="flex flex-col items-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl border border-[color:var(--app-accent)]/35 bg-[var(--app-accent-soft)] text-3xl shadow-[0_14px_34px_var(--app-glow)]">
                🥭
              </div>
              <span className="rounded-full border border-[color:var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-3 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[var(--app-accent)]">
                {tr('Bienvenido a Mango Launcher', 'Welcome to Mango Launcher')}
              </span>
              <h2 className="mt-3 text-2xl font-bold tracking-tight text-[var(--app-text)] sm:text-3xl">
                {tr('Tu nueva casa para Minecraft', 'Your new home for Minecraft')}
              </h2>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-[var(--app-muted)] sm:text-sm">
                {tr(
                  'En menos de un minuto dejaremos todo listo: inicia sesión, mira tu skin y capas en 3D, elige tu tema favorito y descubre todo lo que puedes hacer aquí.',
                  'In less than a minute we will set everything up: sign in, preview your 3D skin and official capes, pick your favorite theme, and explore what Mango can do.'
                )}
              </p>

              <div className="mt-6 grid w-full gap-3 text-left sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Layers className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">
                      {tr('Instancias, Mods y .mrpack', 'Instances, Mods & .mrpack')}
                    </h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      {tr(
                        'Vanilla, Fabric, Forge, Quilt y NeoForge con Modrinth integrado en 1 clic.',
                        'Vanilla, Fabric, Forge, Quilt, and NeoForge with 1-click Modrinth integration.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Shirt className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">
                      {tr('Skins 3D y Capas Oficiales', '3D Skins & Official Capes')}
                    </h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      {tr(
                        'Cambia de skin y equipa tus capas de Microsoft con vista previa de Elytra.',
                        'Swap skins and equip your Microsoft capes with live Elytra preview.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Globe className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">
                      {tr('Servidores Quick Join', 'Quick Join Servers')}
                    </h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      {tr(
                        'Ping en vivo con latencia ms y entrada directa al servidor en 1 clic.',
                        'Real-time ping with ms latency and 1-click direct server join.'
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Users className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[var(--app-text)]">
                      {tr('Mango Social y Mundos P2P', 'Mango Social & P2P Worlds')}
                    </h4>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      {tr(
                        'Chat, parties, compartir modpacks y mundos singleplayer en LAN sin abrir puertos.',
                        'Chat, parties, modpack sharing, and P2P LAN worlds without port forwarding.'
                      )}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: ACCOUNT LOGIN */}
          {step === 2 && (
            <div className="mx-auto max-w-md">
              <div className="text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                  <UserCheck className="h-6 w-6" />
                </div>
                <h2 className="text-xl font-bold text-[var(--app-text)]">
                  {tr('Conecta tu cuenta', 'Connect your account')}
                </h2>
                <p className="mt-1 text-xs text-[var(--app-muted)]">
                  {tr(
                    'Inicia sesión ahora para que en el siguiente paso veas tu skin 3D y tus capas oficiales en vivo.',
                    'Sign in now so you can preview your live 3D skin and official capes in the next step.'
                  )}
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
                          ? tr('Cuenta Microsoft · Premium activa', 'Microsoft · Premium active')
                          : tr('Cuenta Offline activa', 'Offline account active')}
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <Check className="h-3.5 w-3.5" />
                    {tr('Lista', 'Ready')}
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
                    ? tr('Abriendo inicio de sesión de Xbox Live...', 'Opening Xbox Live sign-in...')
                    : activeAccount?.type === 'microsoft'
                      ? tr('Volver a iniciar / Cambiar cuenta Microsoft', 'Re-sign in / Switch Microsoft account')
                      : tr('Iniciar sesión con Microsoft', 'Sign in with Microsoft')}
                </button>

                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                  <span className="mx-3 shrink-0 text-[10px] font-semibold uppercase tracking-widest text-[var(--app-subtle)]">
                    {tr('O crea un perfil offline', 'Or create an offline profile')}
                  </span>
                  <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                </div>

                <form onSubmit={(e) => void handleOfflineLogin(e)} className="flex gap-2">
                  <input
                    type="text"
                    value={offlineName}
                    onChange={(e) => setOfflineName(e.target.value)}
                    placeholder={tr('Nombre de usuario...', 'Username...')}
                    disabled={isLoggingIn}
                    className="flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none focus:border-[var(--app-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={isLoggingIn || !offlineName.trim()}
                    className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)] disabled:opacity-50"
                  >
                    {tr('Entrar', 'Sign in')}
                  </button>
                </form>

                <p className="flex items-center justify-center gap-1.5 text-[11px] text-[var(--app-subtle)]">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  {tr(
                    'Tus credenciales se cifran localmente y nunca se comparten.',
                    'Your credentials are encrypted locally and never shared.'
                  )}
                </p>
              </div>
            </div>
          )}

          {/* STEP 3: LIVE 3D SKIN & CAPES */}
          {step === 3 && (
            <div>
              <div className="mb-4 text-center sm:text-left">
                <h2 className="text-xl font-bold text-[var(--app-text)]">
                  {tr('Tu Skin 3D y Capas Oficiales', 'Your 3D Skin & Official Capes')}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                  {tr(
                    'Previsualiza tu personaje en 3D, prueba tus capas de Microsoft y activa el modo Elytra al instante.',
                    'Preview your character in 3D, try on your Microsoft capes, and toggle Elytra mode live.'
                  )}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-[240px_minmax(0,1fr)]">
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
                        {tr('Cargando skin...', 'Loading skin...')}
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
                        {mode === 'walk'
                          ? tr('Caminar', 'Walk')
                          : mode === 'run'
                            ? tr('Correr', 'Run')
                            : tr('Quieto', 'Idle')}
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
                      {capeEquipment === 'elytra' ? 'Elytra' : tr('Capa', 'Cape')}
                    </button>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-4">
                  <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          {tr('Jugador activo', 'Active player')}
                        </p>
                        <p className="mt-0.5 text-base font-bold text-[var(--app-text)]">
                          {activeSkin?.username || activeAccount?.username || tr('Invitado', 'Guest')}
                        </p>
                      </div>
                      {activeSkin?.isMicrosoft ? (
                        <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                          Microsoft
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setStep(2)}
                          className="rounded-lg border border-[color:var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent)]"
                        >
                          {tr('Iniciar sesión', 'Sign in')}
                        </button>
                      )}
                    </div>

                    <div className="mt-4 border-t border-[color:var(--app-border-soft)] pt-3.5">
                      <div className="mb-2.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          <Sparkles className="h-3.5 w-3.5 text-[var(--app-accent)]" />
                          {tr(`Tus Capas Oficiales (${availableCapes.length})`, `Official Capes (${availableCapes.length})`)}
                        </span>
                        {selectedCape && (
                          <button
                            type="button"
                            onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
                            className="text-[11px] font-semibold text-[var(--app-accent)] hover:underline"
                          >
                            {capeEquipment === 'cape'
                              ? tr('Ver como Elytra', 'Preview as Elytra')
                              : tr('Ver como Capa', 'Preview as Cape')}
                          </button>
                        )}
                      </div>

                      {!activeSkin?.isMicrosoft ? (
                        <p className="text-xs leading-relaxed text-[var(--app-muted)]">
                          {tr(
                            'Inicia sesión con una cuenta de Microsoft en el paso anterior para ver y probar todas tus capas oficiales aquí en 3D.',
                            'Sign in with a Microsoft account in the previous step to preview and try on all your official capes in 3D.'
                          )}
                        </p>
                      ) : activeSkin.sessionExpired ? (
                        <div className="space-y-2">
                          <p className="text-xs text-amber-400">
                            {tr(
                              'Tu sesión de Microsoft expiró. Vuelve al paso anterior e inicia sesión para cargar tus capas.',
                              'Your Microsoft session expired. Go back to the previous step and sign in to load your capes.'
                            )}
                          </p>
                          <button
                            type="button"
                            onClick={() => setStep(2)}
                            className="rounded-lg bg-[var(--app-accent)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)]"
                          >
                            {tr('Ir a iniciar sesión', 'Go to sign in')}
                          </button>
                        </div>
                      ) : availableCapes.length === 0 ? (
                        <p className="text-xs text-[var(--app-muted)]">
                          {tr(
                            'Esta cuenta aún no tiene capas desbloqueadas, pero podrás cambiar de skin PNG o importar por username desde la pestaña Skins 3D.',
                            'This account has no unlocked capes yet, but you can upload PNG skins or import by username from the 3D Skins tab.'
                          )}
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
                                    <span className="text-[10px] font-medium text-emerald-400">
                                      {tr('Equipada', 'Equipped')}
                                    </span>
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
                    {tr(
                      'Tip: En la pestaña Skins 3D podrás guardar tu biblioteca local, importar skins por username y aplicarlas directo a Mojang en 1 clic.',
                      'Tip: In the 3D Skins tab you can save a local library, import skins by username, and apply them to Mojang in 1 click.'
                    )}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 4: THEME & RAM */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="text-xl font-bold text-[var(--app-text)]">
                  {tr('Hazlo tuyo', 'Make it yours')}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                  {tr(
                    'Elige el tema visual del launcher (se aplica en vivo) y ajusta la memoria RAM para Minecraft.',
                    'Choose your visual theme (applies live) and set how much RAM Minecraft can use.'
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                <div className="mb-3 flex items-center gap-2">
                  <Palette className="h-4 w-4 text-[var(--app-accent)]" />
                  <span className="text-xs font-bold text-[var(--app-text)]">
                    {tr('Tema Visual', 'Visual Theme')}
                  </span>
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
                            {tr(t.labelEs, t.labelEn)}
                          </span>
                          {isPicked ? (
                            <Check className="h-3 w-3 text-[var(--app-accent)]" />
                          ) : t.badgeEs ? (
                            <span className="text-[9px] font-semibold text-[var(--app-subtle)]">
                              {tr(t.badgeEs, t.badgeEn || t.badgeEs)}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-4">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-[var(--app-accent)]" />
                    <span className="text-xs font-bold text-[var(--app-text)]">
                      {tr('Memoria RAM para Minecraft', 'Minecraft RAM Allocation')}
                    </span>
                  </div>
                  <span className="rounded-md bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-bold tabular-nums text-[var(--app-accent)]">
                    {ramMaxGb} GB / {totalRamGb} GB {tr('en tu PC', 'total')}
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
                  {tr(
                    'Recomendado: 4 GB para Vanilla/Fabric ligero, 6–8 GB para modpacks grandes. Puedes cambiarlo por instancia después.',
                    'Recommended: 4 GB for Vanilla/light Fabric, 6–8 GB for heavy modpacks. You can customize RAM per instance later.'
                  )}
                </p>
              </div>
            </div>
          )}

          {/* STEP 5: READY / FULL SHOWCASE */}
          {step === 5 && (
            <div className="flex flex-col items-center text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)] shadow-[0_12px_28px_var(--app-glow)]">
                <Rocket className="h-7 w-7" />
              </div>
              <h2 className="text-2xl font-bold text-[var(--app-text)]">
                {tr('¡Todo listo para jugar!', 'All set to play!')}
              </h2>
              <p className="mt-1 max-w-md text-xs text-[var(--app-muted)]">
                {tr(
                  'Aquí tienes un resumen rápido de todas las herramientas que ya tienes disponibles en Mango Launcher:',
                  'Here is a quick overview of everything ready for you in Mango Launcher:'
                )}
              </p>

              <div className="mt-5 grid w-full gap-3 text-left sm:grid-cols-2">
                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Layers className="h-4 w-4 text-[var(--app-accent)]" />
                    {tr('Instancias + Detector de Crashes', 'Instances + Crash Detector')}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    {tr(
                      'Arrastra archivos .mrpack, cambia de loader sin perder mundos y actualiza tus mods de Modrinth en 1 clic.',
                      'Drag & drop .mrpack files, switch loaders without losing worlds, and update Modrinth mods in 1 click.'
                    )}
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Globe className="h-4 w-4 text-[var(--app-accent)]" />
                    {tr('Servidores Quick Join', 'Quick Join Servers')}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    {tr(
                      'Guarda tus servidores favoritos, revisa jugadores en vivo y latencia real, y entra directo sin pasar por el menú principal.',
                      'Save favorite servers, check live player counts and real ping, and jump straight in without the main menu.'
                    )}
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Users className="h-4 w-4 text-[var(--app-accent)]" />
                    {tr('Mango Social & World Share P2P', 'Mango Social & P2P World Share')}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    {tr(
                      'Agrega amigos, arma parties, manda tus modpacks por chat y abre tus mundos Singleplayer en LAN P2P sin contratar servidor.',
                      'Add friends, form parties, share modpacks in chat, and host singleplayer worlds over P2P LAN with no server needed.'
                    )}
                  </p>
                </div>

                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-4">
                  <div className="mb-1.5 flex items-center gap-2 text-xs font-bold text-[var(--app-text)]">
                    <Camera className="h-4 w-4 text-[var(--app-accent)]" />
                    {tr('Galería Pro y Estadísticas', 'Pro Gallery & Stats')}
                  </div>
                  <p className="text-[11px] leading-relaxed text-[var(--app-muted)]">
                    {tr(
                      'Copia capturas F2 al portapapeles en 1 clic, revisa tu racha diaria y libera espacio de logs desde Ajustes.',
                      'Copy F2 screenshots in 1 click, track your daily streak, and clean old logs from Settings.'
                    )}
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
            {tr('Anterior', 'Back')}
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
              {tr('Siguiente', 'Next')}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleFinish()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-5 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90"
            >
              {tr('¡Empezar a jugar!', 'Start playing!')}
              <Rocket className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  )
}
