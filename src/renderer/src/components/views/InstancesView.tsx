import { useState, useEffect } from 'react'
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
    <div className="w-full h-full flex flex-col">
      <div className="mb-6">
        <h2 className="mb-2 text-2xl font-bold text-[var(--app-text)]">Instancias</h2>
        <p className="text-[var(--app-muted)]">Gestiona y lanza tus instancias de Minecraft</p>
      </div>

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
