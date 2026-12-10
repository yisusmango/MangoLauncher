import { useState, useEffect, useMemo, type DragEvent } from 'react'
import { FolderDown, Layers, Plus, Search, Star, Upload, X } from 'lucide-react'
import InstanceCard, { type MinecraftInstanceItem } from './InstanceCard'
import { getInstanceIconText, resolveInstanceIconSource } from '../../utils/instanceIcons'
import { useI18n } from '../../i18n'

const LOADER_FILTERS = ['Todos', 'Favoritas', 'Vanilla', 'Fabric', 'Forge', 'Quilt', 'NeoForge'] as const
type LoaderFilter = (typeof LOADER_FILTERS)[number]

const EDITABLE_LOADERS = ['Vanilla', 'Fabric', 'Forge', 'Quilt', 'NeoForge'] as const
const QUICK_EMOJIS = ['📦', '🥭', '⚔️', '🧱', '🌿', '🔥', '💎', '🚀', '🧙', '🐉']

function InstancesView(): React.JSX.Element {
  const { tr } = useI18n()
  const [instances, setInstances] = useState<MinecraftInstanceItem[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isDraggingMrpack, setIsDraggingMrpack] = useState<boolean>(false)
  const [isImportingMrpack, setIsImportingMrpack] = useState<boolean>(false)
  const [importNotice, setImportNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)

  const [searchQuery, setSearchQuery] = useState<string>('')
  const [loaderFilter, setLoaderFilter] = useState<LoaderFilter>('Todos')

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
          <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
            {tr('Instancias', 'Instances')}
          </h2>
          <p className="mt-1 text-sm text-[var(--app-muted)]">
            {tr('Gestiona y lanza tus perfiles de Minecraft', 'Manage and launch your Minecraft profiles')}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)]"
            />
          ))}
        </div>
      </div>
    )
  }

  const editIconPreview = resolveInstanceIconSource(editIcon)
  const editIconEmoji = getInstanceIconText(editIcon)

  return (
    <div
      className="relative flex h-full w-full flex-col pb-12"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(event) => void handleDrop(event)}
    >
      {isDraggingMrpack && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="rounded-3xl border-2 border-dashed border-[var(--app-accent)] bg-[var(--app-surface)] px-10 py-8 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
              <FolderDown className="h-6 w-6" />
            </div>
            <p className="text-base font-bold text-[var(--app-text)]">
              {tr('Suelta tu archivo .mrpack aquí', 'Drop your .mrpack file here')}
            </p>
            <p className="mt-1 text-xs text-[var(--app-muted)]">
              {tr(
                'Se creará la instancia automáticamente con su versión, loader y mods',
                'The instance will be created automatically with its version, loader, and mods'
              )}
            </p>
          </div>
        </div>
      )}

      {/* Unified Page Header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
              {tr('Instancias', 'Instances')}
            </h2>
            <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-muted)]">
              {instances.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr('Haz clic en Jugar o doble clic en cualquier tarjeta · Arrastra un', 'Click Play or double-click any card · Drag & drop a')}{' '}
            <span className="font-mono text-[11px] text-[var(--app-text)]">.mrpack</span>{' '}
            {tr('para importar', 'to import')}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            disabled={isImportingMrpack}
            onClick={() => void handleImportMrpackButton()}
            className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-2)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <FolderDown className="h-3.5 w-3.5 text-[var(--app-accent)]" />
            {isImportingMrpack ? tr('Importando...', 'Importing...') : tr('Importar .mrpack', 'Import .mrpack')}
          </button>

          <button
            type="button"
            onClick={handleOpenCreator}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-all hover:opacity-90 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" />
            {tr('Nueva Instancia', 'New Instance')}
          </button>
        </div>
      </div>

      {/* Search & Loader Filters */}
      {instances.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('Buscar por nombre, versión o loader...', 'Search by name, version, or loader...')}
              className="w-full rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] py-2 pl-9 pr-3 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-1">
            {LOADER_FILTERS.map((filter) => {
              const active = loaderFilter === filter
              const label =
                filter === 'Todos'
                  ? tr('Todos', 'All')
                  : filter === 'Favoritas'
                    ? tr('Favoritas', 'Favorites')
                    : filter
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setLoaderFilter(filter)}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    active
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-sm'
                      : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {filter === 'Favoritas' && <Star className="h-3 w-3 fill-current" />}
                  {label}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {importNotice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            importNotice.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : 'border-red-500/30 bg-red-500/15 text-red-300'
          }`}
        >
          <span>{importNotice.message}</span>
          <button type="button" onClick={() => setImportNotice(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Grid / Empty State */}
      <div className="flex-1">
        {instances.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/70 px-6 py-20 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
              <Layers className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-[var(--app-text)]">
              {tr('Aún no tienes instancias', 'No instances yet')}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-[var(--app-muted)]">
              {tr(
                'Crea tu primera instancia con Vanilla, Fabric, Forge, Quilt o NeoForge, o arrastra un archivo .mrpack.',
                'Create your first instance with Vanilla, Fabric, Forge, Quilt, or NeoForge, or drag & drop a .mrpack file.'
              )}
            </p>
            <button
              type="button"
              onClick={handleOpenCreator}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--app-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_12px_28px_var(--app-glow)] transition-transform hover:-translate-y-0.5"
            >
              <Plus className="h-4 w-4" />
              {tr('Crear Primera Instancia', 'Create First Instance')}
            </button>
          </div>
        ) : filteredInstances.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] py-14 text-center">
            <p className="text-sm font-medium text-[var(--app-text)]">
              {tr('No se encontraron instancias con ese filtro', 'No instances match that filter')}
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setLoaderFilter('Todos')
              }}
              className="mt-3 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1.5 text-xs font-semibold text-[var(--app-accent)]"
            >
              {tr('Limpiar filtros', 'Clear filters')}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
          </div>
        )}
      </div>

      {/* Edit Instance Modal */}
      {editingInstance && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-[color:var(--app-border-soft)] px-6 py-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                  {tr('Editar instancia', 'Edit instance')}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-[var(--app-text)]">
                  {editingInstance.name} · {editingInstance.version}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingInstance(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="custom-scrollbar max-h-[68vh] space-y-4 overflow-y-auto p-6">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => void handlePickEditIcon()}
                  className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-2 transition-colors hover:border-[var(--app-accent)]"
                  title={tr('Elegir imagen personalizada', 'Choose custom image')}
                >
                  {editIconPreview ? (
                    <img src={editIconPreview} alt={editName} className="h-full w-full object-contain" />
                  ) : (
                    <span className="text-3xl">{editIconEmoji || '📦'}</span>
                  )}
                </button>
                <div className="flex-1">
                  <label className="block text-xs font-semibold text-[var(--app-muted)]">
                    {tr('Nombre de la instancia', 'Instance name')}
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
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {tr('Subir imagen', 'Upload image')}
                </button>
              </div>

              <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <label className="block text-xs font-semibold text-[var(--app-text)]">
                  {tr(`Loader de Minecraft (${editingInstance.version})`, `Minecraft Loader (${editingInstance.version})`)}
                </label>
                <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                  {tr(
                    'Cambia de loader conservando tus mundos, capturas y configuraciones.',
                    'Switch loaders while keeping your worlds, screenshots, and configs.'
                  )}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {EDITABLE_LOADERS.map((loaderName) => {
                    const active = editLoader.toLowerCase() === loaderName.toLowerCase()
                    return (
                      <button
                        key={loaderName}
                        type="button"
                        onClick={() => setEditLoader(loaderName)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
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
                      {tr(`Versión de ${editLoader}`, `${editLoader} version`)}
                    </label>
                    {isLoadingLoaderVersions ? (
                      <p className="mt-1.5 text-xs text-[var(--app-muted)]">
                        {tr('Buscando versiones compatibles...', 'Finding compatible versions...')}
                      </p>
                    ) : loaderVersionsList.length > 0 ? (
                      <select
                        value={editLoaderVersion}
                        onChange={(e) => setEditLoaderVersion(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-2 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      >
                        {loaderVersionsList.map((item) => (
                          <option key={item.version} value={item.version}>
                            {item.version} {item.stable ? tr('(Estable)', '(Stable)') : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <p className="mt-1.5 text-xs text-amber-400">
                        {tr(
                          `No se encontraron builds de ${editLoader} para Minecraft ${editingInstance.version}.`,
                          `No ${editLoader} builds found for Minecraft ${editingInstance.version}.`
                        )}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--app-text)]">
                      {tr('RAM exclusiva para esta instancia', 'Custom RAM for this instance')}
                    </label>
                    <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
                      {tr(
                        'Si está desactivado, usa la memoria RAM global de Ajustes.',
                        'When off, uses the global RAM setting.'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUseCustomRam((prev) => !prev)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      useCustomRam ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-surface-3)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                        useCustomRam ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {useCustomRam && (
                  <div className="mt-4 space-y-3">
                    <div>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-[var(--app-muted)]">{tr('Memoria mínima', 'Minimum RAM')}</span>
                        <span className="font-semibold tabular-nums text-[var(--app-text)]">{editMinRam} GB</span>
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
                        <span className="text-[var(--app-muted)]">{tr('Memoria máxima', 'Maximum RAM')}</span>
                        <span className="font-semibold tabular-nums text-[var(--app-text)]">{editMaxRam} GB</span>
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

            <div className="flex items-center justify-end gap-2.5 border-t border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/50 px-6 py-4">
              <button
                type="button"
                onClick={() => setEditingInstance(null)}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-3)]"
              >
                {tr('Cancelar', 'Cancel')}
              </button>
              <button
                type="button"
                disabled={isSavingEdit || !editName.trim()}
                onClick={() => void handleSaveEdit()}
                className="rounded-xl bg-[var(--app-accent)] px-5 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isSavingEdit ? tr('Guardando...', 'Saving...') : tr('Guardar cambios', 'Save changes')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default InstancesView
