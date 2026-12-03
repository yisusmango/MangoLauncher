import { useEffect, useRef, useState } from 'react'
import { IdleAnimation, RunningAnimation, SkinViewer, WalkingAnimation } from 'skinview3d'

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
    // 1. Cargar biblioteca local al instante (<5ms) para que nunca aparezca en blanco
    window.api
      .getSavedSkins()
      .then((localSkins) => {
        if (Array.isArray(localSkins)) {
          updateSavedSkins(localSkins)
        }
      })
      .catch(() => undefined)

    // 2. Consultar perfil y capas de Mojang en segundo plano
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

  // Inicializar visor 3D (skinview3d)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const viewer = new SkinViewer({
      canvas,
      width: 300,
      height: 350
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

  // Actualizar textura y modelo (Steve / Alex)
  useEffect(() => {
    const viewer = viewerRef.current
    if (!viewer || !previewUrl) return
    void viewer.loadSkin(previewUrl, {
      model: previewVariant === 'slim' ? 'slim' : 'default'
    })
  }, [previewUrl, previewVariant])

  // Actualizar capa y modo Capa / Elytra en el visor 3D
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

  // Actualizar animacion y rotacion automatica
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
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-[var(--app-text)]">Gestor de Skins 3D</h2>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            Previsualiza en 3D, guarda tus skins favoritas y cámbiala en 1 clic sin entrar a minecraft.net
          </p>
        </div>

        <button
          type="button"
          disabled={isBusy}
          onClick={() => void handleImportPng()}
          className="rounded-xl bg-[var(--app-accent)] px-4 py-2.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_12px_28px_var(--app-glow)] transition-transform hover:-translate-y-0.5 disabled:opacity-60"
        >
          + Importar PNG
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'success'
              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-100'
              : notice.kind === 'error'
                ? 'border-red-400/30 bg-red-500/15 text-red-100'
                : 'border-sky-400/30 bg-sky-500/15 text-sky-100'
          }`}
        >
          {notice.message}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[380px_minmax(0,1fr)]">
        {/* Panel izquierdo: Visor 3D */}
        <section className="flex flex-col items-center rounded-3xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.22)]">
          <div className="flex w-full items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                {selectedSkin ? 'Vista previa' : 'Skin actual'}
              </p>
              <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                {selectedSkin ? selectedSkin.name : activeSkin?.username || 'Sin cuenta seleccionada'}
              </p>
            </div>
            {selectedSkin && (
              <button
                type="button"
                onClick={() => setSelectedSkinId(null)}
                className="rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-muted)] hover:text-[var(--app-text)]"
              >
                Ver actual
              </button>
            )}
          </div>

          <div className="relative my-3 flex items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.08),transparent_70%)]">
            <canvas ref={canvasRef} className="cursor-grab active:cursor-grabbing" />
          </div>

          <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
            {(['idle', 'walk', 'run', 'none'] as AnimationMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setAnimationMode(mode)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  animationMode === mode
                    ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/15 text-[var(--app-text)]'
                    : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
                }`}
              >
                {mode === 'idle' ? 'Quieto' : mode === 'walk' ? 'Caminar' : mode === 'run' ? 'Correr' : 'Pausa'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setAutoRotate((prev) => !prev)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                autoRotate
                  ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/15 text-[var(--app-text)]'
                  : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)]'
              }`}
            >
              Rotar
            </button>
            <button
              type="button"
              disabled={!selectedCape}
              onClick={() => setCapeEquipment((prev) => (prev === 'cape' ? 'elytra' : 'cape'))}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                capeEquipment === 'elytra' && selectedCape
                  ? 'border-sky-400/60 bg-sky-500/20 text-sky-100'
                  : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
              }`}
              title="Alternar vista previa entre Capa y Elytra"
            >
              {capeEquipment === 'elytra' ? 'Modo: Elytra' : 'Modo: Capa'}
            </button>
          </div>

          {/* Selector de Capas Oficiales */}
          <div className="mt-4 w-full rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--app-subtle)]">
                Capas oficiales ({availableCapes.length})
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
              <p className="mt-2 text-xs text-[var(--app-muted)]">
                Inicia sesión con una cuenta Microsoft para ver y cambiar tus capas oficiales.
              </p>
            ) : availableCapes.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--app-muted)]">
                Tu cuenta Microsoft aún no tiene capas desbloqueadas.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2.5">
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
                          ? `${selectedCape.alias}${selectedCape.state === 'ACTIVE' ? ' (Equipada)' : ''}`
                          : 'Sin capa (Oculta)'}
                      </span>
                    </span>
                    <span className="text-[10px] text-[var(--app-muted)]">{isCapeMenuOpen ? '▲' : '▼'}</span>
                  </button>

                  {isCapeMenuOpen && (
                    <div className="absolute bottom-full left-0 right-0 z-30 mb-1.5 max-h-60 overflow-y-auto rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-1.5 shadow-2xl">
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
                        <span className="truncate">Sin capa (Oculta)</span>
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
                              <span className="shrink-0 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-200">
                                Activa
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
                    ? 'Actualizando capa...'
                    : selectedCapeId
                      ? 'Equipar capa en Microsoft'
                      : 'Quitar capa en Microsoft'}
                </button>
              </div>
            )}
          </div>

          {selectedSkin && (
            <div className="mt-4 flex w-full flex-col gap-2">
              <div className="flex items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2">
                <span className="text-xs text-[var(--app-muted)]">Modelo de brazos</span>
                <button
                  type="button"
                  onClick={() => void handleToggleVariant(selectedSkin)}
                  className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--app-text)] hover:border-[var(--app-accent)]"
                >
                  {selectedSkin.variant === 'slim' ? 'Alex (Slim)' : 'Steve (Classic)'}
                </button>
              </div>

              <button
                type="button"
                disabled={isApplying || !activeSkin?.isMicrosoft}
                onClick={() => void handleApplySkin()}
                className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-slate-950 transition-all hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isApplying
                  ? 'Subiendo skin a Mojang...'
                  : activeSkin?.isMicrosoft
                    ? `Aplicar a ${activeSkin.username} (Microsoft)`
                    : 'Inicia sesión con Microsoft para aplicar'}
              </button>
            </div>
          )}
        </section>

        {/* Panel derecho: Importar por username + Biblioteca */}
        <section className="flex flex-col gap-5 rounded-3xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
          <form onSubmit={(e) => void handleImportUsername(e)} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={usernameImport}
              onChange={(e) => setUsernameImport(e.target.value)}
              placeholder="Importar skin por username de Minecraft (ej. Notch, Dream)..."
              className="min-w-[220px] flex-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] focus:border-[var(--app-accent)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={isBusy || !usernameImport.trim()}
              className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)] disabled:opacity-50"
            >
              Descargar skin
            </button>
          </form>

          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--app-text)]">
              Mi Biblioteca ({savedSkins.length})
            </h3>
            <span className="text-xs text-[var(--app-muted)]">Haz clic en una skin para previsualizarla</span>
          </div>

          {savedSkins.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)]/40 py-14 text-center">
              <p className="text-sm font-medium text-[var(--app-text)]">Aún no tienes skins guardadas</p>
              <p className="mt-1 max-w-sm text-xs text-[var(--app-muted)]">
                Importa un archivo .png desde tu PC o escribe cualquier username de Minecraft arriba para guardarla aquí.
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
                    className={`group relative cursor-pointer rounded-2xl border p-3 transition-all ${
                      isSelected
                        ? 'border-[var(--app-accent)] bg-[var(--app-accent)]/10 shadow-sm'
                        : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 hover:border-[color:var(--app-border)]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <img
                        src={skin.dataUrl}
                        alt={skin.name}
                        className="h-12 w-12 rounded-xl border border-white/10 bg-black/30 object-contain [image-rendering:pixelated]"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[var(--app-text)]">{skin.name}</p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-wider text-[var(--app-muted)]">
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
                      title="Eliminar skin"
                      className="absolute right-2 top-2 rounded-lg px-1.5 py-0.5 text-[10px] text-[var(--app-muted)] opacity-0 transition-opacity hover:bg-red-500/20 hover:text-red-200 group-hover:opacity-100"
                    >
                      ✕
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
