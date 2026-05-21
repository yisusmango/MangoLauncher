import { useEffect, useState } from 'react'

interface CreateInstanceFormData {
  name: string
  version: string
  loader: string
  loaderVersion: string
}

interface LoaderVersion {
  version: string
  stable: boolean
  date?: string
}

type MinecraftVersionType = 'release' | 'snapshot' | 'old_beta' | 'old_alpha'
type SourceView = 'Custom' | 'Import' | 'Modpacks'

interface MinecraftVersionInfo {
  id: string
  type: MinecraftVersionType
  url: string
  releaseTime: string
}

interface LoaderOption {
  id: string
  label: string
  accent: string
  description: string
}

interface ImportSourceSummary {
  sourcePath: string
  suggestedName: string
  detectedVersion?: string
  detectedLoader?: string
  detectedLoaderVersion?: string
  contentCounts: {
    mods: number
    worlds: number
    resourcepacks: number
    shaderpacks: number
    screenshots: number
  }
  contentEntries: string[]
}

interface ModrinthProject {
  project_id: string
  slug: string
  title: string
  description: string
  icon_url: string
  downloads: number
  author: string
  versions?: string[]
  categories?: string[]
  project_type?: string
}

interface ModrinthProjectVersion {
  id: string
  name: string
  version_number: string
  game_versions: string[]
  loaders: string[]
  date_published: string
}

const LOADER_OPTIONS: LoaderOption[] = [
  { id: 'Vanilla', label: 'None', accent: 'bg-zinc-400', description: 'Instancia limpia sin mod loader.' },
  { id: 'NeoForge', label: 'NeoForge', accent: 'bg-teal-400', description: 'La rama moderna del ecosistema Forge.' },
  { id: 'Forge', label: 'Forge', accent: 'bg-orange-400', description: 'Compatibilidad clasica para muchos mods.' },
  { id: 'Fabric', label: 'Fabric', accent: 'bg-cyan-400', description: 'Ligero y rapido para packs modernos.' },
  { id: 'Quilt', label: 'Quilt', accent: 'bg-amber-300', description: 'Fork de Fabric con su propio loader.' }
]

const SOURCE_ITEMS: Array<{ id: SourceView; label: string }> = [
  { id: 'Custom', label: 'Custom' },
  { id: 'Import', label: 'Import' },
  { id: 'Modpacks', label: 'Modpacks' }
]

async function withTimeout<T>(promise: Promise<T>, fallback: T, timeoutMs: number): Promise<T> {
  return await Promise.race<T>([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), timeoutMs))
  ])
}

async function fetchLoaderVersions(loader: string, mcVersion: string): Promise<LoaderVersion[]> {
  switch (loader) {
    case 'Fabric':
      return await withTimeout(window.api.getFabricLoaders(mcVersion), [], 3000)
    case 'Quilt':
      return await withTimeout(window.api.getQuiltLoaders(mcVersion), [], 3000)
    case 'Forge':
      return await withTimeout(window.api.getForgeLoaders(mcVersion), [], 3000)
    case 'NeoForge':
      return await withTimeout(window.api.getNeoForgeLoaders(mcVersion), [], 3000)
    default:
      return []
  }
}

function formatVersionType(type: MinecraftVersionType): string {
  if (type === 'release') return 'release'
  if (type === 'snapshot') return 'snapshot'
  if (type === 'old_beta') return 'beta'
  return 'alpha'
}

function formatReleaseDate(releaseTime: string): string {
  const parsedDate = new Date(releaseTime)
  if (Number.isNaN(parsedDate.getTime())) return '--'
  return parsedDate.toLocaleDateString('es-MX', {
    month: '2-digit',
    day: '2-digit',
    year: '2-digit'
  })
}

function formatDownloads(downloads: number): string {
  return new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 }).format(downloads)
}

function pickLoaderFromCategories(categories?: string[]): string {
  const values = categories ?? []
  if (values.includes('fabric')) return 'Fabric'
  if (values.includes('quilt')) return 'Quilt'
  if (values.includes('neoforge')) return 'NeoForge'
  if (values.includes('forge')) return 'Forge'
  return 'Vanilla'
}

function CreateInstanceWindow(): React.JSX.Element {
  const [activeSource, setActiveSource] = useState<SourceView>('Custom')
  const [formData, setFormData] = useState<CreateInstanceFormData>({
    name: '',
    version: '',
    loader: 'Vanilla',
    loaderVersion: ''
  })
  const [versions, setVersions] = useState<MinecraftVersionInfo[]>([])
  const [loaderVersions, setLoaderVersions] = useState<LoaderVersion[]>([])
  const [isLoadingVersions, setIsLoadingVersions] = useState<boolean>(true)
  const [isLoadingLoaderVersions, setIsLoadingLoaderVersions] = useState<boolean>(false)
  const [versionSearch, setVersionSearch] = useState<string>('')
  const [loaderSearch, setLoaderSearch] = useState<string>('')
  const [selectedVersionFilter, setSelectedVersionFilter] = useState<MinecraftVersionType>('release')
  const [actionMessage, setActionMessage] = useState<{ tone: 'error' | 'success' | 'info'; text: string } | null>(null)

  const [importSource, setImportSource] = useState<ImportSourceSummary | null>(null)
  const [isPickingImportSource, setIsPickingImportSource] = useState(false)
  const [isImporting, setIsImporting] = useState(false)

  const [modpackQuery, setModpackQuery] = useState('')
  const [modpackResults, setModpackResults] = useState<ModrinthProject[]>([])
  const [selectedModpack, setSelectedModpack] = useState<ModrinthProject | null>(null)
  const [modpackVersions, setModpackVersions] = useState<ModrinthProjectVersion[]>([])
  const [selectedModpackVersionId, setSelectedModpackVersionId] = useState('')
  const [isLoadingModpacks, setIsLoadingModpacks] = useState(false)
  const [isLoadingModpackVersions, setIsLoadingModpackVersions] = useState(false)
  const [isInstallingModpack, setIsInstallingModpack] = useState(false)
  const [modpackError, setModpackError] = useState<string | null>(null)

  const filteredVersions = versions.filter((version) => {
    return version.type === selectedVersionFilter && version.id.toLowerCase().includes(versionSearch.trim().toLowerCase())
  })

  const filteredLoaderVersions = loaderVersions.filter((loaderVersion) =>
    loaderVersion.version.toLowerCase().includes(loaderSearch.trim().toLowerCase())
  )

  const selectedLoaderOption = LOADER_OPTIONS.find((option) => option.id === formData.loader) ?? LOADER_OPTIONS[0]
  const selectedVersionInfo = versions.find((version) => version.id === formData.version)
  const hasVisibleSelectedVersion = filteredVersions.some((version) => version.id === formData.version)
  const currentSourceLabel = SOURCE_ITEMS.find((item) => item.id === activeSource)?.label ?? 'Custom'
  const selectedModpackVersion = modpackVersions.find((entry) => entry.id === selectedModpackVersionId) ?? null

  const loadVersions = async (): Promise<void> => {
    setIsLoadingVersions(true)
    try {
      const fetchedVersions = await window.api.getMinecraftVersions()
      setVersions(fetchedVersions)
      setFormData((prev) => {
        const nextVersion = fetchedVersions.some((version) => version.id === prev.version)
          ? prev.version
          : fetchedVersions[0]?.id ?? ''
        return {
          ...prev,
          version: nextVersion
        }
      })
    } catch (error) {
      console.error('Error loading versions:', error)
      setActionMessage({ tone: 'error', text: 'No se pudieron cargar las versiones de Minecraft.' })
    } finally {
      setIsLoadingVersions(false)
    }
  }

  const loadLoaderVersions = async (loader: string, mcVersion: string): Promise<void> => {
    if (loader === 'Vanilla' || !mcVersion) {
      setLoaderVersions([])
      setIsLoadingLoaderVersions(false)
      return
    }

    setIsLoadingLoaderVersions(true)
    setLoaderVersions([])
    try {
      const loaders = await fetchLoaderVersions(loader, mcVersion)
      const data: LoaderVersion[] = Array.isArray(loaders)
        ? loaders.map((entry) => ({
            version: entry.version,
            stable: entry.stable,
            date: entry.date ?? 'Compatible'
          }))
        : []

      setLoaderVersions(data)
      setFormData((prev) => ({
        ...prev,
        loaderVersion: data.some((entry) => entry.version === prev.loaderVersion)
          ? prev.loaderVersion
          : data[0]?.version ?? ''
      }))
    } catch (error) {
      console.warn(`Error cargando loaders de ${loader} para ${mcVersion}:`, error)
      setLoaderVersions([])
      setFormData((prev) => ({ ...prev, loaderVersion: '' }))
    } finally {
      setIsLoadingLoaderVersions(false)
    }
  }

  const performModpackSearch = async (searchTerm: string): Promise<void> => {
    setIsLoadingModpacks(true)
    setModpackError(null)

    try {
      const results = await window.api.searchModpacks(searchTerm.trim())
      setModpackResults(results)
      setSelectedModpack((prev) => {
        if (!prev) return results[0] ?? null
        return results.find((entry) => entry.project_id === prev.project_id) ?? results[0] ?? null
      })
    } catch (error) {
      console.error('Error buscando modpacks:', error)
      setModpackResults([])
      setSelectedModpack(null)
      setModpackError('No se pudieron cargar los modpacks. Revisa tu conexion.')
    } finally {
      setIsLoadingModpacks(false)
    }
  }

  const loadModpackVersions = async (projectId: string): Promise<void> => {
    setIsLoadingModpackVersions(true)
    try {
      const fetchedVersions = await window.api.getModpackVersions(projectId)
      setModpackVersions(fetchedVersions)
      setSelectedModpackVersionId((prev) => {
        if (fetchedVersions.some((entry) => entry.id === prev)) return prev
        return fetchedVersions[0]?.id ?? ''
      })
    } catch (error) {
      console.error('Error cargando versiones del modpack:', error)
      setModpackVersions([])
      setSelectedModpackVersionId('')
      setModpackError('No se pudieron cargar las versiones de este modpack.')
    } finally {
      setIsLoadingModpackVersions(false)
    }
  }

  useEffect(() => {
    void loadVersions()
  }, [])

  useEffect(() => {
    if (filteredVersions.length === 0) {
      if (formData.version) {
        setFormData((prev) => ({ ...prev, version: '' }))
      }
      return
    }

    if (filteredVersions.some((version) => version.id === formData.version)) return

    setFormData((prev) => ({
      ...prev,
      version: filteredVersions[0]?.id ?? ''
    }))
  }, [filteredVersions, formData.version])

  useEffect(() => {
    setLoaderSearch('')
    void loadLoaderVersions(formData.loader, formData.version)
  }, [formData.loader, formData.version])

  useEffect(() => {
    if (activeSource !== 'Modpacks') return

    const timer = setTimeout(() => {
      void performModpackSearch(modpackQuery)
    }, 300)

    return () => clearTimeout(timer)
  }, [activeSource, modpackQuery])

  useEffect(() => {
    if (activeSource !== 'Modpacks' || !selectedModpack?.project_id) {
      setModpackVersions([])
      setSelectedModpackVersionId('')
      return
    }

    void loadModpackVersions(selectedModpack.project_id)
  }, [activeSource, selectedModpack?.project_id])

  const handleCancel = (): void => {
    window.api.closeCreateInstanceWindow()
  }

  const handleLoaderSelect = (loaderId: string): void => {
    setFormData((prev) => ({
      ...prev,
      loader: loaderId,
      loaderVersion: ''
    }))
  }

  const applyDetectedVersionContext = (nextVersion: string | undefined): void => {
    if (!nextVersion) return

    const detectedVersionInfo = versions.find((version) => version.id === nextVersion)
    if (!detectedVersionInfo) return

    setSelectedVersionFilter(detectedVersionInfo.type)
  }

  const handlePickImportSource = async (): Promise<void> => {
    setIsPickingImportSource(true)
    setActionMessage(null)

    try {
      const summary = await window.api.selectImportSource()
      if (!summary) return

      setImportSource(summary)
      applyDetectedVersionContext(summary.detectedVersion)
      setFormData((prev) => ({
        ...prev,
        name: summary.suggestedName || prev.name,
        version: summary.detectedVersion && versions.some((version) => version.id === summary.detectedVersion)
          ? summary.detectedVersion
          : prev.version,
        loader: summary.detectedLoader ?? prev.loader,
        loaderVersion: summary.detectedLoaderVersion ?? prev.loaderVersion
      }))

      setActionMessage({
        tone: 'success',
        text: `Carpeta lista para importar: ${summary.suggestedName || summary.sourcePath}`
      })
    } catch (error) {
      console.error('Error seleccionando carpeta para importar:', error)
      setActionMessage({ tone: 'error', text: 'No se pudo abrir el selector de carpetas.' })
    } finally {
      setIsPickingImportSource(false)
    }
  }

  const handleUseModpackPreset = (): void => {
    if (!selectedModpack) {
      setActionMessage({ tone: 'error', text: 'Selecciona un modpack antes de usarlo como base.' })
      return
    }

    const matchingVersion = (selectedModpack.versions ?? []).find((candidate) =>
      versions.some((version) => version.id === candidate)
    )
    const matchingVersionInfo = matchingVersion
      ? versions.find((version) => version.id === matchingVersion)
      : undefined
    const nextLoader = pickLoaderFromCategories(selectedModpack.categories)

    setFormData((prev) => ({
      ...prev,
      name: prev.name.trim() ? prev.name : selectedModpack.title,
      version: matchingVersion ?? prev.version,
      loader: nextLoader,
      loaderVersion: ''
    }))

    if (matchingVersionInfo) {
      setSelectedVersionFilter(matchingVersionInfo.type)
    }

    setActiveSource('Custom')
    setActionMessage({
      tone: 'info',
      text: `${selectedModpack.title} ahora esta cargado como base. Ajusta la version o loader si quieres y crea la instancia.`
    })
  }

  const handleInstallModpack = async (): Promise<void> => {
    if (!selectedModpack || !selectedModpackVersionId) {
      setActionMessage({ tone: 'error', text: 'Selecciona un modpack y una version antes de instalar.' })
      return
    }

    setIsInstallingModpack(true)
    setActionMessage(null)

    try {
      const result = await window.api.installModpack({
        projectId: selectedModpack.project_id,
        versionId: selectedModpackVersionId,
        name: formData.name.trim() || selectedModpack.title,
        icon: '📦'
      })

      setActionMessage({
        tone: 'success',
        text: `${selectedModpack.title} se instalo como nueva instancia con ${result.installedFiles} archivos del pack.`
      })
    } catch (error) {
      console.error('Error instalando modpack:', error)
      setActionMessage({ tone: 'error', text: 'No se pudo instalar el modpack seleccionado.' })
    } finally {
      setIsInstallingModpack(false)
    }
  }

  const handlePrimaryAction = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setActionMessage(null)

    if (activeSource === 'Modpacks') {
      await handleInstallModpack()
      return
    }

    const finalName =
      formData.name.trim() ||
      importSource?.suggestedName ||
      selectedModpack?.title ||
      formData.version

    if (!formData.version) {
      setActionMessage({ tone: 'error', text: 'Selecciona una version de Minecraft.' })
      return
    }

    if (formData.loader !== 'Vanilla' && !formData.loaderVersion) {
      setActionMessage({ tone: 'error', text: 'Selecciona una version del mod loader.' })
      return
    }

    try {
      if (activeSource === 'Import') {
        if (!importSource) {
          setActionMessage({ tone: 'error', text: 'Selecciona una carpeta para importar primero.' })
          return
        }

        setIsImporting(true)
        const result = await window.api.importInstance({
          sourcePath: importSource.sourcePath,
          name: finalName,
          version: formData.version,
          loader: formData.loader,
          loaderVersion: formData.loader !== 'Vanilla' ? formData.loaderVersion : undefined,
          icon: selectedVersionInfo?.type === 'snapshot' ? '🧪' : '📦'
        })

        setActionMessage({
          tone: 'success',
          text: `Se importaron ${result.importedEntries.length || 0} elementos a la nueva instancia.`
        })
        return
      }

      await window.api.createInstance({
        name: finalName,
        version: formData.version,
        loader: formData.loader,
        loaderVersion: formData.loader !== 'Vanilla' ? formData.loaderVersion : undefined,
        icon: selectedVersionInfo?.type === 'snapshot' ? '🧪' : '📦'
      })
    } catch (error) {
      console.error('Error creando o importando instancia:', error)
      setActionMessage({ tone: 'error', text: 'No se pudo completar la accion.' })
    } finally {
      setIsImporting(false)
    }
  }

  const isPrimaryDisabled =
    activeSource === 'Modpacks'
      ? !selectedModpack || !selectedModpackVersionId || isInstallingModpack || isLoadingModpackVersions
      : isLoadingVersions ||
        !formData.version ||
        !hasVisibleSelectedVersion ||
        (activeSource === 'Import' && !importSource) ||
        (formData.loader !== 'Vanilla' && (isLoadingLoaderVersions || !formData.loaderVersion)) ||
        isImporting

  const primaryLabel =
    activeSource === 'Import'
      ? isImporting
        ? 'Importando...'
        : 'Importar'
      : activeSource === 'Modpacks'
      ? isInstallingModpack
        ? 'Instalando...'
        : 'Instalar Pack'
      : 'OK'

  const bannerClasses =
    actionMessage?.tone === 'error'
      ? 'border-red-400/20 bg-red-500/10 text-red-100'
      : actionMessage?.tone === 'success'
      ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-100'
      : 'border-amber-300/20 bg-amber-500/10 text-amber-50'

  const renderVersionBrowser = (title: string, sideNote?: string): React.JSX.Element => (
    <div className="border border-white/6 bg-[#1c1f25]/90 rounded-2xl h-[340px] max-h-[46vh] min-h-[260px] shrink-0 flex flex-col shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="px-4 py-3 border-b border-white/5 bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent)]">
        <div className="text-sm font-semibold text-zinc-100">{title}</div>
        {sideNote && <div className="text-xs text-zinc-500 mt-1">{sideNote}</div>}
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col p-3">
          <div className="flex items-center justify-between text-xs uppercase tracking-wide text-zinc-400 pb-2">
            <span>Version</span>
            <div className="grid grid-cols-[100px_80px] gap-3 pr-4">
              <span>Canal</span>
              <span>Fecha</span>
            </div>
          </div>

          <div className="flex-1 min-h-0 border border-white/6 rounded-xl bg-[#101216]/85 overflow-y-auto custom-scrollbar">
            {isLoadingVersions ? (
              <div className="h-full flex items-center justify-center text-sm text-zinc-500">Cargando versiones...</div>
            ) : filteredVersions.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-zinc-500">No se encontraron versiones.</div>
            ) : (
              filteredVersions.map((version) => {
                const isSelected = formData.version === version.id
                return (
                  <button
                    key={version.id}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, version: version.id }))}
                    className={`w-full grid grid-cols-[minmax(0,1fr)_100px_80px] gap-3 px-3 py-1.5 text-sm text-left border-b border-black/20 transition-colors ${
                      isSelected
                        ? 'bg-[linear-gradient(90deg,#f59e0b_0%,#fb923c_100%)] text-[#1c150b]'
                        : 'bg-transparent text-zinc-200 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{version.id}</span>
                    <span className={isSelected ? 'text-[#2a1908]' : 'text-zinc-400'}>
                      {formatVersionType(version.type)}
                    </span>
                    <span className={isSelected ? 'text-[#2a1908]' : 'text-zinc-400'}>
                      {formatReleaseDate(version.releaseTime)}
                    </span>
                  </button>
                )
              })
            )}
          </div>

          <div className="pt-2 flex items-center gap-2">
            <input
              type="text"
              value={versionSearch}
              onChange={(e) => setVersionSearch(e.target.value)}
              placeholder="Buscar version"
              className="flex-1 h-9 px-3 bg-[#101216] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400 rounded-lg"
            />
            <button
              type="button"
              onClick={() => void loadVersions()}
              className="h-9 px-4 bg-[#1f2937] border border-white/10 text-sm text-zinc-100 hover:bg-[#273244] rounded-lg transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>

        <aside className="w-44 border-l border-white/5 bg-[#161a20] p-3 flex flex-col gap-3">
          <div className="text-xs uppercase tracking-wide text-zinc-400">Tipo de version</div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2 text-zinc-200">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'release'}
                onChange={() => setSelectedVersionFilter('release')}
                className="accent-amber-400"
              />
              Releases
            </label>
            <label className="flex items-center gap-2 text-zinc-200">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'snapshot'}
                onChange={() => setSelectedVersionFilter('snapshot')}
                className="accent-cyan-400"
              />
              Snapshots
            </label>
            <label className="flex items-center gap-2 text-zinc-200">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'old_beta'}
                onChange={() => setSelectedVersionFilter('old_beta')}
                className="accent-teal-400"
              />
              Betas
            </label>
            <label className="flex items-center gap-2 text-zinc-200">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'old_alpha'}
                onChange={() => setSelectedVersionFilter('old_alpha')}
                className="accent-orange-400"
              />
              Alphas
            </label>
          </div>
          {activeSource === 'Import' && (
            <div className="pt-3 border-t border-white/5 text-xs leading-6 text-zinc-500">
              Elige la version base con la que Mango recreara la parte descargable de la instancia importada.
            </div>
          )}
        </aside>
      </div>
    </div>
  )

  const renderLoaderBrowser = (): React.JSX.Element => (
    <div className="border border-white/6 bg-[#1c1f25]/90 rounded-2xl h-[320px] max-h-[42vh] min-h-[220px] shrink-0 flex min-w-0 overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col p-3">
        <div className="flex items-center justify-between pb-2">
          <div>
            <div className="text-sm font-semibold text-zinc-100">
              {formData.loader === 'Vanilla' ? 'Mod Loader' : `${formData.loader} para ${formData.version}`}
            </div>
            <div className="text-xs text-zinc-500 mt-1">
              {formData.loader === 'Vanilla'
                ? 'Selecciona un mod loader en la barra lateral para ver sus versiones.'
                : selectedLoaderOption.description}
            </div>
          </div>
          {formData.loader !== 'Vanilla' && (
            <div className="text-xs text-zinc-500">{filteredLoaderVersions.length} versiones mostradas</div>
          )}
        </div>

        <div className="flex-1 min-h-0 border border-white/6 rounded-xl bg-[#101216]/85 overflow-hidden">
          {formData.loader === 'Vanilla' ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="px-6 py-4 bg-[linear-gradient(135deg,#fff7ed_0%,#ffedd5_100%)] text-[#7c2d12] rounded-2xl shadow text-2xl font-semibold border border-amber-200/70">
                Selecciona un mod loader.
              </div>
            </div>
          ) : isLoadingLoaderVersions ? (
            <div className="h-full flex items-center justify-center text-sm text-zinc-500">
              Buscando versiones compatibles...
            </div>
          ) : filteredLoaderVersions.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-zinc-500 px-6 text-center">
              No hay versiones de {formData.loader} compatibles con Minecraft {formData.version}.
            </div>
          ) : (
            <div className="h-full overflow-y-auto custom-scrollbar">
              <div className="grid grid-cols-[minmax(0,1fr)_110px_90px] gap-3 px-3 py-2 border-b border-white/5 text-xs uppercase tracking-wide text-zinc-400 bg-[#181c22] sticky top-0 z-10">
                <span>Loader version</span>
                <span>Compat.</span>
                <span>Estado</span>
              </div>
              {filteredLoaderVersions.map((loaderVersion) => {
                const isSelected = formData.loaderVersion === loaderVersion.version
                return (
                  <button
                    key={loaderVersion.version}
                    type="button"
                    onClick={() => setFormData((prev) => ({ ...prev, loaderVersion: loaderVersion.version }))}
                    className={`w-full grid grid-cols-[minmax(0,1fr)_110px_90px] gap-3 px-3 py-1.5 text-sm text-left border-b border-black/20 transition-colors ${
                      isSelected
                        ? 'bg-[linear-gradient(90deg,#22c55e_0%,#14b8a6_100%)] text-[#081612]'
                        : 'bg-transparent text-zinc-200 hover:bg-white/5'
                    }`}
                  >
                    <span className="truncate">{loaderVersion.version}</span>
                    <span className={isSelected ? 'text-[#08201a]' : 'text-zinc-400'}>MC {formData.version}</span>
                    <span className={isSelected ? 'text-[#08201a]' : 'text-zinc-400'}>
                      {loaderVersion.stable ? 'stable' : 'beta'}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <div className="pt-2 flex items-center gap-2">
          <input
            type="text"
            value={loaderSearch}
            onChange={(e) => setLoaderSearch(e.target.value)}
            placeholder="Buscar loader"
            disabled={formData.loader === 'Vanilla'}
            className="flex-1 h-9 px-3 bg-[#101216] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-teal-400 rounded-lg disabled:opacity-50"
          />
          <button
            type="button"
            disabled={formData.loader === 'Vanilla'}
            onClick={() => void loadLoaderVersions(formData.loader, formData.version)}
            className="h-9 px-4 bg-[#1f2937] border border-white/10 text-sm text-zinc-100 hover:bg-[#273244] rounded-lg transition-colors disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </div>

      <aside className="w-52 min-h-0 border-l border-white/5 bg-[#161a20] p-3 flex flex-col">
        <div className="text-sm font-semibold text-zinc-100 mb-3">Mod Loader</div>
        <div className="space-y-1.5">
          {LOADER_OPTIONS.map((option) => {
            const isSelected = formData.loader === option.id
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleLoaderSelect(option.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-left rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-[linear-gradient(180deg,rgba(251,146,60,0.16),rgba(245,158,11,0.08))] border-amber-400/50 shadow-[0_8px_24px_rgba(249,115,22,0.12)]'
                    : 'bg-transparent border-transparent hover:bg-white/5 hover:border-white/10'
                }`}
              >
                <span className={`w-3 h-3 rounded-full border border-black/50 shrink-0 ${option.accent}`}></span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-medium ${isSelected ? 'text-white' : 'text-zinc-200'}`}>
                    {option.label}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </aside>
    </div>
  )

  const renderCustomView = (): React.JSX.Element => (
    <>
      {renderVersionBrowser('Custom', 'Selecciona la version de Minecraft que quieres usar en la instancia.')}
      {renderLoaderBrowser()}
    </>
  )

  const renderImportView = (): React.JSX.Element => (
    <>
      <div className="border border-white/6 bg-[#1c1f25]/90 rounded-2xl p-4 shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-zinc-100">Importar contenido local</div>
            <div className="text-sm text-zinc-500 mt-1">
              Mango copiara mods, mundos, packs y configuracion util desde una carpeta existente.
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handlePickImportSource()}
            disabled={isPickingImportSource}
            className="h-10 px-4 bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] border border-amber-300/20 text-sm font-semibold text-white hover:brightness-110 rounded-xl transition-all disabled:opacity-60 disabled:hover:brightness-100"
          >
            {isPickingImportSource ? 'Abriendo...' : importSource ? 'Cambiar carpeta' : 'Elegir carpeta'}
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-white/6 bg-[#111319] p-4">
          {importSource ? (
            <div className="space-y-4">
              <div>
                <div className="text-xs uppercase tracking-wide text-zinc-500">Origen</div>
                <div className="text-sm text-zinc-100 mt-1 break-all">{importSource.sourcePath}</div>
              </div>

              <div className="grid grid-cols-5 gap-3">
                <div className="rounded-xl border border-white/6 bg-[#171a20] px-3 py-3">
                  <div className="text-xs text-zinc-500">Mods</div>
                  <div className="text-lg font-semibold text-zinc-100 mt-1">{importSource.contentCounts.mods}</div>
                </div>
                <div className="rounded-xl border border-white/6 bg-[#171a20] px-3 py-3">
                  <div className="text-xs text-zinc-500">Mundos</div>
                  <div className="text-lg font-semibold text-zinc-100 mt-1">{importSource.contentCounts.worlds}</div>
                </div>
                <div className="rounded-xl border border-white/6 bg-[#171a20] px-3 py-3">
                  <div className="text-xs text-zinc-500">Resourcepacks</div>
                  <div className="text-lg font-semibold text-zinc-100 mt-1">{importSource.contentCounts.resourcepacks}</div>
                </div>
                <div className="rounded-xl border border-white/6 bg-[#171a20] px-3 py-3">
                  <div className="text-xs text-zinc-500">Shaderpacks</div>
                  <div className="text-lg font-semibold text-zinc-100 mt-1">{importSource.contentCounts.shaderpacks}</div>
                </div>
                <div className="rounded-xl border border-white/6 bg-[#171a20] px-3 py-3">
                  <div className="text-xs text-zinc-500">Screenshots</div>
                  <div className="text-lg font-semibold text-zinc-100 mt-1">{importSource.contentCounts.screenshots}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="px-3 py-1 rounded-full bg-white/5 text-xs text-zinc-300">
                  Nombre sugerido: {importSource.suggestedName}
                </span>
                {importSource.detectedVersion && (
                  <span className="px-3 py-1 rounded-full bg-cyan-500/10 text-xs text-cyan-100">
                    MC {importSource.detectedVersion}
                  </span>
                )}
                {importSource.detectedLoader && (
                  <span className="px-3 py-1 rounded-full bg-amber-500/10 text-xs text-amber-100">
                    {importSource.detectedLoader}
                    {importSource.detectedLoaderVersion ? ` ${importSource.detectedLoaderVersion}` : ''}
                  </span>
                )}
              </div>

              <div className="text-xs leading-6 text-zinc-500">
                Se importaran carpetas utiles como <span className="text-zinc-300">mods</span>, <span className="text-zinc-300">config</span>, <span className="text-zinc-300">saves</span>, <span className="text-zinc-300">resourcepacks</span>, <span className="text-zinc-300">shaderpacks</span> y algunos archivos clave del perfil.
              </div>
            </div>
          ) : (
            <div className="py-10 text-center">
              <div className="text-lg font-semibold text-zinc-100">Selecciona una carpeta para empezar</div>
              <div className="text-sm text-zinc-500 mt-2">
                Funciona muy bien con instancias de Prism, MultiMC o una carpeta local preparada por ti.
              </div>
            </div>
          )}
        </div>
      </div>

      {renderVersionBrowser('Version base', 'Elige la version de Minecraft con la que Mango reconstruira la instancia importada.')}
      {renderLoaderBrowser()}
    </>
  )

  const renderModpacksView = (): React.JSX.Element => (
    <div className="border border-white/6 bg-[#1c1f25]/90 rounded-2xl min-h-[520px] flex min-w-0 overflow-hidden shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="w-[380px] border-r border-white/5 bg-[#171a20] p-4 flex flex-col min-h-0">
        <div className="text-sm font-semibold text-zinc-100">Explorar modpacks</div>
        <div className="text-xs text-zinc-500 mt-1">
          Busca packs de Modrinth e instalalos directo como nueva instancia.
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input
            type="text"
            value={modpackQuery}
            onChange={(e) => setModpackQuery(e.target.value)}
            placeholder="Buscar modpacks"
            className="flex-1 h-10 px-3 bg-[#101216] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400 rounded-xl"
          />
          <button
            type="button"
            onClick={() => void performModpackSearch(modpackQuery)}
            className="h-10 px-4 bg-[#1f2937] border border-white/10 text-sm text-zinc-100 hover:bg-[#273244] rounded-xl transition-colors"
          >
            Refresh
          </button>
        </div>

        <div className="mt-4 flex-1 min-h-0 border border-white/6 rounded-2xl bg-[#101216]/85 overflow-y-auto custom-scrollbar">
          {isLoadingModpacks ? (
            <div className="h-full flex items-center justify-center text-sm text-zinc-500">Cargando modpacks...</div>
          ) : modpackError ? (
            <div className="h-full flex items-center justify-center text-sm text-red-200 px-6 text-center">{modpackError}</div>
          ) : modpackResults.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-zinc-500 px-6 text-center">
              No se encontraron modpacks con esa busqueda.
            </div>
          ) : (
            modpackResults.map((pack) => {
              const isSelected = selectedModpack?.project_id === pack.project_id
              return (
                <button
                  key={pack.project_id}
                  type="button"
                  onClick={() => setSelectedModpack(pack)}
                  className={`w-full px-4 py-3 text-left border-b border-white/5 transition-colors ${
                    isSelected ? 'bg-amber-500/10' : 'hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#1b1f27] shrink-0 border border-white/5">
                      {pack.icon_url ? (
                        <img src={pack.icon_url} alt={pack.title} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full bg-[radial-gradient(circle_at_top_left,#f59e0b_0%,#fb923c_40%,#5b2a11_100%)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className={`text-sm font-semibold ${isSelected ? 'text-amber-100' : 'text-zinc-100'}`}>
                        {pack.title}
                      </div>
                      <div className="text-xs text-zinc-500 mt-1 line-clamp-2">{pack.description}</div>
                      <div className="flex items-center gap-3 text-[11px] text-zinc-500 mt-2">
                        <span>{pack.author}</span>
                        <span>{formatDownloads(pack.downloads)} descargas</span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      <div className="flex-1 min-w-0 min-h-0 p-5 flex flex-col">
        {selectedModpack ? (
          <>
            <div className="flex items-start gap-4">
              <div className="w-20 h-20 rounded-2xl overflow-hidden bg-[#1b1f27] border border-white/5 shrink-0">
                {selectedModpack.icon_url ? (
                  <img src={selectedModpack.icon_url} alt={selectedModpack.title} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[radial-gradient(circle_at_top_left,#f59e0b_0%,#fb923c_40%,#5b2a11_100%)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-2xl font-semibold text-zinc-100">{selectedModpack.title}</div>
                <div className="text-sm text-zinc-400 mt-1">por {selectedModpack.author}</div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {(selectedModpack.categories ?? [])
                    .filter((entry) => ['fabric', 'quilt', 'forge', 'neoforge'].includes(entry))
                    .map((entry) => (
                      <span key={entry} className="px-3 py-1 rounded-full bg-white/5 text-xs text-zinc-200">
                        {entry}
                      </span>
                    ))}
                  {(selectedModpack.versions ?? []).slice(0, 4).map((entry) => (
                    <span key={entry} className="px-3 py-1 rounded-full bg-cyan-500/10 text-xs text-cyan-100">
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/6 bg-[#171a20] px-4 py-4">
                <div className="text-xs uppercase tracking-wide text-zinc-500">Descargas</div>
                <div className="text-xl font-semibold text-zinc-100 mt-2">{formatDownloads(selectedModpack.downloads)}</div>
              </div>
              <div className="rounded-2xl border border-white/6 bg-[#171a20] px-4 py-4">
                <div className="text-xs uppercase tracking-wide text-zinc-500">Versiones</div>
                <div className="text-xl font-semibold text-zinc-100 mt-2">{selectedModpack.versions?.length ?? 0}</div>
              </div>
              <div className="rounded-2xl border border-white/6 bg-[#171a20] px-4 py-4">
                <div className="text-xs uppercase tracking-wide text-zinc-500">Loader sugerido</div>
                <div className="text-xl font-semibold text-zinc-100 mt-2">
                  {pickLoaderFromCategories(selectedModpack.categories)}
                </div>
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/6 bg-[#111319] p-5">
              <div className="text-sm font-semibold text-zinc-100">Resumen</div>
              <div className="text-sm text-zinc-400 leading-7 mt-3">
                {selectedModpack.description || 'Este modpack no tiene descripcion corta disponible.'}
              </div>
              <div className="text-xs text-zinc-500 mt-4">
                Puedes abrir su pagina, usarlo como base o instalar una version concreta directamente en Mango.
              </div>
            </div>

            <div className="mt-6 rounded-2xl border border-white/6 bg-[#111319] p-5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-zinc-100">Version del pack</div>
                  <div className="text-xs text-zinc-500 mt-1">
                    Elige que release del modpack quieres instalar.
                  </div>
                </div>
                {isLoadingModpackVersions && <div className="text-xs text-zinc-500">Cargando versiones...</div>}
              </div>

              <div className="mt-4">
                {isLoadingModpackVersions ? (
                  <div className="h-24 rounded-xl border border-white/6 bg-[#171a20] flex items-center justify-center text-sm text-zinc-500">
                    Buscando releases del modpack...
                  </div>
                ) : modpackVersions.length === 0 ? (
                  <div className="h-24 rounded-xl border border-white/6 bg-[#171a20] flex items-center justify-center text-sm text-zinc-500">
                    Este modpack no devolvio versiones instalables.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                    {modpackVersions.map((version) => {
                      const isSelected = selectedModpackVersionId === version.id
                      return (
                        <button
                          key={version.id}
                          type="button"
                          onClick={() => setSelectedModpackVersionId(version.id)}
                          className={`w-full rounded-xl border px-3 py-3 text-left transition-colors ${
                            isSelected
                              ? 'border-amber-400/50 bg-amber-500/10'
                              : 'border-white/6 bg-[#171a20] hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div className={`text-sm font-semibold ${isSelected ? 'text-amber-100' : 'text-zinc-100'}`}>
                                {version.version_number}
                              </div>
                              <div className="text-xs text-zinc-500 mt-1">
                                {version.name || 'Release del modpack'}
                              </div>
                            </div>
                            <div className="text-xs text-zinc-500">{formatReleaseDate(version.date_published)}</div>
                          </div>
                          <div className="flex flex-wrap gap-2 mt-3">
                            {version.game_versions.slice(0, 3).map((entry) => (
                              <span key={entry} className="px-2.5 py-1 rounded-full bg-cyan-500/10 text-[11px] text-cyan-100">
                                MC {entry}
                              </span>
                            ))}
                            {version.loaders.slice(0, 3).map((entry) => (
                              <span key={entry} className="px-2.5 py-1 rounded-full bg-white/5 text-[11px] text-zinc-200">
                                {entry}
                              </span>
                            ))}
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-auto pt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => void window.api.openExternalUrl(`https://modrinth.com/modpack/${selectedModpack.slug}`)}
                className="h-10 px-4 bg-[#111318] border border-white/10 text-sm text-zinc-200 hover:bg-[#1b1f27] rounded-xl transition-colors"
              >
                Abrir en Modrinth
              </button>
              <button
                type="button"
                onClick={handleUseModpackPreset}
                className="h-10 px-4 bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] border border-amber-300/20 text-sm font-semibold text-white hover:brightness-110 rounded-xl transition-all"
              >
                Usar como base
              </button>
              <button
                type="button"
                disabled={!selectedModpackVersion || isInstallingModpack || isLoadingModpackVersions}
                onClick={() => void handleInstallModpack()}
                className="h-10 px-4 bg-[linear-gradient(135deg,#22c55e_0%,#14b8a6_100%)] border border-emerald-300/20 text-sm font-semibold text-white hover:brightness-110 rounded-xl transition-all disabled:opacity-50 disabled:hover:brightness-100"
              >
                {isInstallingModpack ? 'Instalando...' : 'Instalar ahora'}
              </button>
            </div>
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-center">
            <div>
              <div className="text-xl font-semibold text-zinc-100">Selecciona un modpack</div>
              <div className="text-sm text-zinc-500 mt-2">
                Veras sus datos aqui y podras instalarlo o usarlo como base para una instancia manual.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  return (
    <form
      onSubmit={handlePrimaryAction}
      className="w-full h-full flex flex-col bg-[#17181c] text-zinc-100 overflow-hidden select-none"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/5 bg-[linear-gradient(90deg,#1d2228_0%,#20252d_52%,#1a1d23_100%)] drag-region">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)]"></span>
          Nueva Instancia
        </div>
        <button
          type="button"
          onClick={handleCancel}
          className="no-drag px-2 py-1 text-zinc-400 hover:text-white hover:bg-white/5 transition-colors rounded-sm"
        >
          ×
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        <aside className="w-36 bg-[#14161a] border-r border-white/5 p-3 flex flex-col gap-2">
          <div className="w-full aspect-square border border-white/5 bg-[radial-gradient(circle_at_top_left,#f9a826_0%,#f97316_35%,#5b2a11_75%,#22130d_100%)] rounded-xl overflow-hidden relative shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
            <div className="absolute inset-x-3 top-4 h-4 rounded bg-black/12"></div>
            <div className="absolute left-0 right-0 bottom-0 h-10 bg-[linear-gradient(180deg,transparent_0%,rgba(15,23,42,0.18)_100%)]"></div>
            <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(255,255,255,0.18),transparent_35%)]"></div>
          </div>

          <div className="mt-1 rounded-xl border border-white/5 bg-[#1a1d22] p-1.5 flex flex-col gap-1">
            {SOURCE_ITEMS.map((item) => {
              const isActive = activeSource === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSource(item.id)
                    setActionMessage(null)
                  }}
                  className={`px-3 py-2.5 text-left rounded-lg transition-all ${
                    isActive
                      ? 'bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] text-[#1e160b] font-semibold shadow-[0_10px_24px_rgba(249,115,22,0.22)]'
                      : 'bg-transparent text-zinc-400 hover:bg-white/5 hover:text-zinc-200'
                  }`}
                >
                  <div className="text-sm">{item.label}</div>
                </button>
              )
            })}
          </div>
        </aside>

        <div className="flex-1 min-h-0 flex flex-col bg-[radial-gradient(circle_at_top,#21252e_0%,#17181c_52%)]">
          <div className="p-4 border-b border-white/5 bg-[#1c1f25]/90">
            <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
              <label className="text-sm text-zinc-100">Nombre:</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={importSource?.suggestedName || selectedModpack?.title || formData.version || 'Mi instancia'}
                className="h-9 px-3 bg-[#101216] border border-white/10 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400 rounded-lg transition-colors"
                autoFocus
              />
              <label className="text-sm text-zinc-100">Grupo:</label>
              <div className="h-9 px-3 bg-[#101216] border border-white/10 text-sm text-zinc-500 rounded-lg flex items-center justify-between">
                <span>Sin grupo</span>
                <span>▾</span>
              </div>
            </div>

            {actionMessage && (
              <div className={`mt-3 rounded-xl border px-3 py-2 text-sm ${bannerClasses}`}>{actionMessage.text}</div>
            )}
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-4 bg-transparent">
            <div className="min-h-full flex flex-col gap-4">
              {activeSource === 'Custom' && renderCustomView()}
              {activeSource === 'Import' && renderImportView()}
              {activeSource === 'Modpacks' && renderModpacksView()}
            </div>
          </div>

          <div className="px-4 py-3 border-t border-white/5 bg-[#1c1f25]/95 flex items-center justify-between gap-3">
            <div className="text-xs text-zinc-500">{currentSourceLabel}</div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="h-9 px-5 bg-[#111318] border border-white/10 text-sm text-zinc-200 hover:bg-[#1b1f27] rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPrimaryDisabled}
                className="h-9 px-6 bg-[linear-gradient(135deg,#f59e0b_0%,#f97316_100%)] border border-amber-300/20 text-sm font-semibold text-white hover:brightness-110 rounded-lg transition-all disabled:opacity-50 disabled:hover:brightness-100"
              >
                {primaryLabel}
              </button>
            </div>
          </div>
        </div>
      </div>
    </form>
  )
}

export default CreateInstanceWindow
