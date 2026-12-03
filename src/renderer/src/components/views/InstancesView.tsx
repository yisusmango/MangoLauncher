import { useState, useEffect, useMemo, type DragEvent } from 'react'
import InstanceCard, { type MinecraftInstanceItem } from './InstanceCard'
import { getInstanceIconText, resolveInstanceIconSource } from '../../utils/instanceIcons'

const LOADER_FILTERS = ['Todos', 'Favoritas', 'Vanilla', 'Fabric', 'Forge', 'Quilt', 'NeoForge'] as const
type LoaderFilter = (typeof LOADER_FILTERS)[number]

const EDITABLE_LOADERS = ['Vanilla', 'Fabric', 'Forge', 'Quilt', 'NeoForge'] as const
const QUICK_EMOJIS = ['📦', '🥭', '⚔️', '🧱', '🌿', '🔥', '💎', '🚀', '🧙', '🐉']

function InstancesView(): React.JSX.Element {
  const [instances, setInstances] = useState<MinecraftInstanceItem[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isDraggingMrpack, setIsDraggingMrpack] = useState<boolean>(false)
  const [isImportingMrpack, setIsImportingMrpack] = useState<boolean>(false)
  const [importNotice, setImportNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)

  // Organizacion: busqueda y filtro
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [loaderFilter, setLoaderFilter] = useState<LoaderFilter>('Todos')

  // Editor de instancia
  const [editingInstance, setEditingInstance] = useState<MinecraftInstanceItem | null>(null)
  const [editName, setEditName] = useState<string>('')
  const [editIcon, setEditIcon] = useState<string>('📦')
  const [editLoader, setEditLoader] = useState<string>('Vanilla')
  const [editLoaderVersion, setEditLoaderVersion] = useState<string>('')
  const [loaderVersionsList, setLoaderVersionsList] = useState<Array<{ version: string; stable: boolean }>>([])
  const [isLoadingLoaderVersions, setIsLoadingLoaderVersions] = useState<boolean>(false)
  const [useCustomRam, setUseCustomRam] = useState<boolean>(false)
  const [editMinRam, setEditMinRam] = useState<string>('2')
  const [editMaxRam, setEditMaxRam] = useState<string>('4')
  const [maxSystemRamLimit, setMaxSystemRamLimit] = useState<number>(16)
  const [isSavingEdit, setIsSavingEdit] = useState<boolean>(false)

  useEffect(() => {
    const loadInstances = async (): Promise<void> => {
      try {
        const loadedInstances = await window.api.getInstances()
        setInstances(loadedInstances)
      } catch (error) {
        console.error('Error loading instances:', error)
      } finally {
        setIsLoading(false)
      }
    }
    void loadInstances()
    void window.api
      .getSystemInfo()
      .then((info) => {
        if (info?.recommendedMaxMemoryGb) {
          setMaxSystemRamLimit(Math.max(4, Math.min(32, info.recommendedMaxMemoryGb)))
        }
      })
      .catch(() => undefined)

    const interval = setInterval(loadInstances, 5000)
    return () => clearInterval(interval)
  }, [])

  // Cargar versiones del loader cuando cambia en el modal de edicion
  useEffect(() => {
    if (!editingInstance) return
    const normalized = editLoader.toLowerCase()
    if (normalized === 'vanilla') {
      setLoaderVersionsList([])
      setEditLoaderVersion('')
      return
    }

    let cancelled = false
    const fetchVersions = async () => {
      setIsLoadingLoaderVersions(true)
      try {
        let list: Array<{ version: string; stable: boolean }> = []
        if (normalized === 'fabric') {
          list = await window.api.getFabricLoaders(editingInstance.version)
        } else if (normalized === 'forge') {
          list = await window.api.getForgeLoaders(editingInstance.version)
        } else if (normalized === 'quilt') {
          list = await window.api.getQuiltLoaders(editingInstance.version)
        } else if (normalized === 'neoforge') {
          list = await window.api.getNeoForgeLoaders(editingInstance.version)
        }
        if (cancelled) return
        setLoaderVersionsList(list)
        if (list.length > 0) {
          const keepCurrent = list.some((item) => item.version === editLoaderVersion)
          if (!keepCurrent) {
            const preferred = list.find((item) => item.stable) || list[0]
            setEditLoaderVersion(preferred.version)
          }
        } else {
          setEditLoaderVersion('')
        }
      } catch (error) {
        console.error('Error cargando versiones del loader:', error)
        if (!cancelled) {
          setLoaderVersionsList([])
        }
      } finally {
        if (!cancelled) setIsLoadingLoaderVersions(false)
      }
    }

    void fetchVersions()
    return () => {
      cancelled = true
    }
  }, [editingInstance?.id, editingInstance?.version, editLoader])

  const filteredInstances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return [...instances]
      .filter((inst) => {
        if (loaderFilter === 'Favoritas' && !inst.pinned) return false
        if (
          loaderFilter !== 'Todos' &&
          loaderFilter !== 'Favoritas' &&
          (inst.loader || 'Vanilla').toLowerCase() !== loaderFilter.toLowerCase()
        ) {
          return false
        }
        if (!q) return true
        return (
          inst.name.toLowerCase().includes(q) ||
          inst.version.toLowerCase().includes(q) ||
          (inst.loader || 'Vanilla').toLowerCase().includes(q)
        )
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1
        }
        return 0
      })
  }, [instances, searchQuery, loaderFilter])

  const showImportNotice = (kind: 'success' | 'error', message: string) => {
    setImportNotice({ kind, message })
    window.setTimeout(() => {
      setImportNotice((current) => (current?.message === message ? null : current))
    }, 6000)
  }

  const openEditModal = (inst: MinecraftInstanceItem) => {
    setEditingInstance(inst)
    setEditName(inst.name)
    setEditIcon(inst.icon || '📦')
    setEditLoader(inst.loader || 'Vanilla')
    setEditLoaderVersion(inst.loaderVersion || '')
    const hasCustom = Boolean(inst.javaMaxMemory || inst.javaMinMemory)
    setUseCustomRam(hasCustom)
    setEditMinRam(inst.javaMinMemory || '2')
    setEditMaxRam(inst.javaMaxMemory || '4')
  }

  const handlePickEditIcon = async () => {
    const selected = await window.api.selectInstanceIcon()
    if (selected) {
      setEditIcon(selected)
    }
  }

  const handleSaveEdit = async () => {
    if (!editingInstance || isSavingEdit) return
    const trimmedName = editName.trim()
    if (!trimmedName) return

    setIsSavingEdit(true)
    try {
      const updated = await window.api.updateInstance({
        id: editingInstance.id,
        name: trimmedName,
        icon: editIcon,
        loader: editLoader,
        loaderVersion: editLoader.toLowerCase() === 'vanilla' ? null : editLoaderVersion || null,
        javaMinMemory: useCustomRam ? editMinRam : null,
        javaMaxMemory: useCustomRam ? editMaxRam : null
      })
      setInstances(updated)
      setEditingInstance(null)
      showImportNotice('success', `Instancia "${trimmedName}" actualizada correctamente.`)
    } catch (error: any) {
      showImportNotice('error', error?.message || 'No se pudo actualizar la instancia.')
    } finally {
      setIsSavingEdit(false)
    }
  }

  const handleTogglePin = async (inst: MinecraftInstanceItem) => {
    try {
      const updated = await window.api.updateInstance({
        id: inst.id,
        pinned: !inst.pinned
      })
      setInstances(updated)
    } catch (error) {
      console.error('Error fijando instancia:', error)
    }
  }

  const handleImportMrpackButton = async (): Promise<void> => {
    if (isImportingMrpack) return
    setIsImportingMrpack(true)
    try {
      const result = await window.api.selectAndImportMrpack()
      if (result.canceled) return
      if (Array.isArray(result.instances)) {
        setInstances(result.instances)
      }
      showImportNotice(
        'success',
        `Modpack "${result.instanceName || 'Importado'}" listo (${result.installedFiles ?? 0} archivos instalados).`
      )
    } catch (error: any) {
      showImportNotice('error', error?.message || 'No se pudo importar el archivo .mrpack.')
    } finally {
      setIsImportingMrpack(false)
    }
  }

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (!isDraggingMrpack) setIsDraggingMrpack(true)
  }

  const handleDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setIsDraggingMrpack(false)
  }

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDraggingMrpack(false)
    if (isImportingMrpack) return

    const droppedFile = event.dataTransfer.files?.[0]
    if (!droppedFile) return

    const filePath = window.api.getPathForFile ? window.api.getPathForFile(droppedFile) : ''
    if (!filePath) {
      showImportNotice('error', 'No se pudo leer la ruta del archivo arrastrado.')
      return
    }

    setIsImportingMrpack(true)
    try {
      const result = await window.api.importMrpackFile(filePath)
      if (Array.isArray(result.instances)) {
        setInstances(result.instances)
      }
      showImportNotice(
        'success',
        `Modpack "${result.instanceName || 'Importado'}" importado (${result.installedFiles ?? 0} archivos).`
      )
    } catch (error: any) {
      showImportNotice('error', error?.message || 'El archivo arrastrado no es un .mrpack valido.')
    } finally {
      setIsImportingMrpack(false)
    }
  }

  const handleDelete = async (id: string): Promise<void> => {
    const confirmDelete = confirm('¿Estás seguro que deseas eliminar esta instancia? Se borrarán todos sus archivos.')
    if (!confirmDelete) return
    try {
      const updatedInstances = await window.api.deleteInstance(id)
      setInstances(updatedInstances)
    } catch (error) {
      console.error('Error deleting instance:', error)
    }
  }

  const handleOpenCreator = () => {
    if (window.api && window.api.openCreateInstanceWindow) {
      window.api.openCreateInstanceWindow()
    }
  }

  if (isLoading) {
    return (
      <div className="w-full">
        <div className="mb-6">
          <h2 className="mb-2 text-2xl font-bold text-[var(--app-text)]">Instancias</h2>
          <p className="text-[var(--app-muted)]">Gestiona y lanza tus instancias de Minecraft</p>
        </div>
        <div className="flex items-center justify-center py-12">
          <p className="text-[var(--app-muted)]">Cargando instancias...</p>
        </div>
      </div>
    )
  }

  const editIconPreview = resolveInstanceIconSource(editIcon)
  const editIconEmoji = getInstanceIconText(editIcon)

  return (
    <div
      className="relative w-full h-full flex flex-col"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(event) => void handleDrop(event)}
    >
      {isDraggingMrpack && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-2xl border-2 border-dashed border-[var(--app-accent)] bg-black/70 backdrop-blur-sm">
          <div className="text-center">
            <p className="text-lg font-bold text-[var(--app-text)]">Suelta tu archivo .mrpack aquí</p>
            <p className="mt-1 text-sm text-[var(--app-muted)]">
              Se creará la instancia automáticamente con su versión, loader y mods
            </p>
          </div>
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="mb-1 text-2xl font-bold text-[var(--app-text)]">Instancias</h2>
          <p className="text-sm text-[var(--app-muted)]">
            Doble clic para jugar · Arrastra un archivo <span className="font-mono text-xs">.mrpack</span> para importarlo
          </p>
        </div>

        <button
          type="button"
          disabled={isImportingMrpack}
          onClick={() => void handleImportMrpackButton()}
          className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] transition-all hover:border-[var(--app-accent)] hover:bg-[var(--app-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isImportingMrpack ? 'Importando .mrpack...' : 'Importar .mrpack'}
        </button>
      </div>

      {instances.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar instancia por nombre o versión..."
            className="w-full sm:max-w-xs rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            {LOADER_FILTERS.map((filter) => {
              const active = loaderFilter === filter
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setLoaderFilter(filter)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-all ${
                    active
                      ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-muted)] hover:border-[color:var(--app-border)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {filter === 'Favoritas' ? '★ Favoritas' : filter}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {importNotice && (
        <div
          className={`mb-4 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            importNotice.kind === 'success'
              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-100'
              : 'border-red-400/30 bg-red-500/15 text-red-100'
          }`}
        >
          {importNotice.message}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-2 pb-4">
        {instances.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/60 py-20">
            <span className="text-6xl mb-4">📦</span>
            <p className="mb-6 text-lg text-[var(--app-muted)]">No tienes ninguna instancia instalada</p>
            <button
              onClick={handleOpenCreator}
              className="rounded-lg bg-[var(--app-accent)] px-6 py-2.5 font-semibold text-[var(--app-accent-contrast)] shadow-[0_14px_32px_var(--app-glow)] transition-transform duration-200 hover:-translate-y-0.5"
            >
              Crear Nueva Instancia
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-6">
            {filteredInstances.map((instance) => (
              <InstanceCard
                key={instance.id}
                instance={instance}
                onDelete={handleDelete}
                onEdit={() => openEditModal(instance)}
                onTogglePin={() => void handleTogglePin(instance)}
                onConfigure={() => {
                  if (window.api && window.api.openModsManagerWindow) {
                    window.api.openModsManagerWindow(instance.id, instance.name, instance.version, instance.loader)
                  }
                }}
              />
            ))}

            <button
              onClick={handleOpenCreator}
              className="group flex h-48 w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/60 transition-colors duration-200 hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-2)]"
            >
              <span className="text-3xl text-[var(--app-subtle)] transition-colors group-hover:text-[var(--app-accent)]">+</span>
              <span className="text-sm font-medium text-[var(--app-muted)] group-hover:text-[var(--app-accent)]">
                Añadir Instancia
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Modal Editor de Instancia */}
      {editingInstance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[28px] border border-[color:var(--app-border)] bg-[var(--app-surface)] p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[color:var(--app-border-soft)] pb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                  Editor de instancia
                </p>
                <h3 className="mt-1 text-xl font-semibold text-[var(--app-text)]">
                  {editingInstance.name} · {editingInstance.version}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingInstance(null)}
                className="rounded-xl p-2 text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 space-y-5 max-h-[70vh] overflow-y-auto pr-1">
              {/* Nombre e Icono */}
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => void handlePickEditIcon()}
                  className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-2 transition-colors hover:border-[var(--app-accent)]"
                  title="Elegir imagen personalizada"
                >
                  {editIconPreview ? (
                    <img src={editIconPreview} alt={editName} className="h-full w-full object-contain" />
                  ) : (
                    <span className="text-3xl">{editIconEmoji || '📦'}</span>
                  )}
                </button>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[var(--app-muted)]">
                    Nombre de la instancia
                  </label>
                  <input
                    type="text"
                    value={editName}
                    maxLength={64}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-sm text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setEditIcon(emoji)}
                    className={`rounded-lg border px-2 py-1 text-base transition-colors ${
                      editIcon === emoji
                        ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)]'
                        : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] hover:border-[color:var(--app-border)]'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handlePickEditIcon()}
                  className="ml-auto rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1 text-xs font-medium text-[var(--app-text)] hover:border-[var(--app-accent)]"
                >
                  Subir imagen...
                </button>
              </div>

              {/* Cambio de Loader */}
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <label className="block text-xs font-semibold text-[var(--app-text)]">
                  Loader de Minecraft ({editingInstance.version})
                </label>
                <p className="mt-1 text-xs text-[var(--app-muted)]">
                  Cambia entre Vanilla, Fabric, Forge, Quilt o NeoForge manteniendo tus mundos y capturas.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  {EDITABLE_LOADERS.map((loaderName) => {
                    const active = editLoader.toLowerCase() === loaderName.toLowerCase()
                    return (
                      <button
                        key={loaderName}
                        type="button"
                        onClick={() => setEditLoader(loaderName)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                          active
                            ? 'border-[color:var(--app-accent)] bg-[var(--app-accent)] text-[var(--app-accent-contrast)]'
                            : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
                        }`}
                      >
                        {loaderName}
                      </button>
                    )
                  })}
                </div>

                {editLoader.toLowerCase() !== 'vanilla' && (
                  <div className="mt-3">
                    <label className="block text-[11px] font-medium text-[var(--app-subtle)]">
                      Versión de {editLoader}
                    </label>
                    {isLoadingLoaderVersions ? (
                      <p className="mt-1.5 text-xs text-[var(--app-muted)]">Buscando versiones compatibles...</p>
                    ) : loaderVersionsList.length > 0 ? (
                      <select
                        value={editLoaderVersion}
                        onChange={(e) => setEditLoaderVersion(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-2 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      >
                        {loaderVersionsList.map((item) => (
                          <option key={item.version} value={item.version}>
                            {item.version} {item.stable ? '(Estable)' : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="mt-1.5 text-xs text-amber-300">
                        No se encontraron builds de {editLoader} para Minecraft {editingInstance.version}.
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* RAM personalizada por instancia */}
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text)]">
                      RAM exclusiva para esta instancia
                    </label>
                    <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                      Si está desactivado, usa la memoria RAM global de Ajustes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUseCustomRam((prev) => !prev)}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-all ${
                      useCustomRam ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-surface-3)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                        useCustomRam ? 'translate-x-6' : 'translate-x-1.5'
                      }`}
                    />
                  </button>
                </div>

                {useCustomRam && (
                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-[var(--app-muted)]">Memoria mínima</span>
                        <span className="font-semibold text-[var(--app-text)]">{editMinRam} GB</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max={String(Math.min(8, maxSystemRamLimit))}
                        value={editMinRam}
                        onChange={(e) => {
                          const v = Number(e.target.value)
                          setEditMinRam(String(v))
                          if (v > Number(editMaxRam)) setEditMaxRam(String(v))
                        }}
                        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-[var(--app-muted)]">Memoria máxima</span>
                        <span className="font-semibold text-[var(--app-text)]">{editMaxRam} GB</span>
                      </div>
                      <input
                        type="range"
                        min="2"
                        max={String(maxSystemRamLimit)}
                        value={editMaxRam}
                        onChange={(e) => {
                          const v = Number(e.target.value)
                          setEditMaxRam(String(v))
                          if (v < Number(editMinRam)) setEditMinRam(String(v))
                        }}
                        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-[var(--app-surface-3)] accent-[var(--app-accent)]"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-[color:var(--app-border-soft)] pt-4">
              <button
                type="button"
                onClick={() => setEditingInstance(null)}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] hover:bg-[var(--app-surface-3)]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isSavingEdit || !editName.trim()}
                onClick={() => void handleSaveEdit()}
                className="rounded-xl bg-[var(--app-accent)] px-5 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_10px_28px_var(--app-glow)] disabled:opacity-50"
              >
                {isSavingEdit ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default InstancesView
