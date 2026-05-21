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

const MOD_LOADERS = ['Vanilla', 'Fabric', 'Forge', 'Quilt', 'NeoForge']

const LOADER_ICONS: Record<string, string> = {
  Vanilla: '📦',
  Fabric: '🧶',
  Forge: '🔨',
  Quilt: '🪡',
  NeoForge: '⚙️'
}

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

function CreateInstanceWindow(): React.JSX.Element {
  const [formData, setFormData] = useState<CreateInstanceFormData>({
    name: '',
    version: '',
    loader: 'Vanilla',
    loaderVersion: ''
  })

  const [versions, setVersions] = useState<string[]>([])
  const [isLoadingVersions, setIsLoadingVersions] = useState<boolean>(true)

  const [loaderVersions, setLoaderVersions] = useState<LoaderVersion[]>([])
  const [isLoadingLoaderVersions, setIsLoadingLoaderVersions] = useState<boolean>(false)

  useEffect(() => {
    const loadVersions = async (): Promise<void> => {
      try {
        const fetchedVersions = await window.api.getMinecraftVersions()
        setVersions(fetchedVersions)
        if (fetchedVersions.length > 0) {
          setFormData((prev) => ({ ...prev, version: fetchedVersions[0] }))
        }
      } catch (error) {
        console.error('Error loading versions:', error)
      } finally {
        setIsLoadingVersions(false)
      }
    }

    loadVersions()
  }, [])

  useEffect(() => {
    if (formData.loader === 'Vanilla' || !formData.version) {
      setLoaderVersions([])
      setIsLoadingLoaderVersions(false)
      return
    }

    const loadLoaderVersions = async (): Promise<void> => {
      setIsLoadingLoaderVersions(true)
      setLoaderVersions([])
      setFormData((prev) => ({ ...prev, loaderVersion: '' }))

      try {
        const loaders = await fetchLoaderVersions(formData.loader, formData.version)

        if (!Array.isArray(loaders) || loaders.length === 0) {
          setLoaderVersions([])
          return
        }

        const data: LoaderVersion[] = loaders.map((loader) => ({
          version: loader.version,
          stable: loader.stable,
          date: 'Compatible'
        }))

        setLoaderVersions(data)
        setFormData((prev) => ({
          ...prev,
          loaderVersion: data[0]?.version ?? ''
        }))
      } catch (error) {
        console.warn(`Error cargando loaders de ${formData.loader} para ${formData.version}:`, error)
        setLoaderVersions([])
      } finally {
        setIsLoadingLoaderVersions(false)
      }
    }

    void loadLoaderVersions()
  }, [formData.loader, formData.version])

  const handleCancel = (): void => {
    window.api.closeCreateInstanceWindow()
  }

  const handleCreateInstance = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()

    const finalName = formData.name.trim() || formData.version

    try {
      await window.api.createInstance({
        name: finalName,
        version: formData.version,
        loader: formData.loader,
        loaderVersion: formData.loader !== 'Vanilla' ? formData.loaderVersion : undefined,
        icon: LOADER_ICONS[formData.loader] ?? '📦'
      })
    } catch (error) {
      console.error('Error creating instance:', error)
    }
  }

  return (
    <div className="w-full h-full flex flex-col bg-zinc-950 overflow-hidden select-none">
      <div className="px-6 py-4 border-b border-zinc-800 flex justify-between items-center bg-zinc-900/80 drag-region">
        <h3 className="text-xl font-bold text-zinc-50 flex items-center gap-2">
          <span className="text-indigo-500">✨</span> Configurar Instancia
        </h3>
        <button
          onClick={handleCancel}
          className="text-zinc-500 hover:text-white transition-colors p-1 no-drag rounded-md hover:bg-red-500/20"
        >
          ✕
        </button>
      </div>

      <div className="flex-1 p-6 flex flex-col bg-zinc-950 overflow-hidden">
        <div className="mb-6 bg-zinc-900/50 p-4 rounded-lg border border-zinc-800">
          <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
            Nombre de la Instancia
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
            placeholder={formData.version || 'Mi Instancia'}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-md px-4 py-2.5 text-zinc-50 focus:outline-none focus:border-indigo-500 transition-colors text-lg shadow-inner placeholder:opacity-30"
            autoFocus
          />
        </div>

        <div className="flex flex-1 gap-6 min-h-0">
          <div className="flex flex-col flex-1">
            <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
              Versión de Minecraft
            </label>
            <div className="flex-1 border border-zinc-800 rounded-lg bg-zinc-900/30 overflow-y-auto custom-scrollbar">
              {isLoadingVersions ? (
                <div className="flex items-center justify-center h-full text-zinc-500 text-sm">
                  Cargando versiones...
                </div>
              ) : (
                <div className="flex flex-col">
                  {versions.map((version) => (
                    <button
                      key={version}
                      onClick={() => setFormData((prev) => ({ ...prev, version }))}
                      className={`flex items-center justify-between px-4 py-2 border-b border-zinc-800/50 text-sm transition-colors text-left ${
                        formData.version === version
                          ? 'bg-indigo-600 text-white sticky top-0 bottom-0 z-10 shadow-md'
                          : 'text-zinc-300 hover:bg-zinc-800'
                      }`}
                    >
                      <span>{version}</span>
                      {formData.version === version && <span>✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-col flex-1 animate-in fade-in slide-in-from-right-4 duration-300">
            <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2">
              Mod Loader
            </label>
            <div className="flex-1 border border-zinc-800 rounded-lg bg-zinc-900/30 overflow-y-auto custom-scrollbar">
              <div className="flex flex-col">
                {MOD_LOADERS.map((loaderName) => (
                  <button
                    key={loaderName}
                    onClick={() => setFormData((prev) => ({ ...prev, loader: loaderName, loaderVersion: '' }))}
                    className={`flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/50 text-sm transition-colors text-left ${
                      formData.loader === loaderName
                        ? 'bg-blue-600 text-white sticky top-0 bottom-0 z-10 shadow-md'
                        : 'text-zinc-300 hover:bg-zinc-800'
                    }`}
                  >
                    <span>{loaderName}</span>
                    {formData.loader === loaderName && <span>✓</span>}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {formData.loader !== 'Vanilla' && (
            <div className="flex flex-col flex-1 animate-in fade-in slide-in-from-right-4 duration-300">
              <label className="block text-xs font-bold text-zinc-500 uppercase tracking-wider mb-2 flex items-center justify-between">
                Versión del {formData.loader}
                {isLoadingLoaderVersions && (
                  <span className="text-indigo-400 normal-case text-xs animate-pulse">Cargando...</span>
                )}
              </label>
              <div className="flex-1 border border-zinc-800 rounded-lg bg-zinc-900/30 overflow-y-auto custom-scrollbar">
                <div className="flex flex-col">
                  {isLoadingLoaderVersions ? (
                    <div className="px-4 py-6 text-sm text-zinc-400">Buscando versiones compatibles...</div>
                  ) : loaderVersions.length === 0 ? (
                    <div className="px-4 py-6 text-sm text-amber-300">
                      No hay versiones de {formData.loader} compatibles con MC {formData.version}. Prueba otra
                      versión de Minecraft.
                    </div>
                  ) : (
                    loaderVersions.map((loaderVersion) => (
                      <button
                        key={loaderVersion.version}
                        onClick={() =>
                          setFormData((prev) => ({ ...prev, loaderVersion: loaderVersion.version }))
                        }
                        className={`flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/50 text-sm transition-colors text-left ${
                          formData.loaderVersion === loaderVersion.version
                            ? 'bg-purple-600 text-white sticky top-0 bottom-0 z-10 shadow-md'
                            : 'text-zinc-300 hover:bg-zinc-800'
                        }`}
                      >
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-bold">{loaderVersion.version}</span>
                            {loaderVersion.stable && (
                              <span className="text-[9px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded uppercase font-bold">
                                Estable
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[10px] ${
                              formData.loaderVersion === loaderVersion.version
                                ? 'text-purple-100'
                                : 'text-zinc-500'
                            }`}
                          >
                            {loaderVersion.date}
                          </span>
                        </div>
                        {formData.loaderVersion === loaderVersion.version && <span className="text-lg">✓</span>}
                      </button>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="px-6 py-4 border-t border-zinc-800 flex justify-end gap-3 bg-zinc-900/80">
        <button
          onClick={handleCancel}
          className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 font-medium rounded-lg transition-colors"
        >
          Cancelar
        </button>
        <button
          onClick={handleCreateInstance}
          disabled={
            isLoadingVersions ||
            !formData.version ||
            (formData.loader !== 'Vanilla' && (isLoadingLoaderVersions || !formData.loaderVersion))
          }
          className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-zinc-800 disabled:text-zinc-600 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors flex items-center gap-2 shadow-lg shadow-indigo-500/20"
        >
          ✓ Crear Instancia
        </button>
      </div>
    </div>
  )
}

export default CreateInstanceWindow
