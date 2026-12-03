import { useEffect, useMemo, useState } from 'react'
import Toast from '../Toast'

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

function getLoaderTheme(loader: string) {
  const normalized = loader.toLowerCase()

  if (normalized.includes('fabric')) {
    return {
      accent: 'text-sky-300',
      accentSoft: 'bg-sky-400/12 border-sky-300/20 text-sky-200',
      accentStrong: 'bg-sky-400 text-slate-950 hover:bg-sky-300',
      accentLine: 'from-sky-400/25 via-cyan-300/15 to-transparent',
      accentGlow: 'shadow-[0_0_32px_rgba(56,189,248,0.16)]'
    }
  }

  if (normalized.includes('quilt')) {
    return {
      accent: 'text-amber-200',
      accentSoft: 'bg-amber-400/12 border-amber-300/20 text-amber-100',
      accentStrong: 'bg-amber-300 text-zinc-950 hover:bg-amber-200',
      accentLine: 'from-amber-300/25 via-yellow-200/15 to-transparent',
      accentGlow: 'shadow-[0_0_32px_rgba(251,191,36,0.16)]'
    }
  }

  if (normalized.includes('neoforge')) {
    return {
      accent: 'text-teal-200',
      accentSoft: 'bg-teal-400/12 border-teal-300/20 text-teal-100',
      accentStrong: 'bg-teal-300 text-zinc-950 hover:bg-teal-200',
      accentLine: 'from-teal-300/25 via-emerald-200/15 to-transparent',
      accentGlow: 'shadow-[0_0_32px_rgba(45,212,191,0.16)]'
    }
  }

  if (normalized.includes('forge')) {
    return {
      accent: 'text-orange-200',
      accentSoft: 'bg-orange-400/12 border-orange-300/20 text-orange-100',
      accentStrong: 'bg-orange-400 text-white hover:bg-orange-300',
      accentLine: 'from-orange-400/25 via-amber-300/15 to-transparent',
      accentGlow: 'shadow-[0_0_32px_rgba(251,146,60,0.16)]'
    }
  }

  return {
    accent: 'text-zinc-200',
    accentSoft: 'bg-white/8 border-white/10 text-zinc-200',
    accentStrong: 'bg-zinc-200 text-zinc-950 hover:bg-white',
    accentLine: 'from-white/15 via-zinc-300/10 to-transparent',
    accentGlow: ''
  }
}

function getInstalledVisualState(mod: InstalledMod) {
  return mod.isEnabled
    ? {
        badge: 'Activo',
        badgeClass: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200',
        iconClass: 'border-emerald-300/15 bg-emerald-400/10 text-emerald-200',
        cardClass: 'border-white/8 bg-white/[0.035] hover:border-white/12'
      }
    : {
        badge: 'Desactivado',
        badgeClass: 'border-red-400/15 bg-red-400/8 text-red-200',
        iconClass: 'border-red-300/12 bg-red-400/10 text-red-200',
        cardClass: 'border-red-400/10 bg-red-400/[0.035] hover:border-red-400/20 opacity-80'
      }
}

type ContentType = 'mod' | 'shader' | 'resourcepack'

const CONTENT_LABELS: Record<
  ContentType,
  { plural: string; singular: string; explore: string; installed: string; folder: string; placeholder: string }
> = {
  mod: {
    plural: 'Mods',
    singular: 'Mod',
    explore: 'Explorar Mods',
    installed: 'Mis Mods',
    folder: 'Abrir carpeta de mods',
    placeholder: 'Buscar mods'
  },
  shader: {
    plural: 'Shaders',
    singular: 'Shader',
    explore: 'Explorar Shaders',
    installed: 'Mis Shaders',
    folder: 'Abrir carpeta shaderpacks',
    placeholder: 'Buscar shaders (Iris se instala automático si falta)'
  },
  resourcepack: {
    plural: 'Resource Packs',
    singular: 'Resource Pack',
    explore: 'Explorar Packs',
    installed: 'Mis Packs',
    folder: 'Abrir carpeta resourcepacks',
    placeholder: 'Buscar resource packs'
  }
}

function ModsManager({ instanceId, instanceVersion, instanceLoader }: ModsManagerProps): React.JSX.Element {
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

  const theme = useMemo(() => getLoaderTheme(instanceLoader), [instanceLoader])
  const labels = CONTENT_LABELS[contentType]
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
      setError(`Hubo un error al buscar ${labels.plural.toLowerCase()}. Revisa tu conexion e intentalo de nuevo.`)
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

  const handleSelectMod = (mod: ModrinthMod) => {
    setSelectedMod(mod)
  }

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
            msg: hasDependencies ? 'Se descargaron el mod y sus dependencias.' : 'Mod instalado correctamente.',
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
      setError(`Fallo la instalacion: ${err.message}`)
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
    if (!confirm(`Estas seguro de que deseas eliminar ${fileName}?`)) return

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
    <div className="flex h-full w-full flex-col overflow-hidden bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent_22%)]">
      <div className="border-b border-[color:var(--app-border)] px-4 py-4 sm:px-5">
        <div className="mb-3 flex flex-wrap items-center gap-2">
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
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  isSelected
                    ? `${theme.accentSoft} shadow-sm`
                    : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]'
                } ${disabledForVanilla ? 'opacity-50' : ''}`}
              >
                {CONTENT_LABELS[type].plural}
              </button>
            )
          })}
          {contentType === 'shader' && !isVanilla && (
            <span className="ml-auto text-[11px] text-[var(--app-muted)]">
              Iris / Oculus se instala automáticamente si falta
            </span>
          )}
        </div>

        {isModBlockedByVanilla ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-xs text-[var(--app-muted)]">
            Esta instancia es <strong className="text-[var(--app-text)]">Vanilla</strong> y no admite mods. Puedes usar{' '}
            <strong className="text-[var(--app-text)]">Resource Packs</strong> o crear una instancia con Fabric/Forge/NeoForge.
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-1">
                  <div className="flex items-center gap-1 rounded-[14px] bg-[var(--app-surface)] p-1">
                    <button
                      onClick={() => setActiveTab('search')}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                        activeTab === 'search'
                          ? `${theme.accentSoft} shadow-lg`
                          : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {labels.explore}
                    </button>
                    <button
                      onClick={() => setActiveTab('installed')}
                      className={`rounded-xl px-4 py-2 text-sm font-medium transition-all ${
                        activeTab === 'installed'
                          ? `${theme.accentSoft} shadow-lg`
                          : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {labels.installed}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-[var(--app-muted)]">
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-1">
                    {instanceLoader} {instanceVersion}
                  </span>
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-1">
                    {installedCount} instalados
                  </span>
                  <span className="rounded-full border border-emerald-300/12 bg-emerald-400/8 px-3 py-1 text-emerald-200">
                    {enabledCount} activos
                  </span>
                </div>
              </div>

              <button
                onClick={handleOpenCurrentFolder}
                className="group inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-2.5 text-sm text-[var(--app-muted)] transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)] sm:w-auto"
                title={labels.folder}
              >
                <svg className="h-4 w-4 transition-transform group-hover:scale-110" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
                </svg>
                {labels.folder}
              </button>
            </div>

            {activeTab === 'search' && (
              <form onSubmit={handleSearch} className="relative">
                <div className={`pointer-events-none absolute inset-y-0 left-4 my-auto h-10 w-10 rounded-xl bg-gradient-to-br ${theme.accentLine}`} />
                <input
                  type="text"
                  placeholder={`${labels.placeholder} para ${instanceVersion}...`}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full rounded-[22px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-5 py-3.5 pl-16 text-sm text-[var(--app-text)] outline-none transition-all placeholder:text-[var(--app-subtle)] focus:border-[var(--app-accent)] focus:bg-[var(--app-surface-2)] sm:py-4"
                />
              </form>
            )}
          </>
        )}
      </div>

      {error && (
        <div className="px-5 pt-4">
          <div className="flex items-center justify-between rounded-2xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="rounded-lg px-2 py-1 text-red-200/70 transition-colors hover:bg-red-400/10 hover:text-red-100">
              Cerrar
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-hidden p-5">
        {activeTab === 'search' ? (
        <div className="grid h-full gap-4 lg:grid-cols-[minmax(340px,1.08fr)_minmax(300px,0.92fr)]">
          <section className="flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_18px_60px_rgba(0,0,0,0.24)]">
              <div className="flex items-center justify-between border-b border-[color:var(--app-border)] px-4 py-4 sm:px-5">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">
                    {query.trim().length === 0 ? 'Selecciones para tu loader' : 'Resultados filtrados'}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-[var(--app-text)]">
                    {isSearching ? 'Buscando mods...' : `${compatibleResults.length} mods visibles`}
                  </h3>
                </div>
                <span className={`rounded-full border px-3 py-1 text-xs ${theme.accentSoft}`}>
                  {normalizeLoader(instanceLoader)}
                </span>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 custom-scrollbar sm:px-4 sm:py-4">
                {compatibleResults.length === 0 && !isSearching && !error ? (
                  <div className="flex h-full flex-col items-center justify-center rounded-[22px] border border-dashed border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-8 text-center">
                    <div className={`mb-5 h-14 w-14 rounded-2xl border border-white/10 bg-gradient-to-br ${theme.accentLine}`} />
                    <h4 className="mb-2 text-lg font-semibold text-[var(--app-text)]">
                      {query.trim().length === 0 ? 'Preparando recomendaciones' : 'No encontramos resultados'}
                    </h4>
                    <p className="max-w-sm text-sm leading-6 text-[var(--app-muted)]">
                      {query.trim().length === 0
                        ? 'Cargando los mods populares y compatibles con esta instancia.'
                        : 'Prueba otra palabra clave o cambia a una version diferente del loader.'}
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3">
                    {compatibleResults.map((mod) => {
                      const isSelected = selectedMod?.project_id === mod.project_id
                      const isInstalled = checkIfInstalled(mod)

                      return (
                        <button
                          key={mod.project_id}
                          onClick={() => handleSelectMod(mod)}
                          className={`group w-full rounded-[22px] border p-3 text-left transition-all sm:p-3.5 ${
                            isSelected
                              ? `border-white/14 bg-white/[0.06] ${theme.accentGlow}`
                              : isInstalled
                                ? 'border-emerald-300/14 bg-emerald-400/[0.05] hover:border-emerald-300/24'
                                : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-3)]'
                          }`}
                        >
                          <div className="flex items-start gap-3 sm:gap-4">
                            {mod.icon_url ? (
                              <img
                                src={mod.icon_url}
                                alt={mod.title}
                                className="h-12 w-12 rounded-2xl border border-[color:var(--app-border-soft)] bg-black/20 object-cover shadow-lg sm:h-14 sm:w-14"
                              />
                            ) : (
                              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-subtle)] sm:h-14 sm:w-14">
                                Mod
                              </div>
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="mb-2 flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                  <h4 className="truncate text-sm font-semibold text-[var(--app-text)] sm:text-base">{mod.title}</h4>
                                  <p className="truncate text-xs text-[var(--app-subtle)]">por {mod.author}</p>
                                </div>

                                {isInstalled && (
                                  <span className="rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-emerald-200">
                                    Instalado
                                  </span>
                                )}
                              </div>

                              <p className="line-clamp-2 text-xs leading-5 text-[var(--app-muted)] sm:text-sm sm:leading-6">{mod.description}</p>

                              <div className="mt-3 flex items-center gap-2 text-[11px] text-[var(--app-subtle)]">
                                <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2.5 py-1">
                                  {formatDownloads(mod.downloads)} descargas
                                </span>
                                <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2.5 py-1">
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

            <section className="flex min-h-0 flex-col overflow-hidden rounded-[26px] border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_18px_60px_rgba(0,0,0,0.24)] lg:min-w-0">
              {selectedMod ? (
                <>
                  <div className={`relative overflow-hidden border-b border-white/6 px-4 py-4 sm:px-5 sm:py-5`}>
                    <div className={`absolute inset-x-0 top-0 h-20 bg-gradient-to-r ${theme.accentLine}`} />
                    <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
                      {selectedMod.icon_url ? (
                        <img
                          src={selectedMod.icon_url}
                          alt={selectedMod.title}
                          className="h-16 w-16 rounded-[20px] border border-[color:var(--app-border-soft)] bg-black/20 object-cover shadow-2xl sm:h-20 sm:w-20 sm:rounded-[22px]"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-subtle)] sm:h-20 sm:w-20 sm:rounded-[22px]">
                          Mod
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-[var(--app-subtle)]">
                            Modrinth
                          </span>
                          <span className={`rounded-full border px-3 py-1 text-xs ${theme.accentSoft}`}>
                            {normalizeLoader(instanceLoader)}
                          </span>
                        </div>
                        <h2 className="text-lg font-semibold leading-tight text-[var(--app-text)] sm:text-[1.75rem]">{selectedMod.title}</h2>
                        <p className="mt-1.5 text-sm text-[var(--app-muted)]">
                          por <span className="text-[var(--app-text)]">{selectedMod.author}</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex min-h-0 flex-1 flex-col">
                    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 custom-scrollbar sm:px-5 sm:py-4">
                      <div className="grid gap-3">
                      <div className="rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                        <p className="mb-2 text-[11px] uppercase tracking-[0.26em] text-[var(--app-subtle)]">Descripcion</p>
                        <p className="line-clamp-4 text-sm leading-6 text-[var(--app-muted)]">{selectedMod.description}</p>
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
                          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">Descargas</p>
                          <p className="mt-1.5 text-base font-semibold text-[var(--app-text)] sm:text-lg">{formatDownloads(selectedMod.downloads)}</p>
                        </div>
                        <div className="rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
                          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">Version</p>
                          <p className="mt-1.5 text-base font-semibold text-[var(--app-text)] sm:text-lg">{normalizeVersion(instanceVersion)}</p>
                        </div>
                        <div className="rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
                          <p className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">Loader</p>
                          <p className="mt-1.5 text-base font-semibold text-[var(--app-text)] sm:text-lg">{normalizeLoader(instanceLoader)}</p>
                        </div>
                      </div>

                      <div className="rounded-[20px] border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
                        <p className="mb-2 text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">Enlace</p>
                        <a
                          href={`https://modrinth.com/mod/${selectedMod.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className={`line-clamp-1 text-sm ${theme.accent} break-all transition-opacity hover:opacity-85`}
                        >
                          modrinth.com/mod/{selectedMod.slug}
                        </a>
                      </div>
                    </div>
                    </div>

                    <div className="shrink-0 border-t border-white/6 px-4 py-4 sm:px-5">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <p className="max-w-md text-sm leading-6 text-[var(--app-muted)]">
                          Instala este mod y, si hace falta, Mango descargara tambien sus dependencias.
                        </p>
                        <button
                          onClick={() => handleInstall(selectedMod)}
                          disabled={installingMods.has(selectedMod.project_id) || checkIfInstalled(selectedMod)}
                          className={`rounded-2xl px-5 py-3 text-sm font-semibold transition-all sm:min-w-[150px] ${
                            checkIfInstalled(selectedMod)
                              ? 'cursor-not-allowed border border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
                              : installingMods.has(selectedMod.project_id)
                                ? 'cursor-not-allowed border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-subtle)]'
                                : `${theme.accentStrong} ${theme.accentGlow}`
                          }`}
                        >
                          {checkIfInstalled(selectedMod)
                            ? 'Ya instalado'
                            : installingMods.has(selectedMod.project_id)
                              ? 'Instalando...'
                              : 'Instalar mod'}
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full flex-col items-center justify-center px-8 text-center">
                  <div className={`mb-5 h-16 w-16 rounded-[22px] border border-white/10 bg-gradient-to-br ${theme.accentLine}`} />
                  <h3 className="mb-2 text-xl font-semibold text-[var(--app-text)]">Panel de detalle</h3>
                  <p className="max-w-sm text-sm leading-7 text-[var(--app-muted)]">
                    Selecciona un mod de la lista para ver su descripcion, compatibilidad y acciones de instalacion.
                  </p>
                </div>
              )}
            </section>
          </div>
        ) : (
          <div className="grid h-full gap-4 lg:grid-cols-[minmax(240px,0.74fr)_minmax(420px,1.26fr)]">
            <section className="rounded-[26px] border border-white/8 bg-[#12141a]/88 p-5 shadow-[0_18px_60px_rgba(0,0,0,0.24)]">
              <p className="text-[11px] uppercase tracking-[0.26em] text-zinc-500">Resumen</p>
              <h3 className="mt-2 text-2xl font-semibold text-zinc-100">Tu coleccion local</h3>
              <p className="mt-3 text-sm leading-7 text-zinc-400">
                Activa, desactiva o elimina los mods instalados en esta instancia sin salir del launcher.
              </p>

              <div className="mt-6 grid gap-3">
                <div className="rounded-[20px] border border-white/8 bg-white/[0.035] p-4">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-zinc-500">Instalados</p>
                  <p className="mt-2 text-3xl font-semibold text-zinc-100">{installedCount}</p>
                </div>
                <div className="rounded-[20px] border border-emerald-300/12 bg-emerald-400/[0.05] p-4">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-emerald-200/75">Activos</p>
                  <p className="mt-2 text-3xl font-semibold text-emerald-100">{enabledCount}</p>
                </div>
                <div className="rounded-[20px] border border-red-300/12 bg-red-400/[0.05] p-4">
                  <p className="text-[11px] uppercase tracking-[0.2em] text-red-200/75">Desactivados</p>
                  <p className="mt-2 text-3xl font-semibold text-red-100">{installedCount - enabledCount}</p>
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
                        msg: err?.message || 'Error al buscar actualizaciones de mods.'
                      })
                    } finally {
                      setIsUpdatingAllMods(false)
                    }
                  }}
                  className={`mt-5 w-full rounded-2xl px-4 py-3 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50 ${theme.accentStrong} ${theme.accentGlow}`}
                >
                  {isUpdatingAllMods ? 'Buscando actualizaciones...' : 'Actualizar todos los mods (1 clic)'}
                </button>
              )}
            </section>

            <section className="min-h-0 overflow-hidden rounded-[26px] border border-white/8 bg-[#12141a]/92 shadow-[0_18px_60px_rgba(0,0,0,0.24)] lg:min-w-0">
              <div className="flex items-center justify-between border-b border-white/6 px-4 py-4 sm:px-5">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.26em] text-zinc-500">Mods instalados</p>
                  <h3 className="mt-1 text-lg font-semibold text-zinc-100">Gestion local</h3>
                </div>
                <span className="rounded-full border border-white/8 bg-white/5 px-3 py-1 text-xs text-zinc-300">
                  {installedCount} archivos
                </span>
              </div>

              <div className="h-full overflow-y-auto px-3 py-3 custom-scrollbar sm:px-4 sm:py-4">
                {installedMods.length === 0 ? (
                  <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-[22px] border border-dashed border-white/10 bg-white/[0.02] px-8 text-center">
                    <div className="mb-5 h-14 w-14 rounded-2xl border border-white/10 bg-white/5" />
                    <h4 className="mb-2 text-lg font-semibold text-zinc-100">Aun no hay mods instalados</h4>
                    <p className="max-w-sm text-sm leading-7 text-zinc-400">
                      Usa la pestana Explorar Mods para buscar contenido compatible y agregarlo a esta instancia.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 pb-4">
                    {installedMods.map((mod, index) => {
                      const visualState = getInstalledVisualState(mod)

                      return (
                        <div
                          key={index}
                          className={`rounded-[22px] border p-4 transition-all ${visualState.cardClass}`}
                        >
                          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                            <div className="min-w-0 flex items-center gap-4">
                              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${visualState.iconClass}`}>
                                <span className="text-sm font-semibold">{mod.isEnabled ? 'ON' : 'OFF'}</span>
                              </div>

                              <div className="min-w-0">
                                <p className={`truncate text-sm font-semibold ${mod.isEnabled ? 'text-zinc-100' : 'text-zinc-500 line-through'}`}>
                                  {mod.fileName.replace('.disabled', '')}
                                </p>
                                <div className="mt-2 flex items-center gap-2">
                                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] ${visualState.badgeClass}`}>
                                    {visualState.badge}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => handleToggleMod(mod.fileName)}
                                className={`rounded-2xl border px-4 py-2 text-xs font-semibold transition-all ${
                                  mod.isEnabled
                                    ? 'border-amber-300/18 bg-amber-400/10 text-amber-200 hover:bg-amber-400/16'
                                    : 'border-emerald-300/18 bg-emerald-400/10 text-emerald-200 hover:bg-emerald-400/16'
                                }`}
                              >
                                {mod.isEnabled ? 'Desactivar' : 'Activar'}
                              </button>

                              <button
                                onClick={() => handleDeleteMod(mod.fileName)}
                                className="rounded-2xl border border-red-300/14 bg-red-400/8 px-4 py-2 text-xs font-semibold text-red-200 transition-all hover:bg-red-400/14"
                              >
                                Eliminar
                              </button>
                            </div>
                          </div>
                        </div>
                      )
                    })}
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
