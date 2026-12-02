import { useState, useEffect, type DragEvent } from 'react'
import InstanceCard from './InstanceCard'

interface MinecraftInstance {
  id: string
  name: string
  version: string
  loader: string
  playtime: number
  icon: string
}

function InstancesView(): React.JSX.Element {
  const [instances, setInstances] = useState<MinecraftInstance[]>([])
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [isDraggingMrpack, setIsDraggingMrpack] = useState<boolean>(false)
  const [isImportingMrpack, setIsImportingMrpack] = useState<boolean>(false)
  const [importNotice, setImportNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)

  useEffect(() => {
    const loadInstances = async (): Promise<void> => {
      try {
        // @ts-ignore
        const loadedInstances = await window.api.getInstances()
        setInstances(loadedInstances)
      } catch (error) {
        console.error('Error loading instances:', error)
      } finally {
        setIsLoading(false)
      }
    }
    loadInstances()
    const interval = setInterval(loadInstances, 5000)
    return () => clearInterval(interval)
  }, [])

  const showImportNotice = (kind: 'success' | 'error', message: string) => {
    setImportNotice({ kind, message })
    window.setTimeout(() => {
      setImportNotice((current) => (current?.message === message ? null : current))
    }, 6000)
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
      // @ts-ignore
      const updatedInstances = await window.api.deleteInstance(id)
      setInstances(updatedInstances)
    } catch (error) {
      console.error('Error deleting instance:', error)
    }
  }

  const handleOpenCreator = () => {
    // @ts-ignore
    if (window.api && window.api.openCreateInstanceWindow) {
      // @ts-ignore
      window.api.openCreateInstanceWindow()
    } else {
      console.warn('Falta conectar el Preload y el Main para abrir la ventana.')
    }
  }

  // --- VISTA NORMAL DE INSTANCIAS ---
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

      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="mb-2 text-2xl font-bold text-[var(--app-text)]">Instancias</h2>
          <p className="text-[var(--app-muted)]">
            Gestiona y lanza tus instancias de Minecraft · Arrastra un archivo <span className="font-mono text-xs">.mrpack</span> para importarlo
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
            {instances.map((instance) => (
              <InstanceCard
                key={instance.id}
                instance={instance}
                onDelete={handleDelete}
                onConfigure={() => {
                  // @ts-ignore
                  if (window.api && window.api.openModsManagerWindow) {
                    // @ts-ignore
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
    </div>
  )
}

export default InstancesView
