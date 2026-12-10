import { useEffect, useState } from 'react'
import {
  Check,
  Download,
  ExternalLink,
  FolderOpen,
  Package,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  X
} from 'lucide-react'
import Toast from '../Toast'
import { useI18n } from '../../i18n'

interface ModrinthMod {
  project_id: string
  slug: string
  title: string
  description: string
  icon_url: string
  downloads: number
  author: string
  versions?: string[]
  categories?: string[]
}

interface InstalledMod {
  fileName: string
  isEnabled: boolean
}

interface ModsManagerProps {
  instanceId: string
  instanceVersion: string
  instanceLoader: string
}

type ContentType = 'mod' | 'shader' | 'resourcepack'

function getContentLabels(isEn: boolean): Record<
  ContentType,
  { plural: string; singular: string; explore: string; installed: string; folder: string; placeholder: string }
> {
  return {
    mod: {
      plural: 'Mods',
      singular: 'Mod',
      explore: isEn ? 'Browse Mods' : 'Explorar Mods',
      installed: isEn ? 'Installed' : 'Instalados',
      folder: isEn ? 'Mods folder' : 'Carpeta mods',
      placeholder: isEn ? 'Search mods' : 'Buscar mods'
    },
    shader: {
      plural: 'Shaders',
      singular: 'Shader',
      explore: isEn ? 'Browse Shaders' : 'Explorar Shaders',
      installed: isEn ? 'Installed' : 'Instalados',
      folder: isEn ? 'Shaderpacks folder' : 'Carpeta shaderpacks',
      placeholder: isEn
        ? 'Search shaders (Iris/Oculus installs automatically if missing)'
        : 'Buscar shaders (Iris/Oculus se instala automático si falta)'
    },
    resourcepack: {
      plural: 'Resource Packs',
      singular: 'Resource Pack',
      explore: isEn ? 'Browse Packs' : 'Explorar Packs',
      installed: isEn ? 'Installed' : 'Instalados',
      folder: isEn ? 'Resourcepacks folder' : 'Carpeta resourcepacks',
      placeholder: isEn ? 'Search resource packs' : 'Buscar resource packs'
    }
  }
}

function ModsManager({ instanceId, instanceVersion, instanceLoader }: ModsManagerProps): React.JSX.Element {
  const { isEn, tr } = useI18n()
  const isVanilla = instanceLoader.toLowerCase() === 'vanilla'
  const [contentType, setContentType] = useState<ContentType>(isVanilla ? 'resourcepack' : 'mod')
  const [activeTab, setActiveTab] = useState<'search' | 'installed'>('search')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<ModrinthMod[]>([])
  const [isSearching, setIsSearching] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedMod, setSelectedMod] = useState<ModrinthMod | null>(null)
  const [installingMods, setInstallingMods] = useState<Set<string>>(new Set())
  const [installedMods, setInstalledMods] = useState<InstalledMod[]>([])
  const [isUpdatingAllMods, setIsUpdatingAllMods] = useState(false)
  const [notification, setNotification] = useState<{ msg: string; files?: string[] } | null>(null)

  const contentLabelsMap = getContentLabels(isEn)
  const labels = contentLabelsMap[contentType]
  const isModBlockedByVanilla = isVanilla && contentType === 'mod'

  const normalizeLoader = (loader: string) => {
    const value = loader.toLowerCase()
    if (value.includes('fabric')) return 'fabric'
    if (value.includes('quilt')) return 'quilt'
    if (value.includes('neoforge')) return 'neoforge'
    if (value.includes('forge')) return 'forge'
    if (value.includes('babric')) return 'babric'
    return 'fabric'
  }

  const normalizeVersion = (version: string) => {
    const versionMap: Record<string, string> = {
      '26.1': '1.21.1'
    }
    return versionMap[version] || version
  }

  const loadInstalledMods = async () => {
    if (isModBlockedByVanilla) {
      setInstalledMods([])
      return
    }

    try {
      const files =
        contentType === 'mod'
          ? await window.api.getInstalledMods(instanceId)
          : await window.api.getInstalledContent(instanceId, contentType)
      setInstalledMods(files)
    } catch (err) {
      console.error('Error al cargar contenido instalado', err)
    }
  }

  useEffect(() => {
    void loadInstalledMods()
  }, [instanceId, contentType])

  const performSearch = async (searchTerm: string) => {
    if (isModBlockedByVanilla) {
      setResults([])
      setSelectedMod(null)
      return
    }

    const trimmed = searchTerm.trim()
    setIsSearching(true)
    setError(null)
    setResults([])

    try {
      const data =
        contentType === 'mod'
          ? await window.api.searchMods(trimmed, instanceVersion, instanceLoader)
          : await window.api.searchModrinthContent(trimmed, contentType, instanceVersion)
      setResults(data)
      setSelectedMod(null)
    } catch (err: any) {
      console.error(`Error al buscar ${labels.plural.toLowerCase()}:`, err)
      setError(
        tr(
          `Hubo un error al buscar ${labels.plural.toLowerCase()}. Revisa tu conexión e inténtalo de nuevo.`,
          `There was an error searching ${labels.plural.toLowerCase()}. Check your connection and try again.`
        )
      )
      setSelectedMod(null)
    } finally {
      setIsSearching(false)
    }
  }

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    await performSearch(query)
  }

  useEffect(() => {
    if (isModBlockedByVanilla) {
      setResults([])
      setSelectedMod(null)
      return
    }

    const trimmed = query.trim()
    const timer = setTimeout(() => {
      void performSearch(trimmed)
    }, 350)

    return () => clearTimeout(timer)
  }, [query, instanceVersion, instanceLoader, contentType, isModBlockedByVanilla])

  const handleInstall = async (mod: ModrinthMod) => {
    setInstallingMods((prev) => new Set(prev).add(mod.project_id))

    try {
      if (contentType === 'mod') {
        const result = await window.api.installMod(mod.project_id, instanceId, instanceVersion, instanceLoader)

        if (result.success) {
          await loadInstalledMods()
          const files = result.downloadedFiles || []
          const hasDependencies = files.length > 1

          setNotification({
            msg: hasDependencies
              ? tr('Se descargaron el mod y sus dependencias.', 'Mod and its dependencies downloaded.')
              : tr('Mod instalado correctamente.', 'Mod installed successfully.'),
            files
          })
        } else {
          setError(`Error: ${result.message}`)
        }
      } else {
        const result = await window.api.installModrinthContent(
          mod.project_id,
          instanceId,
          contentType,
          instanceVersion,
          instanceLoader
        )
        if (result.success) {
          await loadInstalledMods()
          setNotification({
            msg: result.message,
            files: result.fileName ? [result.fileName] : undefined
          })
        } else {
          setError(`Error: ${result.message}`)
        }
      }
    } catch (err: any) {
      console.error('Error al instalar:', err)
      setError(tr(`Falló la instalación: ${err.message}`, `Installation failed: ${err.message}`))
    } finally {
      setInstallingMods((prev) => {
        const next = new Set(prev)
        next.delete(mod.project_id)
        return next
      })
    }
  }

  const handleToggleMod = async (fileName: string) => {
    try {
      const result =
        contentType === 'mod'
          ? await window.api.toggleMod(instanceId, fileName)
          : await window.api.toggleContent(instanceId, contentType, fileName)
      if (result.success) {
        await loadInstalledMods()
      }
    } catch (toggleError) {
      console.error('Error al alternar archivo:', toggleError)
    }
  }

  const handleDeleteMod = async (fileName: string) => {
    if (
      !confirm(
        tr(
          `¿Estás seguro de que deseas eliminar ${fileName}?`,
          `Are you sure you want to delete ${fileName}?`
        )
      )
    )
      return

    try {
      const result =
        contentType === 'mod'
          ? await window.api.deleteMod(instanceId, fileName)
          : await window.api.deleteContent(instanceId, contentType, fileName)
      if (result.success) {
        await loadInstalledMods()
      }
    } catch (deleteError) {
      console.error('Error al borrar archivo:', deleteError)
    }
  }

  const formatDownloads = (num: number) => {
    if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`
    if (num >= 1000) return `${(num / 1000).toFixed(1)}K`
    return num.toString()
  }

  const checkIfInstalled = (mod: ModrinthMod) => {
    const baseName = mod.slug || mod.title.split(' ')[0]
    const normalizedSlug = baseName.toLowerCase().replace(/[^a-z0-9]/g, '')

    return installedMods.some((installed) => {
      const normalizedFileName = installed.fileName.toLowerCase().replace(/[^a-z0-9]/g, '')
      return normalizedFileName.includes(normalizedSlug)
    })
  }

  const compatibleResults = results.filter((mod) => {
    if (contentType !== 'mod') return true
    const compatibleVersion = mod.versions?.includes(normalizeVersion(instanceVersion)) ?? true
    const compatibleLoader = mod.categories?.includes(normalizeLoader(instanceLoader)) ?? true
    return compatibleVersion && compatibleLoader
  })

  const installedCount = installedMods.length
  const enabledCount = installedMods.filter((mod) => mod.isEnabled).length

  const handleOpenCurrentFolder = () => {
    if (contentType === 'mod') {
      window.api.openModsFolder(instanceId)
    } else {
      window.api.openContentFolder(instanceId, contentType)
    }
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--app-surface)]">
      {/* Toolbar */}
      <div className="border-b border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/40 px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Content Type Segmented Control */}
          <div className="flex items-center gap-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-1">
            {(['mod', 'shader', 'resourcepack'] as ContentType[]).map((type) => {
              const isSelected = contentType === type
              const disabledForVanilla = isVanilla && type === 'mod'
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => {
                    setContentType(type)
                    setError(null)
                    setSelectedMod(null)
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    isSelected
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-sm'
                      : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]'
                  } ${disabledForVanilla ? 'opacity-45' : ''}`}
                >
                  {contentLabelsMap[type].plural}
                </button>
              )
            })}
          </div>

          {!isModBlockedByVanilla && (
            <div className="flex flex-wrap items-center gap-2">
              {/* Explore vs Installed */}
              <div className="flex items-center gap-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('search')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    activeTab === 'search'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {labels.explore}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('installed')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    activeTab === 'installed'
                      ? 'bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                      : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {labels.installed}
                  <span className="rounded-md bg-[var(--app-surface-2)] px-1.5 py-0.5 text-[10px] tabular-nums">
                    {installedCount}
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleOpenCurrentFolder}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)]"
                title={labels.folder}
              >
                <FolderOpen className="h-3.5 w-3.5" />
                {labels.folder}
              </button>
            </div>
          )}
        </div>

        {isModBlockedByVanilla ? (
          <div className="mt-3 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-4 py-3 text-xs text-[var(--app-muted)]">
            {tr(
              'Esta instancia es Vanilla y no admite mods. Usa Resource Packs o cambia el loader desde el Editor de Instancia.',
              'This instance is Vanilla and does not support mods. Use Resource Packs or switch the loader in the Instance Editor.'
            )}
          </div>
        ) : (
          activeTab === 'search' && (
            <form onSubmit={handleSearch} className="relative mt-3">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--app-subtle)]" />
              <input
                type="text"
                placeholder={`${labels.placeholder} ${tr('para', 'for')} Minecraft ${instanceVersion}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] py-2.5 pl-10 pr-4 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
              />
            </form>
          )
        )}
      </div>

      {error && (
        <div className="px-5 pt-3">
          <div className="flex items-center justify-between rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
            <span>{error}</span>
            <button type="button" onClick={() => setError(null)} className="ml-2 hover:opacity-80">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 overflow-hidden p-4">
        {activeTab === 'search' ? (
          <div className="grid h-full gap-4 lg:grid-cols-[minmax(320px,1.08fr)_minmax(290px,0.92fr)]">
            {/* Search Results List */}
            <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/40">
              <div className="flex items-center justify-between border-b border-[color:var(--app-border-soft)] px-4 py-3">
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  {isSearching
                    ? tr('Buscando en Modrinth...', 'Searching Modrinth...')
                    : `${compatibleResults.length} ${tr('resultados', 'results')}`}
                </span>
                <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-muted)]">
                  {contentType === 'mod' ? normalizeLoader(instanceLoader) : labels.plural}
                </span>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-3">
                {compatibleResults.length === 0 && !isSearching && !error ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--app-border-soft)] px-6 text-center">
                    <Package className="mb-3 h-8 w-8 text-[var(--app-subtle)]" />
                    <p className="text-sm font-semibold text-[var(--app-text)]">
                      {query.trim().length === 0
                        ? tr('Cargando recomendaciones', 'Loading recommendations')
                        : tr('Sin resultados', 'No results')}
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-[var(--app-muted)]">
                      {query.trim().length === 0
                        ? tr(
                            'Buscando contenido popular compatible con tu instancia.',
                            'Finding popular content compatible with your instance.'
                          )
                        : tr('Prueba con otro término de búsqueda.', 'Try another search term.')}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {compatibleResults.map((mod) => {
                      const isSelected = selectedMod?.project_id === mod.project_id
                      const isInstalled = checkIfInstalled(mod)

                      return (
                        <button
                          key={mod.project_id}
                          type="button"
                          onClick={() => setSelectedMod(mod)}
                          className={`w-full rounded-xl border p-3 text-left transition-all ${
                            isSelected
                              ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)]'
                              : isInstalled
                                ? 'border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-500/40'
                                : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] hover:border-[color:var(--app-border)] hover:bg-[var(--app-surface-2)]'
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {mod.icon_url ? (
                              <img
                                src={mod.icon_url}
                                alt={mod.title}
                                className="h-11 w-11 shrink-0 rounded-xl border border-[color:var(--app-border-soft)] bg-black/20 object-cover"
                              />
                            ) : (
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-subtle)]">
                                <Package className="h-5 w-5" />
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <h4 className="truncate text-xs font-bold text-[var(--app-text)]">
                                    {mod.title}
                                  </h4>
                                  <p className="truncate text-[11px] text-[var(--app-subtle)]">
                                    {tr('por', 'by')} {mod.author}
                                  </p>
                                </div>

                                {isInstalled && (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                                    <Check className="h-3 w-3" />
                                    {tr('Instalado', 'Installed')}
                                  </span>
                                )}
                              </div>

                              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--app-muted)]">
                                {mod.description}
                              </p>

                              <div className="mt-2 flex items-center gap-2 text-[10px] text-[var(--app-subtle)]">
                                <span className="inline-flex items-center gap-1 rounded-md bg-[var(--app-surface-2)] px-2 py-0.5 font-medium tabular-nums">
                                  <Download className="h-2.5 w-2.5" />
                                  {formatDownloads(mod.downloads)}
                                </span>
                                <span className="rounded-md bg-[var(--app-surface-2)] px-2 py-0.5 tabular-nums">
                                  {normalizeVersion(instanceVersion)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Detail Panel */}
            <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/40">
              {selectedMod ? (
                <>
                  <div className="border-b border-[color:var(--app-border-soft)] p-4">
                    <div className="flex items-start gap-3.5">
                      {selectedMod.icon_url ? (
                        <img
                          src={selectedMod.icon_url}
                          alt={selectedMod.title}
                          className="h-14 w-14 shrink-0 rounded-2xl border border-[color:var(--app-border-soft)] bg-black/20 object-cover"
                        />
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-subtle)]">
                          <Package className="h-6 w-6" />
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-base font-bold text-[var(--app-text)]">
                          {selectedMod.title}
                        </h2>
                        <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                          {tr('por', 'by')}{' '}
                          <span className="font-medium text-[var(--app-text)]">{selectedMod.author}</span>
                        </p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-muted)]">
                            Modrinth
                          </span>
                          <span className="rounded-md border border-[color:var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-accent)]">
                            {normalizeLoader(instanceLoader)}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="custom-scrollbar flex-1 space-y-3 overflow-y-auto p-4">
                    <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-3.5">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                        {tr('Descripción', 'Description')}
                      </p>
                      <p className="text-xs leading-relaxed text-[var(--app-muted)]">
                        {selectedMod.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5">
                      <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          {tr('Descargas', 'Downloads')}
                        </p>
                        <p className="mt-1 text-sm font-bold tabular-nums text-[var(--app-text)]">
                          {formatDownloads(selectedMod.downloads)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          {tr('Versión', 'Version')}
                        </p>
                        <p className="mt-1 text-sm font-bold tabular-nums text-[var(--app-text)]">
                          {normalizeVersion(instanceVersion)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                          Loader
                        </p>
                        <p className="mt-1 text-sm font-bold capitalize text-[var(--app-text)]">
                          {normalizeLoader(instanceLoader)}
                        </p>
                      </div>
                    </div>

                    <a
                      href={`https://modrinth.com/${contentType === 'mod' ? 'mod' : contentType === 'shader' ? 'shader' : 'resourcepack'}/${selectedMod.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3.5 py-2.5 text-xs font-medium text-[var(--app-accent)] transition-colors hover:border-[color:var(--app-accent)]"
                    >
                      <span className="truncate">modrinth.com/{selectedMod.slug}</span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                    </a>
                  </div>

                  <div className="border-t border-[color:var(--app-border-soft)] bg-[var(--app-surface)]/80 p-4">
                    <button
                      type="button"
                      onClick={() => void handleInstall(selectedMod)}
                      disabled={installingMods.has(selectedMod.project_id) || checkIfInstalled(selectedMod)}
                      className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold transition-all ${
                        checkIfInstalled(selectedMod)
                          ? 'cursor-not-allowed border border-emerald-500/30 bg-emerald-500/15 text-emerald-400'
                          : installingMods.has(selectedMod.project_id)
                            ? 'cursor-not-allowed border border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-muted)]'
                            : 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] hover:opacity-90'
                      }`}
                    >
                      {checkIfInstalled(selectedMod) ? (
                        <>
                          <Check className="h-4 w-4" />
                          {tr('Ya instalado', 'Already installed')}
                        </>
                      ) : installingMods.has(selectedMod.project_id) ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" />
                          {tr('Instalando...', 'Installing...')}
                        </>
                      ) : (
                        <>
                          <Download className="h-4 w-4" />
                          {tr('Instalar', 'Install')} {labels.singular}
                        </>
                      )}
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="text-sm font-bold text-[var(--app-text)]">
                    {tr('Panel de detalle', 'Details panel')}
                  </h3>
                  <p className="mt-1 max-w-xs text-xs leading-relaxed text-[var(--app-muted)]">
                    {tr(
                      'Selecciona un elemento de la lista para ver su descripción, descargas e instalarlo con sus dependencias.',
                      'Select an item from the list to view its description, downloads, and install it with its dependencies.'
                    )}
                  </p>
                </div>
              )}
            </section>
          </div>
        ) : (
          /* Installed Tab — 100% Themed */
          <div className="grid h-full gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
            <section className="flex flex-col justify-between rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/40 p-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                  {tr('Resumen local', 'Local summary')}
                </p>
                <h3 className="mt-1 text-base font-bold text-[var(--app-text)]">
                  {tr('Tus', 'Your')} {labels.plural}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--app-muted)]">
                  {tr(
                    'Activa, desactiva o elimina archivos sin salir del launcher.',
                    'Enable, disable, or delete files without leaving the launcher.'
                  )}
                </p>

                <div className="mt-4 grid gap-2.5">
                  <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-3.5 py-2.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                      {tr('Instalados', 'Installed')}
                    </p>
                    <p className="mt-0.5 text-xl font-bold tabular-nums text-[var(--app-text)]">
                      {installedCount}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                        {tr('Activos', 'Enabled')}
                      </p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-emerald-400">
                        {enabledCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-red-500/20 bg-red-500/5 px-3 py-2.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-red-400">
                        {tr('Inactivos', 'Disabled')}
                      </p>
                      <p className="mt-0.5 text-lg font-bold tabular-nums text-red-400">
                        {installedCount - enabledCount}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {contentType === 'mod' && !isVanilla && (
                <button
                  type="button"
                  disabled={isUpdatingAllMods || enabledCount === 0}
                  onClick={async () => {
                    if (isUpdatingAllMods) return
                    setIsUpdatingAllMods(true)
                    try {
                      const res = await window.api.updateInstanceMods(instanceId, instanceVersion, instanceLoader)
                      await loadInstalledMods()
                      setNotification({
                        msg: res.message,
                        files: res.updatedMods.length > 0 ? res.updatedMods.map((m) => m.newFile) : undefined
                      })
                    } catch (err: any) {
                      setNotification({
                        msg:
                          err?.message ||
                          tr('Error al buscar actualizaciones de mods.', 'Error checking for mod updates.')
                      })
                    } finally {
                      setIsUpdatingAllMods(false)
                    }
                  }}
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--app-accent)] px-3.5 py-2.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_20px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isUpdatingAllMods ? 'animate-spin' : ''}`} />
                  {isUpdatingAllMods
                    ? tr('Actualizando...', 'Updating...')
                    : tr('Actualizar mods (1 clic)', 'Update mods (1-click)')}
                </button>
              )}
            </section>

            <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/40">
              <div className="flex items-center justify-between border-b border-[color:var(--app-border-soft)] px-4 py-3">
                <span className="text-xs font-semibold text-[var(--app-text)]">
                  {tr('Archivos locales', 'Local files')}
                </span>
                <span className="rounded-md bg-[var(--app-surface)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--app-muted)]">
                  {installedCount} {tr('archivos', 'files')}
                </span>
              </div>

              <div className="custom-scrollbar min-h-0 flex-1 overflow-y-auto p-3">
                {installedMods.length === 0 ? (
                  <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--app-border-soft)] px-6 text-center">
                    <Package className="mb-3 h-8 w-8 text-[var(--app-subtle)]" />
                    <h4 className="text-sm font-semibold text-[var(--app-text)]">
                      {tr(
                        `Aún no hay ${labels.plural.toLowerCase()} instalados`,
                        `No ${labels.plural.toLowerCase()} installed yet`
                      )}
                    </h4>
                    <p className="mt-1 max-w-xs text-xs text-[var(--app-muted)]">
                      {tr(
                        `Usa la pestaña ${labels.explore} para buscar contenido compatible.`,
                        `Use the ${labels.explore} tab to browse compatible content.`
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {installedMods.map((mod, index) => (
                      <div
                        key={index}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
                          mod.isEnabled
                            ? 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] hover:border-[color:var(--app-border)]'
                            : 'border-red-500/20 bg-red-500/5 opacity-75'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-[10px] font-bold ${
                              mod.isEnabled
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/25 bg-red-500/10 text-red-400'
                            }`}
                          >
                            {mod.isEnabled ? 'ON' : 'OFF'}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`truncate text-xs font-semibold ${
                                mod.isEnabled
                                  ? 'text-[var(--app-text)]'
                                  : 'text-[var(--app-subtle)] line-through'
                              }`}
                            >
                              {mod.fileName.replace('.disabled', '')}
                            </p>
                            <span
                              className={`text-[10px] font-medium ${
                                mod.isEnabled ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {mod.isEnabled ? tr('Activo', 'Enabled') : tr('Desactivado', 'Disabled')}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleToggleMod(mod.fileName)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                              mod.isEnabled
                                ? 'border-amber-500/25 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20'
                                : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20'
                            }`}
                          >
                            <Power className="h-3 w-3" />
                            {mod.isEnabled ? tr('Desactivar', 'Disable') : tr('Activar', 'Enable')}
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleDeleteMod(mod.fileName)}
                            className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/20 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500/20"
                            title={tr('Eliminar archivo', 'Delete file')}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        )}
      </div>

      {notification && (
        <Toast
          message={notification.msg}
          files={notification.files}
          onClose={() => setNotification(null)}
        />
      )}
    </div>
  )
}

export default ModsManager
