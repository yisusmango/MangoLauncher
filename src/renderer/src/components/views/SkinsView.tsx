import { useEffect, useRef, useState } from 'react'
import { IdleAnimation, RunningAnimation, SkinViewer, WalkingAnimation } from 'skinview3d'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Feather,
  RotateCw,
  Shirt,
  Sparkles,
  Trash2,
  Upload,
  X
} from 'lucide-react'
import { useI18n } from '../../i18n'

interface SavedSkin {
  id: string
  name: string
  variant: 'classic' | 'slim'
  dataUrl: string
  createdAt: number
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

type AnimationMode = 'idle' | 'walk' | 'run' | 'none'
type CapeEquipmentMode = 'cape' | 'elytra'

let cachedSavedSkins: SavedSkin[] | null = null
let cachedActiveSkin: ActiveAccountSkin | null = null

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

export default function SkinsView(): React.JSX.Element {
  const { tr } = useI18n()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const viewerRef = useRef<SkinViewer | null>(null)

  const [savedSkins, setSavedSkins] = useState<SavedSkin[]>(() => cachedSavedSkins ?? [])
  const [activeSkin, setActiveSkin] = useState<ActiveAccountSkin | null>(() => cachedActiveSkin)
  const [selectedSkinId, setSelectedSkinId] = useState<string | null>(null)
  const [selectedCapeId, setSelectedCapeId] = useState<string | null>(() => {
    const active = cachedActiveSkin?.capes?.find((c) => c.state === 'ACTIVE')
    return active ? active.id : null
  })
  const [capeEquipment, setCapeEquipment] = useState<CapeEquipmentMode>('cape')
  const [isCapeMenuOpen, setIsCapeMenuOpen] = useState<boolean>(false)
  const [isApplyingCape, setIsApplyingCape] = useState<boolean>(false)
  const [animationMode, setAnimationMode] = useState<AnimationMode>('walk')
  const [autoRotate, setAutoRotate] = useState<boolean>(true)
  const [usernameImport, setUsernameImport] = useState<string>('')
  const [isBusy, setIsBusy] = useState<boolean>(false)
  const [isApplying, setIsApplying] = useState<boolean>(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error' | 'info'; message: string } | null>(null)

  const selectedSkin = savedSkins.find((skin) => skin.id === selectedSkinId) ?? null
  const previewUrl = selectedSkin?.dataUrl ?? activeSkin?.skinUrl ?? savedSkins[0]?.dataUrl ?? null
  const previewVariant = selectedSkin?.variant ?? activeSkin?.variant ?? savedSkins[0]?.variant ?? 'classic'
  const availableCapes = activeSkin?.capes ?? []
  const selectedCape = availableCapes.find((c) => c.id === selectedCapeId) ?? null

  const showNotice = (kind: 'success' | 'error' | 'info', message: string) => {
    setNotice({ kind, message })
    window.setTimeout(() => {
      setNotice((current) => (current?.message === message ? null : current))
    }, 5500)
  }

  const updateSavedSkins = (list: SavedSkin[]) => {
    cachedSavedSkins = list
    setSavedSkins(list)
  }

  const loadData = async () => {
    window.api
      .getSavedSkins()
      .then((localSkins) => {
        if (Array.isArray(localSkins)) {
          updateSavedSkins(localSkins)
        }
      })
      .catch(() => undefined)

    try {
      const active = await window.api.getActiveMinecraftSkin()
      cachedActiveSkin = active
      setActiveSkin(active)
      const currentActiveCape = active.capes?.find((c) => c.state === 'ACTIVE')
      setSelectedCapeId(currentActiveCape ? currentActiveCape.id : null)
      if (Array.isArray(active.skins)) {
        updateSavedSkins(active.skins)
      }
    } catch (err) {
      console.error('[SkinsView] Error cargando skins:', err)
    }
  }

  useEffect(() => {
    void loadData()
    const handleAuthChanged = () => void loadData()
    window.addEventListener('mango-auth-changed', handleAuthChanged)
    return () => window.removeEventListener('mango-auth-changed', handleAuthChanged)
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const viewer = new SkinViewer({
      canvas,
      width: 280,
      height: 330
    })
    viewer.zoom = 0.85
    viewer.fov = 50
    viewer.autoRotate = true
    viewer.autoRotateSpeed = 0.6
    viewer.animation = new WalkingAnimation()
    viewerRef.current = viewer

    return () => {
      viewer.dispose()
      viewerRef.current = null
    }
  }, [])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !previewUrl) return
    void viewer.loadSkin(previewUrl, {
      model: previewVariant === 'slim' ? 'slim' : 'default'
    })
  }, [previewUrl, previewVariant])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    const capeSource = selectedCape?.dataUrl || selectedCape?.url || null
    if (!capeSource) {
      viewer.loadCape(null)
      return
    }
    void viewer.loadCape(capeSource, { backEquipment: capeEquipment })
  }, [selectedCape, capeEquipment])

  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer) return
    viewer.autoRotate = autoRotate
    if (animationMode === 'idle') {
      viewer.animation = new IdleAnimation()
    } else if (animationMode === 'walk') {
      viewer.animation = new WalkingAnimation()
    } else if (animationMode === 'run') {
      viewer.animation = new RunningAnimation()
    } else {
      viewer.animation = null
    }
  }, [animationMode, autoRotate])

  const handleEquipCape = async (capeId: string | null) => {
    if (isApplyingCape) return
    setIsApplyingCape(true)
    try {
      const res = await window.api.setMinecraftCape(capeId)
      showNotice(res.success ? 'success' : 'error', res.message)
      if (res.success) {
        setActiveSkin((prev) =>
          prev
            ? {
                ...prev,
                capes: prev.capes?.map((c) => ({
                  ...c,
                  state: c.id === capeId ? 'ACTIVE' : 'INACTIVE'
                }))
              }
            : prev
        )
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'No se pudo actualizar la capa.')
    } finally {
      setIsApplyingCape(false)
    }
  }

  const handleImportPng = async () => {
    setIsBusy(true)
    try {
      const result = await window.api.importSkinFile()
      if (result.canceled) return
      if (result.skins) {
        updateSavedSkins(result.skins)
      }
      if (result.skinId) {
        setSelectedSkinId(result.skinId)
      }
      showNotice('success', 'Skin PNG guardada en tu biblioteca.')
    } catch (err: any) {
      showNotice('error', err?.message || 'No se pudo importar la skin PNG.')
    } finally {
      setIsBusy(false)
    }
  }

  const handleImportUsername = async (event: React.FormEvent) => {
    event.preventDefault()
    const trimmed = usernameImport.trim()
    if (!trimmed) return

    setIsBusy(true)
    try {
      const result = await window.api.importSkinByUsername(trimmed)
      updateSavedSkins(result.skins)
      setSelectedSkinId(result.skinId)
      setUsernameImport('')
      showNotice('success', `Skin de ${trimmed} importada a tu biblioteca.`)
    } catch (err: any) {
      showNotice('error', err?.message || 'No se pudo importar la skin por username.')
    } finally {
      setIsBusy(false)
    }
  }

  const handleToggleVariant = async (skin: SavedSkin) => {
    const nextVariant = skin.variant === 'slim' ? 'classic' : 'slim'
    const updated = await window.api.updateSkinVariant(skin.id, nextVariant)
    updateSavedSkins(updated)
  }

  const handleDeleteSkin = async (skin: SavedSkin) => {
    if (!confirm(`¿Eliminar la skin "${skin.name}" de tu biblioteca?`)) return
    const updated = await window.api.deleteSavedSkin(skin.id)
    updateSavedSkins(updated)
    if (selectedSkinId === skin.id) {
      setSelectedSkinId(null)
    }
  }

  const handleApplySkin = async () => {
    if (!selectedSkin) return
    setIsApplying(true)
    try {
      const result = await window.api.applyMinecraftSkin(selectedSkin.id, selectedSkin.variant)
      if (result.success) {
        showNotice('success', result.message)
        const active = await window.api.getActiveMinecraftSkin()
        cachedActiveSkin = active
        setActiveSkin(active)
      } else {
        showNotice('error', result.message)
      }
    } catch (err: any) {
      showNotice('error', err?.message || 'Error al subir la skin a Minecraft.')
    } finally {
      setIsApplying(false)
    }
  }

  return (
    <div className="flex h-full w-full flex-col pb-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
              {tr('Skins 3D', '3D Skins')}
            </h2>
            <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-muted)]">
              {savedSkins.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr(
              'Estudio 3D, biblioteca local y capas oficiales con vista previa de Elytra',
              '3D studio, local library, and official capes with Elytra preview'
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleImportPng()}
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          <Upload className="h-3.5 w-3.5" />
          {tr('Importar PNG', 'Import PNG')}
        </button>
      </div>

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : notice.kind === 'error'
                ? 'border-red-500/30 bg-red-500/15 text-red-300'
                : 'border-sky-500/30 bg-sky-500/15 text-sky-300'
          }`}
        >
          <span>{notice.message}</span>
          <button type="button" onClick={() => setNotice(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <section className="flex flex-col rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                {selectedSkin ? tr('Vista previa', 'Preview') : tr('Skin activa', 'Active skin')}
              </p>
              <p className="truncate text-sm font-bold text-[var(--app-text)]">
                {selectedSkin ? selectedSkin.name : activeSkin?.username || tr('Sin cuenta', 'No account')}
              </p>
            </div>
            {selectedSkin && (
              <button
                type="button"
                onClick={() => setSelectedSkinId(null)}
                className="rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
              >
                {tr('Ver activa', 'View active')}
              </button>
            )}
          </div>

          <div
            className="relative my-3 flex items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)]"
            style={{
              background:
                'radial-gradient(circle at 50% 30%, var(--app-accent-soft) 0%, var(--app-surface-2) 72%)'
            }}
          >
            <canvas ref={canvasRef} className="cursor-grab active:cursor-grabbing" />
            <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/80 backdrop-blur-sm">
              {tr('Arrastra para rotar', 'Drag to rotate')}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <div className="flex items-center gap-0.5 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-1">
              {(['idle', 'walk', 'run', 'none'] as AnimationMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAnimationMode(mode)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    animationMode === mode
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-sm'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {mode === 'idle'
                    ? tr('Quieto', 'Idle')
                    : mode === 'walk'
                      ? tr('Caminar', 'Walk')
                      : mode === 'run'
                        ? tr('Correr', 'Run')
                        : tr('Pausa', 'Pause')}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                autoRotate
                  ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                  : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)]'
              }`}
              title={tr('Activar/desactivar rotación automática', 'Toggle auto-rotate')}
            >
              <RotateCw className="h-3 w-3" />
              {tr('Rotar', 'Rotate')}
            </button>

            <button
              type="button"
              disabled={!selectedCape}
              onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
              className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
                capeEquipment === 'elytra' && selectedCape
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-400'
                  : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
              }`}
              title={tr('Alternar vista previa entre Capa y Elytra', 'Toggle preview between Cape and Elytra')}
            >
              <Feather className="h-3 w-3" />
              {capeEquipment === 'elytra' ? 'Elytra' : tr('Capa', 'Cape')}
            </button>
          </div>

          <div className="mt-4 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                <Sparkles className="h-3 w-3 text-[var(--app-accent)]" />
                {tr(`Capas oficiales (${availableCapes.length})`, `Official capes (${availableCapes.length})`)}
              </span>
              {selectedCape && (
                <button
                  type="button"
                  onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
                  className="text-[11px] font-semibold text-[var(--app-accent)] hover:underline"
                >
                  {capeEquipment === 'cape'
                    ? tr('Ver como Elytra', 'View as Elytra')
                    : tr('Ver como Capa', 'View as Cape')}
                </button>
              )}
            </div>

            {!activeSkin?.isMicrosoft ? (
              <p className="mt-2 text-xs text-[var(--app-muted)]">
                {tr(
                  'Inicia sesión con una cuenta Microsoft para ver y cambiar tus capas oficiales.',
                  'Sign in with a Microsoft account to view and switch your official capes.'
                )}
              </p>
            ) : activeSkin.sessionExpired ? (
              <p className="mt-2 text-xs text-amber-400">
                {tr(
                  'Tu sesión de Microsoft expiró. Vuelve a iniciar sesión en Cuentas (abajo a la izquierda) para cargar y cambiar tus capas oficiales.',
                  'Your Microsoft session expired. Sign in again in Accounts (bottom-left) to load and equip your official capes.'
                )}
              </p>
            ) : availableCapes.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--app-muted)]">
                {tr(
                  'Tu cuenta Microsoft aún no tiene capas desbloqueadas.',
                  'Your Microsoft account does not have any unlocked capes yet.'
                )}
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsCapeMenuOpen((prev) => !prev)}
                    className="flex w-full items-center justify-between gap-2.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-2 text-left text-xs font-medium text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)]"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <CapeThumbnail src={selectedCape?.dataUrl || selectedCape?.url || null} />
                      <span className="truncate">
                        {selectedCape
                          ? `${selectedCape.alias}${selectedCape.state === 'ACTIVE' ? tr(' (Equipada)', ' (Equipped)') : ''}`
                          : tr('Sin capa (Oculta)', 'No cape (Hidden)')}
                      </span>
                    </span>
                    {isCapeMenuOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[var(--app-muted)]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--app-muted)]" />
                    )}
                  </button>

                  {isCapeMenuOpen && (
                    <div className="custom-scrollbar absolute bottom-full left-0 right-0 z-30 mb-1.5 max-h-60 overflow-y-auto rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-1.5 shadow-2xl">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCapeId(null)
                          setIsCapeMenuOpen(false)
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          selectedCapeId === null
                            ? 'bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                            : 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)]'
                        }`}
                      >
                        <CapeThumbnail src={null} />
                        <span className="truncate">{tr('Sin capa (Oculta)', 'No cape (Hidden)')}</span>
                      </button>

                      {availableCapes.map((cape) => {
                        const isSelected = selectedCapeId === cape.id
                        return (
                          <button
                            key={cape.id}
                            type="button"
                            onClick={() => {
                              setSelectedCapeId(cape.id)
                              setIsCapeMenuOpen(false)
                            }}
                            className={`mt-0.5 flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                              isSelected
                                ? 'bg-[var(--app-accent-soft)] font-semibold text-[var(--app-accent)]'
                                : 'text-[var(--app-text)] hover:bg-[var(--app-surface-2)]'
                            }`}
                          >
                            <span className="flex min-w-0 items-center gap-2.5">
                              <CapeThumbnail src={cape.dataUrl || cape.url} />
                              <span className="truncate">{cape.alias}</span>
                            </span>
                            {cape.state === 'ACTIVE' && (
                              <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-400">
                                {tr('Activa', 'Active')}
                              </span>
                            )}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={isApplyingCape}
                  onClick={() => void handleEquipCape(selectedCapeId)}
                  className="w-full rounded-xl border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--app-accent)] transition-all hover:brightness-110 disabled:opacity-50"
                >
                  {isApplyingCape
                    ? tr('Actualizando capa...', 'Updating cape...')
                    : selectedCapeId
                      ? tr('Equipar capa en Microsoft', 'Equip cape on Microsoft')
                      : tr('Quitar capa en Microsoft', 'Remove cape on Microsoft')}
                </button>
              </div>
            )}
          </div>

          {selectedSkin && (
            <div className="mt-3 flex flex-col gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2">
                <span className="text-xs text-[var(--app-muted)]">{tr('Modelo de brazos', 'Arm model')}</span>
                <button
                  type="button"
                  onClick={() => void handleToggleVariant(selectedSkin)}
                  className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)]"
                >
                  {selectedSkin.variant === 'slim' ? 'Alex (Slim)' : 'Steve (Classic)'}
                </button>
              </div>

              <button
                type="button"
                disabled={isApplying || !activeSkin?.isMicrosoft}
                onClick={() => void handleApplySkin()}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {isApplying
                  ? tr('Subiendo skin a Mojang...', 'Uploading skin to Mojang...')
                  : activeSkin?.isMicrosoft
                    ? `${tr('Aplicar a', 'Apply to')} ${activeSkin.username}`
                    : tr('Inicia sesión con Microsoft para aplicar', 'Sign in with Microsoft to apply')}
              </button>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
          <form onSubmit={(e) => void handleImportUsername(e)} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={usernameImport}
              onChange={(e) => setUsernameImport(e.target.value)}
              placeholder={tr(
                'Importar por username de Minecraft (ej. Notch, Dream)...',
                'Import by Minecraft username (e.g. Notch, Dream)...'
              )}
              className="min-w-[220px] flex-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
            />
            <button
              type="submit"
              disabled={isBusy || !usernameImport.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)] hover:text-[var(--app-accent)] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              {tr('Descargar', 'Download')}
            </button>
          </form>

          <div className="flex items-center justify-between border-b border-[color:var(--app-border-soft)] pb-3">
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              {tr('Mi Biblioteca', 'My Library')}
            </h3>
            <span className="text-[11px] text-[var(--app-subtle)]">
              {tr('Haz clic en una skin para previsualizarla', 'Click a skin to preview it')}
            </span>
          </div>

          {savedSkins.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)]/40 px-6 py-16 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                <Shirt className="h-6 w-6" />
              </div>
              <p className="text-sm font-semibold text-[var(--app-text)]">
                {tr('Tu biblioteca está vacía', 'Your library is empty')}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[var(--app-muted)]">
                {tr(
                  'Importa un archivo .png desde tu PC o escribe cualquier username de Minecraft arriba para guardarla aquí.',
                  'Import a .png file from your PC or enter any Minecraft username above to save it here.'
                )}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {savedSkins.map((skin) => {
                const isSelected = selectedSkinId === skin.id
                return (
                  <div
                    key={skin.id}
                    onClick={() => setSelectedSkinId(skin.id)}
                    className={`group relative cursor-pointer rounded-xl border p-3 transition-all ${
                      isSelected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent-soft)] shadow-sm'
                        : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 hover:border-[color:var(--app-border)] hover:bg-[var(--app-surface-2)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={skin.dataUrl}
                        alt={skin.name}
                        className="h-11 w-11 shrink-0 rounded-lg border border-white/10 bg-black/30 object-contain [image-rendering:pixelated]"
                      />
                      <div className="min-w-0 flex-1 pr-4">
                        <p className="truncate text-xs font-semibold text-[var(--app-text)]">{skin.name}</p>
                        <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-[var(--app-subtle)]">
                          {skin.variant === 'slim' ? 'Alex' : 'Steve'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleDeleteSkin(skin)
                      }}
                      title={tr('Eliminar skin', 'Delete skin')}
                      className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-lg text-[var(--app-muted)] opacity-0 transition-all hover:bg-red-500/20 hover:text-red-400 group-hover:opacity-100"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
