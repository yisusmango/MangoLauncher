import { useState } from 'react'
import { getInstanceIconText, resolveInstanceIconSource } from '../../utils/instanceIcons'

export interface MinecraftInstanceItem {
  id: string
  name: string
  version: string
  loader: string
  loaderVersion?: string
  playtime: number
  icon: string
  pinned?: boolean
  javaMinMemory?: string | null
  javaMaxMemory?: string | null
}

interface InstanceCardProps {
  instance: MinecraftInstanceItem
  onDelete: (id: string) => void
  onConfigure: () => void
  onEdit: () => void
  onTogglePin: () => void
}

function getLoaderColor(loader: string): string {
  const normalized = loader.toLowerCase()

  if (normalized.includes('fabric')) {
    return 'bg-blue-500/20 text-blue-400 border-blue-500/30'
  }

  if (normalized.includes('quilt')) {
    return 'bg-amber-500/20 text-amber-300 border-amber-500/30'
  }

  if (normalized.includes('neoforge')) {
    return 'bg-teal-500/20 text-teal-300 border-teal-500/30'
  }

  if (normalized.includes('forge')) {
    return 'bg-orange-500/20 text-orange-400 border-orange-500/30'
  }

  if (normalized.includes('vanilla')) {
    return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
  }

  return 'bg-[var(--app-surface-3)] text-[var(--app-muted)] border-[color:var(--app-border)]'
}

function formatPlaytime(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds === 0) return '0m'

  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)

  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

function InstanceCard({
  instance,
  onDelete,
  onConfigure,
  onEdit,
  onTogglePin
}: InstanceCardProps): React.JSX.Element {
  const [isCleaning, setIsCleaning] = useState<boolean>(false)
  const loaderColorClass = getLoaderColor(instance.loader)
  const iconSource = resolveInstanceIconSource(instance.icon)
  const iconText = getInstanceIconText(instance.icon)

  const formattedPlaytime = formatPlaytime(instance.playtime)

  const handleCleanLogs = async (e: React.MouseEvent): Promise<void> => {
    e.stopPropagation()
    if (isCleaning) return

    setIsCleaning(true)
    try {
      const result = await window.api.cleanInstanceLogs(instance.id)
      if (result.success) {
        alert(result.message)
      }
    } catch (error) {
      console.error('Error cleaning logs:', error)
    } finally {
      setIsCleaning(false)
    }
  }

  const handleLaunch = (e: React.MouseEvent): void => {
    e.stopPropagation()
    window.api.launchInstance(instance)
  }

  return (
    <div
      onDoubleClick={handleLaunch}
      className="relative w-full h-full group cursor-pointer"
      title="Doble clic para jugar"
    >
      {/* Boton Fijar Favorita (Arriba Izquierda) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          onTogglePin()
        }}
        className={`absolute top-2 left-2 z-10 rounded-md px-1.5 py-1 text-xs shadow-sm transition-all duration-200 ${
          instance.pinned
            ? 'bg-amber-500/20 text-amber-300 opacity-100 border border-amber-400/30'
            : 'bg-[var(--app-surface-overlay)] text-[var(--app-subtle)] opacity-0 group-hover:opacity-100 hover:text-amber-300'
        }`}
        title={instance.pinned ? 'Quitar de favoritas' : 'Fijar como favorita'}
      >
        {instance.pinned ? '★' : '☆'}
      </button>

      {/* Botones Superiores Derecha (Aparecen en Hover) */}
      <div className="absolute top-2 right-2 z-10 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        {/* Boton Editar Instancia */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onEdit()
          }}
          className="rounded-md bg-[var(--app-surface-overlay)] p-1.5 text-[var(--app-muted)] shadow-sm transition-colors duration-200 hover:bg-[var(--app-accent)] hover:text-[var(--app-accent-contrast)]"
          title="Editar instancia (nombre, icono, RAM, loader)"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"
            />
          </svg>
        </button>

        {/* Boton de Gestor de Mods */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onConfigure()
          }}
          className="rounded-md bg-[var(--app-surface-overlay)] p-1.5 text-[var(--app-muted)] shadow-sm transition-colors duration-200 hover:bg-[var(--app-accent)] hover:text-[var(--app-accent-contrast)]"
          title="Gestionar mods, shaders y resource packs"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
            />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>

        {/* Boton de Borrar Instancia */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onDelete(instance.id)
          }}
          className="rounded-md bg-[var(--app-surface-overlay)] p-1.5 text-[var(--app-muted)] shadow-sm transition-colors duration-200 hover:bg-red-600 hover:text-white"
          title="Borrar instancia"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Contenedor Principal */}
      <div
        className={`flex h-48 w-full flex-col justify-between rounded-lg border bg-[var(--app-surface)] p-4 transition-all duration-200 group-hover:border-[color:var(--app-accent)] group-hover:bg-[var(--app-surface-2)] group-hover:shadow-[0_18px_36px_var(--app-glow)] ${
          instance.pinned ? 'border-amber-400/35' : 'border-[color:var(--app-border)]'
        }`}
      >
        <div className="flex items-start justify-between pl-6 pr-16">
          <div className="flex flex-col items-start flex-1 min-w-0">
            <div className="mb-2 flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] p-1.5">
              {iconSource ? (
                <img src={iconSource} alt={instance.name} className="h-full w-full object-contain" />
              ) : (
                <span className="text-3xl">{iconText || '📦'}</span>
              )}
            </div>
            <h3 className="line-clamp-2 text-sm font-semibold text-[var(--app-text)]">
              {instance.name}
            </h3>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2 py-0.5 text-xs text-[var(--app-muted)]">
              {instance.version}
            </span>
            <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded border ${loaderColorClass}`}>
              <span className="font-medium">{instance.loader || 'Vanilla'}</span>
            </span>
            {instance.javaMaxMemory && (
              <span
                className="rounded border border-[color:var(--app-border-soft)] bg-white/5 px-1.5 py-0.5 text-[10px] font-medium text-[var(--app-subtle)]"
                title="RAM personalizada para esta instancia"
              >
                {instance.javaMaxMemory}G
              </span>
            )}
          </div>

          <div className="flex items-center justify-between mt-1">
            <div className="flex items-center gap-1 text-xs font-medium text-[var(--app-subtle)]">
              <span>⏱️ {formattedPlaytime}</span>
            </div>

            <button
              type="button"
              onClick={handleCleanLogs}
              disabled={isCleaning}
              className={`group/clean rounded bg-[var(--app-surface-3)] p-1.5 text-[var(--app-subtle)] transition-all duration-200 hover:bg-emerald-500/10 hover:text-emerald-500 ${
                isCleaning ? 'opacity-50 cursor-not-allowed' : ''
              }`}
              title="Limpiar archivos de logs (.gz)"
            >
              <div className="flex items-center gap-1.5">
                <span className={`text-xs transition-transform duration-300 ${isCleaning ? 'animate-spin' : 'group-hover/clean:rotate-12'}`}>
                  {isCleaning ? '⏳' : '🧹'}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default InstanceCard
