import { useState } from 'react'
import { Clock, Eraser, Pencil, Play, Puzzle, Star, Trash2 } from 'lucide-react'
import { getInstanceIconText, resolveInstanceIconSource } from '../../utils/instanceIcons'
import { useI18n } from '../../i18n'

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
    return 'bg-sky-500/15 text-sky-400 border-sky-500/25'
  }

  if (normalized.includes('quilt')) {
    return 'bg-amber-500/15 text-amber-400 border-amber-500/25'
  }

  if (normalized.includes('neoforge')) {
    return 'bg-teal-500/15 text-teal-400 border-teal-500/25'
  }

  if (normalized.includes('forge')) {
    return 'bg-orange-500/15 text-orange-400 border-orange-500/25'
  }

  if (normalized.includes('vanilla')) {
    return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25'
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
  const { tr } = useI18n()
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
      title={tr('Doble clic para jugar', 'Double click to play')}
      className={`group relative flex flex-col justify-between rounded-2xl border bg-[var(--app-surface)] p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-2)] hover:shadow-[0_14px_30px_var(--app-glow)] ${
        instance.pinned ? 'border-amber-400/40' : 'border-[color:var(--app-border)]'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] p-1.5">
          {iconSource ? (
            <img src={iconSource} alt={instance.name} className="h-full w-full object-contain" />
          ) : (
            <span className="text-2xl leading-none">{iconText || '📦'}</span>
          )}
        </div>

        <div className="min-w-0 flex-1 pr-6">
          <h3 className="truncate text-sm font-semibold text-[var(--app-text)]" title={instance.name}>
            {instance.name}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--app-muted)]">
              {instance.version}
            </span>
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${loaderColorClass}`}
            >
              {instance.loader || 'Vanilla'}
            </span>
            {instance.javaMaxMemory && (
              <span
                className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-[var(--app-subtle)]"
                title={tr('RAM personalizada para esta instancia', 'Custom RAM for this instance')}
              >
                {instance.javaMaxMemory}G
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onTogglePin()
          }}
          className={`absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-lg transition-all ${
            instance.pinned
              ? 'bg-amber-500/15 text-amber-400 opacity-100'
              : 'text-[var(--app-subtle)] opacity-0 hover:bg-[var(--app-surface-3)] hover:text-amber-400 group-hover:opacity-100'
          }`}
          title={instance.pinned ? tr('Quitar de favoritas', 'Unpin favorite') : tr('Fijar como favorita', 'Pin as favorite')}
        >
          <Star className={`h-3.5 w-3.5 ${instance.pinned ? 'fill-amber-400' : ''}`} />
        </button>
      </div>

      <div className="mt-3.5 flex items-center gap-1.5 text-[11px] text-[var(--app-subtle)]">
        <Clock className="h-3 w-3" />
        <span className="tabular-nums">
          {formattedPlaytime} {tr('jugados', 'played')}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[color:var(--app-border-soft)] pt-3">
        <button
          type="button"
          onClick={handleLaunch}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-sm transition-all hover:opacity-90 active:scale-[0.98]"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {tr('Jugar', 'Play')}
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onConfigure()
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-3)] hover:text-[var(--app-accent)]"
            title={tr('Mods, shaders y resource packs', 'Mods, shaders & resource packs')}
          >
            <Puzzle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onEdit()
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-3)] hover:text-[var(--app-text)]"
            title={tr('Editar instancia', 'Edit instance')}
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCleanLogs}
            disabled={isCleaning}
            className={`flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-emerald-500/15 hover:text-emerald-400 ${
              isCleaning ? 'cursor-not-allowed opacity-50' : ''
            }`}
            title={tr('Limpiar logs (.gz)', 'Clean logs (.gz)')}
          >
            <Eraser className={`h-3.5 w-3.5 ${isCleaning ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onDelete(instance.id)
            }}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-red-500/15 hover:text-red-400"
            title={tr('Eliminar instancia', 'Delete instance')}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

export default InstanceCard
