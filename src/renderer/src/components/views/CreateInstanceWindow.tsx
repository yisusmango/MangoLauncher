import { useEffect, useState } from 'react'
import {
  DEFAULT_INSTANCE_ICON,
  PRESET_INSTANCE_ICONS,
  getInstanceIconText,
  resolvePresetInstanceIcon,
  resolveInstanceIconSource
} from '../../utils/instanceIcons'
import { useI18n } from '../../i18n'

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
  descriptionEs: string
  descriptionEn: string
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
  {
    id: 'Vanilla',
    label: 'None',
    accent: 'bg-zinc-400',
    descriptionEs: 'Instancia limpia sin mod loader.',
    descriptionEn: 'Clean instance with no mod loader.'
  },
  {
    id: 'NeoForge',
    label: 'NeoForge',
    accent: 'bg-teal-400',
    descriptionEs: 'La rama moderna del ecosistema Forge.',
    descriptionEn: 'The modern branch of the Forge ecosystem.'
  },
  {
    id: 'Forge',
    label: 'Forge',
    accent: 'bg-orange-400',
    descriptionEs: 'Compatibilidad clasica para muchos mods.',
    descriptionEn: 'Classic compatibility for many mods.'
  },
  {
    id: 'Fabric',
    label: 'Fabric',
    accent: 'bg-cyan-400',
    descriptionEs: 'Ligero y rapido para packs modernos.',
    descriptionEn: 'Lightweight and fast for modern packs.'
  },
  {
    id: 'Quilt',
    label: 'Quilt',
    accent: 'bg-amber-300',
    descriptionEs: 'Fork de Fabric con su propio loader.',
    descriptionEn: 'Fabric fork with its own loader.'
  }
]

const SOURCE_ITEMS: Array<{ id: SourceView; labelEs: string; labelEn: string }> = [
  { id: 'Custom', labelEs: 'Personalizada', labelEn: 'Custom' },
  { id: 'Import', labelEs: 'Importar', labelEn: 'Import' },
  { id: 'Modpacks', labelEs: 'Modpacks', labelEn: 'Modpacks' }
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

function formatReleaseDate(releaseTime: string, isEn: boolean): string {
  const parsedDate = new Date(releaseTime)
  if (Number.isNaN(parsedDate.getTime())) return '--'
  return parsedDate.toLocaleDateString(isEn ? 'en-US' : 'es-MX', {
    month: '2-digit',
    day: '2-digit',
    year: '2-digit'
  })
}

function formatDownloads(downloads: number, isEn: boolean): string {
  return new Intl.NumberFormat(isEn ? 'en-US' : 'es-MX', { notation: 'compact', maximumFractionDigits: 1 }).format(
    downloads
  )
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
  const { isEn, tr } = useI18n()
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
  const [selectedIcon, setSelectedIcon] = useState<string>(DEFAULT_INSTANCE_ICON)
  const [isIconPickerOpen, setIsIconPickerOpen] = useState(false)
  const [pickerSelectedIcon, setPickerSelectedIcon] = useState<string>(DEFAULT_INSTANCE_ICON)
  const [iconSearch, setIconSearch] = useState('')
  const [isPickingIconFile, setIsPickingIconFile] = useState(false)

  const filteredVersions = versions.filter((version) => {
    return version.type === selectedVersionFilter && version.id.toLowerCase().includes(versionSearch.trim().toLowerCase())
  })

  const filteredLoaderVersions = loaderVersions.filter((loaderVersion) =>
    loaderVersion.version.toLowerCase().includes(loaderSearch.trim().toLowerCase())
  )

  const selectedLoaderOption = LOADER_OPTIONS.find((option) => option.id === formData.loader) ?? LOADER_OPTIONS[0]
  const hasVisibleSelectedVersion = filteredVersions.some((version) => version.id === formData.version)
  const currentSourceItem = SOURCE_ITEMS.find((item) => item.id === activeSource)
  const currentSourceLabel = currentSourceItem
    ? isEn
      ? currentSourceItem.labelEn
      : currentSourceItem.labelEs
    : tr('Personalizada', 'Custom')
  const selectedModpackVersion = modpackVersions.find((entry) => entry.id === selectedModpackVersionId) ?? null
  const selectedIconSource = resolveInstanceIconSource(selectedIcon)
  const pickerSelectedIconSource = resolveInstanceIconSource(pickerSelectedIcon)
  const pickerSelectedPresetIcon = resolvePresetInstanceIcon(pickerSelectedIcon)
  const filteredPresetIcons = PRESET_INSTANCE_ICONS.filter((entry) => {
    const search = iconSearch.trim().toLowerCase()
    if (!search) return true
    return (
      entry.label.toLowerCase().includes(search) ||
      entry.keywords.some((keyword) => keyword.toLowerCase().includes(search))
    )
  })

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
      setActionMessage({
        tone: 'error',
        text: tr('No se pudieron cargar las versiones de Minecraft.', 'Could not load Minecraft versions.')
      })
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
      setModpackError(
        tr('No se pudieron cargar los modpacks. Revisa tu conexión.', 'Could not load modpacks. Check your connection.')
      )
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
      setModpackError(
        tr('No se pudieron cargar las versiones de este modpack.', 'Could not load versions for this modpack.')
      )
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

  useEffect(() => {
    if (!isIconPickerOpen) return
    setPickerSelectedIcon(selectedIcon)
  }, [isIconPickerOpen, selectedIcon])

  const handleCancel = (): void => {
    window.api.closeCreateInstanceWindow()
  }

  const handleOpenIconPicker = (): void => {
    setPickerSelectedIcon(selectedIcon)
    setIsIconPickerOpen(true)
  }

  const handleCloseIconPicker = (): void => {
    setPickerSelectedIcon(selectedIcon)
    setIsIconPickerOpen(false)
  }

  const handleApplyIconPicker = (): void => {
    setSelectedIcon(pickerSelectedIcon)
    setIsIconPickerOpen(false)
    setActionMessage({
      tone: 'success',
      text: tr('Icono de la instancia actualizado.', 'Instance icon updated.')
    })
  }

  const handlePickCustomIcon = async (): Promise<void> => {
    setIsPickingIconFile(true)

    try {
      const iconUrl = await window.api.selectInstanceIcon()
      if (!iconUrl) return

      setPickerSelectedIcon(iconUrl)
    } catch (error) {
      console.error('Error seleccionando icono:', error)
      setActionMessage({
        tone: 'error',
        text: tr('No se pudo cargar la imagen para el icono.', 'Could not load icon image.')
      })
    } finally {
      setIsPickingIconFile(false)
    }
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
        text: tr(
          `Carpeta lista para importar: ${summary.suggestedName || summary.sourcePath}`,
          `Folder ready to import: ${summary.suggestedName || summary.sourcePath}`
        )
      })
    } catch (error) {
      console.error('Error seleccionando carpeta para importar:', error)
      setActionMessage({
        tone: 'error',
        text: tr('No se pudo abrir el selector de carpetas.', 'Could not open folder picker.')
      })
    } finally {
      setIsPickingImportSource(false)
    }
  }

  const handleUseModpackPreset = (): void => {
    if (!selectedModpack) {
      setActionMessage({
        tone: 'error',
        text: tr('Selecciona un modpack antes de usarlo como base.', 'Select a modpack before using it as a base.')
      })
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
      text: tr(
        `${selectedModpack.title} ahora está cargado como base. Ajusta la versión o loader si quieres y crea la instancia.`,
        `${selectedModpack.title} is now loaded as a base. Adjust the version or loader if needed and create the instance.`
      )
    })
  }

  const handleInstallModpack = async (): Promise<void> => {
    if (!selectedModpack || !selectedModpackVersionId) {
      setActionMessage({
        tone: 'error',
        text: tr('Selecciona un modpack y una versión antes de instalar.', 'Select a modpack and version before installing.')
      })
      return
    }

    setIsInstallingModpack(true)
    setActionMessage(null)

    try {
      const result = await window.api.installModpack({
        projectId: selectedModpack.project_id,
        versionId: selectedModpackVersionId,
        name: formData.name.trim() || selectedModpack.title,
        icon: selectedIcon
      })

      setActionMessage({
        tone: 'success',
        text: tr(
          `${selectedModpack.title} se instaló como nueva instancia con ${result.installedFiles} archivos del pack.`,
          `${selectedModpack.title} was installed as a new instance with ${result.installedFiles} pack files.`
        )
      })
    } catch (error) {
      console.error('Error instalando modpack:', error)
      setActionMessage({
        tone: 'error',
        text: tr('No se pudo instalar el modpack seleccionado.', 'Could not install the selected modpack.')
      })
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
      setActionMessage({
        tone: 'error',
        text: tr('Selecciona una versión de Minecraft.', 'Select a Minecraft version.')
      })
      return
    }

    if (formData.loader !== 'Vanilla' && !formData.loaderVersion) {
      setActionMessage({
        tone: 'error',
        text: tr('Selecciona una versión del mod loader.', 'Select a mod loader version.')
      })
      return
    }

    try {
      if (activeSource === 'Import') {
        if (!importSource) {
          setActionMessage({
            tone: 'error',
            text: tr('Selecciona una carpeta para importar primero.', 'Select a folder to import first.')
          })
          return
        }

        setIsImporting(true)
        const result = await window.api.importInstance({
          sourcePath: importSource.sourcePath,
          name: finalName,
          version: formData.version,
          loader: formData.loader,
          loaderVersion: formData.loader !== 'Vanilla' ? formData.loaderVersion : undefined,
          icon: selectedIcon
        })

        setActionMessage({
          tone: 'success',
          text: tr(
            `Se importaron ${result.importedEntries.length || 0} elementos a la nueva instancia.`,
            `Imported ${result.importedEntries.length || 0} items into the new instance.`
          )
        })
        return
      }

      await window.api.createInstance({
        name: finalName,
        version: formData.version,
        loader: formData.loader,
        loaderVersion: formData.loader !== 'Vanilla' ? formData.loaderVersion : undefined,
        icon: selectedIcon
      })
    } catch (error) {
      console.error('Error creando o importando instancia:', error)
      setActionMessage({
        tone: 'error',
        text: tr('No se pudo completar la acción.', 'Could not complete the action.')
      })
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
        ? tr('Importando...', 'Importing...')
        : tr('Importar', 'Import')
      : activeSource === 'Modpacks'
      ? isInstallingModpack
        ? tr('Instalando...', 'Installing...')
        : tr('Instalar Pack', 'Install Pack')
      : tr('Crear', 'Create')

  const bannerClasses =
    actionMessage?.tone === 'error'
      ? 'border-red-400/20 bg-red-500/10 text-red-100'
      : actionMessage?.tone === 'success'
      ? 'border-emerald-400/20 bg-emerald-500/10 text-emerald-100'
      : 'border-amber-300/20 bg-amber-500/10 text-amber-50'

  const renderVersionBrowser = (title: string, sideNote?: string): React.JSX.Element => (
    <div className="flex h-[340px] max-h-[46vh] min-h-[260px] shrink-0 flex-col rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="border-b border-[color:var(--app-border)] bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent)] px-4 py-3">
        <div className="text-sm font-semibold text-[var(--app-text)]">{title}</div>
        {sideNote && <div className="mt-1 text-xs text-[var(--app-subtle)]">{sideNote}</div>}
      </div>

      <div className="flex-1 min-h-0 flex">
        <div className="flex-1 min-w-0 flex flex-col p-3">
          <div className="flex items-center justify-between pb-2 text-xs uppercase tracking-wide text-[var(--app-muted)]">
            <span>{tr('Versión', 'Version')}</span>
            <div className="grid grid-cols-[100px_80px] gap-3 pr-4">
              <span>{tr('Canal', 'Channel')}</span>
              <span>{tr('Fecha', 'Date')}</span>
            </div>
          </div>

          <div className="custom-scrollbar flex-1 min-h-0 overflow-y-auto rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)]">
            {isLoadingVersions ? (
              <div className="flex h-full items-center justify-center text-sm text-[var(--app-subtle)]">
                {tr('Cargando versiones...', 'Loading versions...')}
              </div>
            ) : filteredVersions.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-[var(--app-subtle)]">
                {tr('No se encontraron versiones.', 'No versions found.')}
              </div>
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
                        : 'bg-transparent text-[var(--app-text)] hover:bg-[var(--app-surface-3)]'
                    }`}
                  >
                    <span className="truncate">{version.id}</span>
                    <span className={isSelected ? 'text-[#2a1908]' : 'text-[var(--app-muted)]'}>
                      {formatVersionType(version.type)}
                    </span>
                    <span className={isSelected ? 'text-[#2a1908]' : 'text-[var(--app-muted)]'}>
                      {formatReleaseDate(version.releaseTime, isEn)}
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
              placeholder={tr('Buscar versión', 'Search version')}
              className="h-9 flex-1 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)] placeholder:text-[var(--app-subtle)] focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void loadVersions()}
              className="h-9 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 text-sm text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-3)]"
            >
              {tr('Actualizar', 'Refresh')}
            </button>
          </div>
        </div>

        <aside className="flex w-44 flex-col gap-3 border-l border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-3">
          <div className="text-xs uppercase tracking-wide text-[var(--app-muted)]">
            {tr('Tipo de versión', 'Version type')}
          </div>
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2 text-[var(--app-text)]">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'release'}
                onChange={() => setSelectedVersionFilter('release')}
                className="accent-amber-400"
              />
              Releases
            </label>
            <label className="flex items-center gap-2 text-[var(--app-text)]">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'snapshot'}
                onChange={() => setSelectedVersionFilter('snapshot')}
                className="accent-cyan-400"
              />
              Snapshots
            </label>
            <label className="flex items-center gap-2 text-[var(--app-text)]">
              <input
                type="radio"
                name="minecraft-version-filter"
                checked={selectedVersionFilter === 'old_beta'}
                onChange={() => setSelectedVersionFilter('old_beta')}
                className="accent-teal-400"
              />
              Betas
            </label>
            <label className="flex items-center gap-2 text-[var(--app-text)]">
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
            <div className="border-t border-[color:var(--app-border)] pt-3 text-xs leading-6 text-[var(--app-subtle)]">
              {tr(
                'Elige la versión base con la que Mango recreará la parte descargable de la instancia importada.',
                'Choose the base version Mango will use to rebuild the downloadable files for the imported instance.'
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  )

  const renderLoaderBrowser = (): React.JSX.Element => (
    <div className="flex h-[320px] min-h-[220px] min-w-0 shrink-0 overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col p-3">
        <div className="flex items-center justify-between pb-2">
          <div>
            <div className="text-sm font-semibold text-[var(--app-text)]">
              {formData.loader === 'Vanilla'
                ? 'Mod Loader'
                : `${formData.loader} ${tr('para', 'for')} ${formData.version}`}
            </div>
            <div className="mt-1 text-xs text-[var(--app-subtle)]">
              {formData.loader === 'Vanilla'
                ? tr(
                    'Selecciona un mod loader en la barra lateral para ver sus versiones.',
                    'Select a mod loader in the sidebar to view its versions.'
                  )
                : isEn
                  ? selectedLoaderOption.descriptionEn
                  : selectedLoaderOption.descriptionEs}
            </div>
          </div>
          {formData.loader !== 'Vanilla' && (
            <div className="text-xs text-[var(--app-subtle)]">
              {filteredLoaderVersions.length} {tr('versiones mostradas', 'versions shown')}
            </div>
          )}
        </div>

        <div className="flex-1 min-h-0 overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)]">
          {formData.loader === 'Vanilla' ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="px-6 py-4 bg-[linear-gradient(135deg,#fff7ed_0%,#ffedd5_100%)] text-[#7c2d12] rounded-2xl shadow text-2xl font-semibold border border-amber-200/70">
                {tr('Selecciona un mod loader.', 'Select a mod loader.')}
              </div>
            </div>
          ) : isLoadingLoaderVersions ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--app-subtle)]">
              {tr('Buscando versiones compatibles...', 'Finding compatible versions...')}
            </div>
          ) : filteredLoaderVersions.length === 0 ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-[var(--app-subtle)]">
              {tr(
                `No hay versiones de ${formData.loader} compatibles con Minecraft ${formData.version}.`,
                `No ${formData.loader} versions compatible with Minecraft ${formData.version}.`
              )}
            </div>
          ) : (
            <div className="h-full overflow-y-auto custom-scrollbar">
              <div className="sticky top-0 z-10 grid grid-cols-[minmax(0,1fr)_110px_90px] gap-3 border-b border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-2 text-xs uppercase tracking-wide text-[var(--app-muted)]">
                <span>{tr('Versión loader', 'Loader version')}</span>
                <span>Compat.</span>
                <span>{tr('Estado', 'Status')}</span>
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
                        : 'bg-transparent text-[var(--app-text)] hover:bg-[var(--app-surface-3)]'
                    }`}
                  >
                    <span className="truncate">{loaderVersion.version}</span>
                    <span className={isSelected ? 'text-[#08201a]' : 'text-[var(--app-muted)]'}>MC {formData.version}</span>
                    <span className={isSelected ? 'text-[#08201a]' : 'text-[var(--app-muted)]'}>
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
            placeholder={tr('Buscar loader', 'Search loader')}
            disabled={formData.loader === 'Vanilla'}
            className="h-9 flex-1 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)] placeholder:text-[var(--app-subtle)] focus:border-teal-400 focus:outline-none disabled:opacity-50"
          />
          <button
            type="button"
            disabled={formData.loader === 'Vanilla'}
            onClick={() => void loadLoaderVersions(formData.loader, formData.version)}
            className="h-9 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 text-sm text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-3)] disabled:opacity-50"
          >
            {tr('Actualizar', 'Refresh')}
          </button>
        </div>
      </div>

      <aside className="flex min-h-0 w-52 flex-col border-l border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-3">
        <div className="mb-3 text-sm font-semibold text-[var(--app-text)]">Mod Loader</div>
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
                    : 'bg-transparent border-transparent hover:bg-[var(--app-surface-3)] hover:border-[color:var(--app-border)]'
                }`}
              >
                <span className={`w-3 h-3 rounded-full border border-black/50 shrink-0 ${option.accent}`}></span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-medium ${isSelected ? 'text-white' : 'text-[var(--app-text)]'}`}>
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
      {renderVersionBrowser(
        tr('Personalizada', 'Custom'),
        tr(
          'Selecciona la versión de Minecraft que quieres usar en la instancia.',
          'Select the Minecraft version you want to use for this instance.'
        )
      )}
      {renderLoaderBrowser()}
    </>
  )

  const renderImportView = (): React.JSX.Element => (
    <>
      <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4 shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-sm font-semibold text-[var(--app-text)]">
              {tr('Importar contenido local', 'Import local content')}
            </div>
            <div className="mt-1 text-sm text-[var(--app-subtle)]">
              {tr(
                'Mango copiará mods, mundos, packs y configuración útil desde una carpeta existente.',
                'Mango will copy mods, worlds, packs, and useful config from an existing folder.'
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handlePickImportSource()}
            disabled={isPickingImportSource}
            className="h-10 px-4 bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] border border-amber-300/20 text-sm font-semibold text-white hover:brightness-110 rounded-xl transition-all disabled:opacity-60 disabled:hover:brightness-100"
          >
            {isPickingImportSource
              ? tr('Abriendo...', 'Opening...')
              : importSource
                ? tr('Cambiar carpeta', 'Change folder')
                : tr('Elegir carpeta', 'Choose folder')}
          </button>
        </div>

          <div className="mt-4 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-4">
            {importSource ? (
              <div className="space-y-4">
                <div>
                  <div className="text-xs uppercase tracking-wide text-[var(--app-subtle)]">
                    {tr('Origen', 'Source')}
                  </div>
                  <div className="mt-1 break-all text-sm text-[var(--app-text)]">{importSource.sourcePath}</div>
                </div>

                <div className="grid grid-cols-5 gap-3">
                  <div className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-3">
                    <div className="text-xs text-[var(--app-subtle)]">Mods</div>
                    <div className="mt-1 text-lg font-semibold text-[var(--app-text)]">{importSource.contentCounts.mods}</div>
                  </div>
                  <div className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-3">
                    <div className="text-xs text-[var(--app-subtle)]">{tr('Mundos', 'Worlds')}</div>
                    <div className="mt-1 text-lg font-semibold text-[var(--app-text)]">{importSource.contentCounts.worlds}</div>
                  </div>
                  <div className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-3">
                    <div className="text-xs text-[var(--app-subtle)]">Resourcepacks</div>
                    <div className="mt-1 text-lg font-semibold text-[var(--app-text)]">{importSource.contentCounts.resourcepacks}</div>
                  </div>
                  <div className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-3">
                    <div className="text-xs text-[var(--app-subtle)]">Shaderpacks</div>
                    <div className="mt-1 text-lg font-semibold text-[var(--app-text)]">{importSource.contentCounts.shaderpacks}</div>
                  </div>
                  <div className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-3">
                    <div className="text-xs text-[var(--app-subtle)]">Screenshots</div>
                    <div className="mt-1 text-lg font-semibold text-[var(--app-text)]">{importSource.contentCounts.screenshots}</div>
                  </div>
                </div>

              <div className="flex flex-wrap gap-2">
                <span className="rounded-full bg-[var(--app-surface-3)] px-3 py-1 text-xs text-[var(--app-muted)]">
                  {tr('Nombre sugerido', 'Suggested name')}: {importSource.suggestedName}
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

              <div className="text-xs leading-6 text-[var(--app-subtle)]">
                {tr(
                  'Se importarán carpetas útiles como mods, config, saves, resourcepacks, shaderpacks y algunos archivos clave del perfil.',
                  'Useful folders like mods, config, saves, resourcepacks, shaderpacks, and key profile files will be imported.'
                )}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center">
              <div className="text-lg font-semibold text-[var(--app-text)]">
                {tr('Selecciona una carpeta para empezar', 'Select a folder to get started')}
              </div>
              <div className="mt-2 text-sm text-[var(--app-subtle)]">
                {tr(
                  'Funciona muy bien con instancias de Prism, MultiMC o una carpeta local preparada por ti.',
                  'Works great with Prism, MultiMC instances, or any local folder you prepared.'
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {renderVersionBrowser(
        tr('Versión base', 'Base version'),
        tr(
          'Elige la versión de Minecraft con la que Mango reconstruirá la instancia importada.',
          'Choose the Minecraft version Mango will use to rebuild the imported instance.'
        )
      )}
      {renderLoaderBrowser()}
    </>
  )

  const renderModpacksView = (): React.JSX.Element => (
    <div className="flex min-h-[520px] min-w-0 overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
      <div className="flex min-h-0 w-[380px] flex-col border-r border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-4">
        <div className="text-sm font-semibold text-[var(--app-text)]">
          {tr('Explorar modpacks', 'Browse modpacks')}
        </div>
        <div className="mt-1 text-xs text-[var(--app-subtle)]">
          {tr(
            'Busca packs de Modrinth e instálalos directo como nueva instancia.',
            'Search Modrinth modpacks and install them directly as a new instance.'
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          <input
            type="text"
            value={modpackQuery}
            onChange={(e) => setModpackQuery(e.target.value)}
            placeholder={tr('Buscar modpacks', 'Search modpacks')}
            className="h-10 flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 text-sm text-[var(--app-text)] placeholder:text-[var(--app-subtle)] focus:border-[var(--app-accent)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void performModpackSearch(modpackQuery)}
            className="h-10 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 text-sm font-medium text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-3)]"
          >
            {tr('Actualizar', 'Refresh')}
          </button>
        </div>

        <div className="custom-scrollbar mt-4 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70">
          {isLoadingModpacks ? (
            <div className="flex h-full items-center justify-center text-sm text-[var(--app-subtle)]">
              {tr('Cargando modpacks...', 'Loading modpacks...')}
            </div>
          ) : modpackError ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-red-400">
              {modpackError}
            </div>
          ) : modpackResults.length === 0 ? (
            <div className="flex h-full items-center justify-center px-6 text-center text-sm text-[var(--app-subtle)]">
              {tr('No se encontraron modpacks con esa búsqueda.', 'No modpacks found for that search.')}
            </div>
          ) : (
            modpackResults.map((pack) => {
              const isSelected = selectedModpack?.project_id === pack.project_id
              return (
                <button
                  key={pack.project_id}
                  type="button"
                  onClick={() => setSelectedModpack(pack)}
                  className={`w-full border-b border-[color:var(--app-border-soft)] px-4 py-3 text-left transition-colors ${
                    isSelected ? 'bg-[var(--app-accent-soft)]' : 'hover:bg-[var(--app-surface-3)]/60'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]">
                      {pack.icon_url ? (
                        <img src={pack.icon_url} alt={pack.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="h-full w-full bg-[var(--app-accent-soft)]" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-sm font-semibold ${
                          isSelected ? 'text-[var(--app-accent)]' : 'text-[var(--app-text)]'
                        }`}
                      >
                        {pack.title}
                      </div>
                      <div className="mt-1 line-clamp-2 text-xs text-[var(--app-muted)]">
                        {pack.description}
                      </div>
                      <div className="mt-2 flex items-center gap-3 text-[11px] text-[var(--app-subtle)]">
                        <span>{pack.author}</span>
                        <span>
                          {formatDownloads(pack.downloads, isEn)} {tr('descargas', 'downloads')}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col p-5">
        {selectedModpack ? (
          <>
            <div className="flex items-start gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]">
                {selectedModpack.icon_url ? (
                  <img
                    src={selectedModpack.icon_url}
                    alt={selectedModpack.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-[var(--app-accent-soft)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-2xl font-bold text-[var(--app-text)]">{selectedModpack.title}</div>
                <div className="mt-1 text-sm text-[var(--app-muted)]">
                  {tr('por', 'by')} {selectedModpack.author}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {(selectedModpack.categories ?? [])
                    .filter((entry) => ['fabric', 'quilt', 'forge', 'neoforge'].includes(entry))
                    .map((entry) => (
                      <span
                        key={entry}
                        className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-1 text-xs font-medium text-[var(--app-text)]"
                      >
                        {entry}
                      </span>
                    ))}
                  {(selectedModpack.versions ?? []).slice(0, 4).map((entry) => (
                    <span
                      key={entry}
                      className="rounded-full border border-[color:var(--app-accent)]/30 bg-[var(--app-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--app-accent)]"
                    >
                      {entry}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                  {tr('Descargas', 'Downloads')}
                </div>
                <div className="mt-1.5 text-xl font-bold tabular-nums text-[var(--app-text)]">
                  {formatDownloads(selectedModpack.downloads, isEn)}
                </div>
              </div>
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                  {tr('Versiones', 'Versions')}
                </div>
                <div className="mt-1.5 text-xl font-bold tabular-nums text-[var(--app-text)]">
                  {selectedModpack.versions?.length ?? 0}
                </div>
              </div>
              <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                  {tr('Loader sugerido', 'Suggested loader')}
                </div>
                <div className="mt-1.5 text-xl font-bold text-[var(--app-text)]">
                  {pickLoaderFromCategories(selectedModpack.categories)}
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[var(--app-subtle)]">
                {tr('Resumen', 'Summary')}
              </div>
              <div className="mt-2 text-sm leading-relaxed text-[var(--app-muted)]">
                {selectedModpack.description ||
                  tr(
                    'Este modpack no tiene descripción corta disponible.',
                    'This modpack has no short description available.'
                  )}
              </div>
              <div className="mt-3 text-xs text-[var(--app-subtle)]">
                {tr(
                  'Puedes abrir su página, usarlo como base o instalar una versión concreta directamente en Mango.',
                  'You can open its page, use it as a base, or install a specific version directly in Mango.'
                )}
              </div>
            </div>

            <div className="mt-5 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[var(--app-text)]">
                    {tr('Versión del pack', 'Pack version')}
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--app-subtle)]">
                    {tr(
                      'Elige qué release del modpack quieres instalar.',
                      'Choose which release of the modpack to install.'
                    )}
                  </div>
                </div>
                {isLoadingModpackVersions && (
                  <div className="text-xs text-[var(--app-subtle)]">
                    {tr('Cargando versiones...', 'Loading versions...')}
                  </div>
                )}
              </div>

              <div className="mt-3.5">
                {isLoadingModpackVersions ? (
                  <div className="flex h-24 items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-sm text-[var(--app-subtle)]">
                    {tr('Buscando releases del modpack...', 'Finding modpack releases...')}
                  </div>
                ) : modpackVersions.length === 0 ? (
                  <div className="flex h-24 items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-sm text-[var(--app-subtle)]">
                    {tr(
                      'Este modpack no devolvió versiones instalables.',
                      'This modpack returned no installable versions.'
                    )}
                  </div>
                ) : (
                  <div className="custom-scrollbar max-h-[210px] space-y-2 overflow-y-auto pr-1">
                    {modpackVersions.map((version) => {
                      const isSelected = selectedModpackVersionId === version.id
                      return (
                        <button
                          key={version.id}
                          type="button"
                          onClick={() => setSelectedModpackVersionId(version.id)}
                          className={`w-full rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                            isSelected
                              ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)]'
                              : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface)] hover:border-[color:var(--app-border)]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <div
                                className={`text-sm font-semibold ${
                                  isSelected ? 'text-[var(--app-accent)]' : 'text-[var(--app-text)]'
                                }`}
                              >
                                {version.version_number}
                              </div>
                              <div className="mt-0.5 text-xs text-[var(--app-muted)]">
                                {version.name || tr('Release del modpack', 'Modpack release')}
                              </div>
                            </div>
                            <div className="text-xs text-[var(--app-subtle)]">
                              {formatReleaseDate(version.date_published, isEn)}
                            </div>
                          </div>
                          <div className="mt-2.5 flex flex-wrap gap-1.5">
                            {version.game_versions.slice(0, 3).map((entry) => (
                              <span
                                key={entry}
                                className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[11px] text-[var(--app-text)]"
                              >
                                MC {entry}
                              </span>
                            ))}
                            {version.loaders.slice(0, 3).map((entry) => (
                              <span
                                key={entry}
                                className="rounded-md bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-accent)]"
                              >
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

            <div className="mt-auto flex items-center gap-3 pt-5">
              <button
                type="button"
                onClick={() => void window.api.openExternalUrl(`https://modrinth.com/modpack/${selectedModpack.slug}`)}
                className="h-10 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
              >
                {tr('Abrir en Modrinth', 'Open on Modrinth')}
              </button>
              <button
                type="button"
                onClick={handleUseModpackPreset}
                className="h-10 rounded-xl border border-[color:var(--app-accent)]/40 bg-[var(--app-accent-soft)] px-4 text-xs font-semibold text-[var(--app-accent)] transition-all hover:brightness-110"
              >
                {tr('Usar como base', 'Use as base')}
              </button>
              <button
                type="button"
                disabled={!selectedModpackVersion || isInstallingModpack || isLoadingModpackVersions}
                onClick={() => void handleInstallModpack()}
                className="h-10 rounded-xl bg-[var(--app-accent)] px-5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_22px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {isInstallingModpack ? tr('Instalando...', 'Installing...') : tr('Instalar ahora', 'Install now')}
              </button>
            </div>
          </>
        ) : (
          <div className="flex h-full items-center justify-center text-center">
            <div>
              <div className="text-lg font-bold text-[var(--app-text)]">
                {tr('Selecciona un modpack', 'Select a modpack')}
              </div>
              <div className="mt-1.5 text-xs text-[var(--app-muted)]">
                {tr(
                  'Verás sus datos aquí y podrás instalarlo o usarlo como base para una instancia manual.',
                  'View its details here and install it or use it as a base for a custom instance.'
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  const renderIconPicker = (): React.JSX.Element | null => {
    if (!isIconPickerOpen) return null
    return (
      <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-5 backdrop-blur-md">
        <div className="flex max-h-[calc(100vh-40px)] w-full max-w-5xl flex-col overflow-hidden rounded-[28px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-bg)_100%)] shadow-[0_32px_90px_rgba(0,0,0,0.5)]">
          <div className="flex items-center justify-between border-b border-[color:var(--app-border)] px-6 py-4">
            <div>
              <div className="text-lg font-semibold text-[var(--app-text)]">
                {tr('Elegir icono de la instancia', 'Choose instance icon')}
              </div>
              <div className="mt-1 text-sm text-[var(--app-subtle)]">
                {tr(
                  'Usa presets o sube una imagen personalizada desde tu PC.',
                  'Use built-in presets or upload a custom image from your PC.'
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleCloseIconPicker}
              className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 text-sm text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)]"
            >
              {tr('Cerrar', 'Close')}
            </button>
          </div>

          <div className="grid min-h-0 flex-1 gap-6 overflow-hidden p-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            <div className="space-y-4 overflow-y-auto pr-1 custom-scrollbar">
              <div className="rounded-[24px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface-2)_0%,var(--app-surface)_100%)] p-5">
                <div className="text-xs uppercase tracking-[0.28em] text-[var(--app-muted)]">
                  {tr('Vista previa', 'Preview')}
                </div>
                <div className="mt-4 rounded-[24px] border border-[color:var(--app-border)] bg-[radial-gradient(circle_at_top_left,var(--app-accent-haze),transparent_55%),var(--app-surface)] p-5">
                  <div className="flex items-center gap-4">
                    <div
                      className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-[22px] border border-[color:var(--app-border-soft)] bg-[linear-gradient(135deg,#fff7ed_0%,#f8fafc_100%)] p-2 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"
                      style={
                        pickerSelectedIconSource
                          ? {
                              backgroundImage: `url("${pickerSelectedIconSource}")`,
                              backgroundPosition: 'center',
                              backgroundRepeat: 'no-repeat',
                              backgroundSize: '82%'
                            }
                          : undefined
                      }
                    >
                      {pickerSelectedIconSource ? (
                        <img
                          src={pickerSelectedIconSource}
                          alt={pickerSelectedPresetIcon?.label ?? tr('Icono de la instancia', 'Instance icon')}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="text-4xl">{getInstanceIconText(pickerSelectedIcon) || '📦'}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--app-text)]">
                        {tr('Icono actual', 'Current icon')}
                      </div>
                      <div className="mt-1 text-sm leading-6 text-[var(--app-subtle)]">
                        {pickerSelectedPresetIcon?.label ??
                          tr(
                            'Este icono se verá en tu lista de instancias y en otras vistas del launcher.',
                            'This icon will appear in your instances list and other launcher views.'
                          )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handlePickCustomIcon()}
                disabled={isPickingIconFile}
                className="w-full rounded-2xl border border-amber-300/25 bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] px-4 py-3 text-sm font-semibold text-white transition-all hover:translate-y-[-1px] hover:brightness-110 disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:brightness-100"
              >
                {isPickingIconFile
                  ? tr('Abriendo selector...', 'Opening picker...')
                  : tr('Subir imagen propia', 'Upload custom image')}
              </button>

                <button
                  type="button"
                  onClick={() => setPickerSelectedIcon(DEFAULT_INSTANCE_ICON)}
                  className="w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-3 text-sm text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-3)]"
                >
                  {tr('Restablecer icono por defecto', 'Reset default icon')}
              </button>

              <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-4 text-sm leading-6 text-[var(--app-subtle)]">
                {tr(
                  'Usa un preset de Minecraft o sube tu propia imagen desde tu PC. Cuando elijas una, se aplicará también en la lista de instancias.',
                  'Use a Minecraft preset or upload your own image from your PC. Once selected, it will also apply in your instances list.'
                )}
              </div>
            </div>

            <div className="flex min-w-0 min-h-0 flex-col">
              <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-1.5">
                <div className="rounded-xl bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] px-4 py-2 text-sm font-medium text-white shadow-[0_12px_24px_rgba(249,115,22,0.24)]">
                  {tr('Presets Minecraft', 'Minecraft Presets')}
                </div>
              </div>

              <div className="mt-4 flex min-h-0 flex-1 flex-col rounded-[24px] border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-4">
                <input
                  type="text"
                  value={iconSearch}
                  onChange={(e) => setIconSearch(e.target.value)}
                  placeholder={tr(
                    'Buscar presets, por ejemplo: pico, creeper, cofre...',
                    'Search presets, e.g. pickaxe, creeper, chest...'
                  )}
                  className="h-11 w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 text-sm text-[var(--app-text)] placeholder:text-[var(--app-subtle)] focus:border-amber-400 focus:outline-none"
                />

                <div className="mt-4 grid min-h-0 flex-1 grid-cols-2 gap-3 overflow-y-auto pr-1 custom-scrollbar sm:grid-cols-3">
                  {filteredPresetIcons.map((entry) => {
                    const value = `preset:${entry.id}`
                    const isActive = pickerSelectedIcon === value

                    return (
                      <button
                        key={entry.id}
                        type="button"
                        onClick={() => setPickerSelectedIcon(value)}
                        className={`rounded-2xl border p-4 text-left transition-all ${
                          isActive
                            ? 'border-amber-300/40 bg-[linear-gradient(180deg,var(--app-accent-soft),transparent)] shadow-[0_16px_34px_var(--app-glow)]'
                            : 'border-[color:var(--app-border)] bg-[var(--app-surface)] hover:bg-[var(--app-surface-3)]'
                        }`}
                      >
                        <div className="flex h-24 items-center justify-center rounded-2xl border border-[color:var(--app-border-soft)] bg-[linear-gradient(135deg,#fff7ed_0%,#f8fafc_100%)] p-3">
                          <img src={entry.src} alt={entry.label} className="h-full w-full object-contain" />
                        </div>
                        <div className="mt-3 text-sm font-semibold text-[var(--app-text)]">{entry.label}</div>
                        {isActive && (
                          <div className="mt-2 text-[11px] font-semibold text-amber-300">
                            {tr('Seleccionado', 'Selected')}
                          </div>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-6 py-4">
            <div className="text-sm text-[var(--app-subtle)]">
              {tr(
                'Elige un preset o sube tu propia imagen. Cuando te guste la vista previa, confirma el cambio.',
                'Pick a preset or upload your own image. When you like the preview, confirm the change.'
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCloseIconPicker}
                className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2.5 text-sm text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-2)]"
              >
                {tr('Cancelar', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleApplyIconPicker}
                className="rounded-xl border border-amber-300/25 bg-[linear-gradient(135deg,#f59e0b_0%,#fb923c_100%)] px-4 py-2.5 text-sm font-semibold text-white transition-all hover:brightness-110"
              >
                {tr('Usar icono seleccionado', 'Use selected icon')}
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <form
      onSubmit={handlePrimaryAction}
      className="relative flex h-full w-full select-none flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]"
    >
      <div className="drag-region flex items-center justify-between border-b border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--app-text)]">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)]"></span>
          {tr('Nueva Instancia', 'New Instance')}
        </div>
        <button
          type="button"
          onClick={handleCancel}
          className="no-drag rounded-sm px-2 py-1 text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
        >
          ×
        </button>
      </div>

      <div className="flex flex-1 min-h-0">
        <aside className="flex w-36 flex-col gap-2 border-r border-[color:var(--app-border)] bg-[var(--app-surface)] p-3">
            <button
              type="button"
              onClick={handleOpenIconPicker}
              className="group relative w-full aspect-square overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[radial-gradient(circle_at_top_left,var(--app-accent-haze),transparent_58%),linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] p-3 text-left shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-all hover:border-amber-300/40 hover:shadow-[0_16px_40px_var(--app-glow)]"
            >
            <div className="absolute right-2 top-2 rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-overlay)] px-2 py-1 text-[10px] uppercase tracking-[0.18em] text-[var(--app-muted)]">
              {tr('editar', 'edit')}
            </div>
              <div className="flex h-full items-center justify-center">
                <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[linear-gradient(135deg,#fff7ed_0%,#f8fafc_100%)] p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.16)]">
                  {selectedIconSource ? (
                    <img
                      src={selectedIconSource}
                      alt={tr('Icono de la instancia', 'Instance icon')}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="text-6xl">{getInstanceIconText(selectedIcon) || '📦'}</span>
                  )}
                </div>
              </div>
            </button>

          <div className="mt-1 flex flex-col gap-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-1.5">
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
                      : 'bg-transparent text-[var(--app-muted)] hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)]'
                  }`}
                >
                  <div className="text-sm">{isEn ? item.labelEn : item.labelEs}</div>
                </button>
              )
            })}
          </div>
        </aside>

        <div className="flex min-h-0 flex-1 flex-col bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-bg)_100%)]">
          <div className="border-b border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] p-4">
            <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2 items-center">
              <label className="text-sm text-[var(--app-text)]">{tr('Nombre:', 'Name:')}</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={
                  importSource?.suggestedName ||
                  selectedModpack?.title ||
                  formData.version ||
                  tr('Mi instancia', 'My instance')
                }
                className="h-9 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-text)] placeholder:text-[var(--app-subtle)] transition-colors focus:border-amber-400 focus:outline-none"
                autoFocus
              />
              <label className="text-sm text-[var(--app-text)]">{tr('Grupo:', 'Group:')}</label>
              <div className="flex h-9 items-center justify-between rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3 text-sm text-[var(--app-subtle)]">
                <span>{tr('Sin grupo', 'No group')}</span>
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

          <div className="flex items-center justify-between gap-3 border-t border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-4 py-3">
            <div className="text-xs text-[var(--app-subtle)]">{currentSourceLabel}</div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCancel}
                className="h-9 rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-5 text-sm text-[var(--app-text)] transition-colors hover:bg-[var(--app-surface-2)]"
              >
                {tr('Cancelar', 'Cancel')}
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
      {renderIconPicker()}
    </form>
  )
}

export default CreateInstanceWindow
