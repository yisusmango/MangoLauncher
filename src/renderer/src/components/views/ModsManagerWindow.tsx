import { useEffect, useState } from 'react'
import { Puzzle, X } from 'lucide-react'
import ModsManager from './ModsManager'
import { useI18n } from '../../i18n'

interface ModsManagerParams {
  instanceId: string
  instanceName: string
  version: string
  loader: string
}

function parseHashParams(): ModsManagerParams {
  const hash = window.location.hash.replace(/^#/, '')
  const [, query = ''] = hash.split('?')
  const params = new URLSearchParams(query)

  return {
    instanceId: params.get('instanceId') || '',
    instanceName: params.get('instanceName') || '',
    version: params.get('version') || '',
    loader: params.get('loader') || ''
  }
}

function ModsManagerWindow(): React.JSX.Element {
  const { tr } = useI18n()
  const [instanceId, setInstanceId] = useState('')
  const [instanceName, setInstanceName] = useState('')
  const [instanceVersion, setInstanceVersion] = useState('')
  const [instanceLoader, setInstanceLoader] = useState('')

  useEffect(() => {
    const { instanceId, instanceName, version, loader } = parseHashParams()
    setInstanceId(instanceId)
    setInstanceName(instanceName)
    setInstanceVersion(version)
    setInstanceLoader(loader)
  }, [])

  const handleClose = () => {
    window.close()
  }

  return (
    <div className="relative flex h-full w-full select-none flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]">
      {/* Subtle top ambient glow */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-44 opacity-40"
        style={{
          background: 'radial-gradient(60% 100% at 50% 0%, var(--app-glow) 0%, transparent 100%)'
        }}
      />

      {/* Window Header */}
      <header className="drag-region relative flex items-center justify-between gap-4 border-b border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-5 py-3.5 backdrop-blur-xl">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
            <Puzzle className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold tracking-tight text-[var(--app-text)]">
                {tr('Gestor de Contenido', 'Content Manager')}
              </h3>
              <span className="truncate rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[11px] font-medium text-[var(--app-text)]">
                {instanceName || instanceId || tr('Instancia', 'Instance')}
              </span>
              <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--app-muted)]">
                MC {instanceVersion || '—'}
              </span>
              <span className="rounded-md border border-[color:var(--app-accent)]/35 bg-[var(--app-accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--app-accent)]">
                {instanceLoader || 'Vanilla'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--app-muted)]">
              {tr(
                'Explora, instala y actualiza mods, shaders y resource packs desde Modrinth',
                'Browse, install, and update mods, shaders, and resource packs from Modrinth'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClose}
          className="no-drag flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] transition-colors hover:border-red-500/30 hover:bg-red-500/15 hover:text-red-400"
          title={tr('Cerrar gestor', 'Close manager')}
        >
          <X className="h-4 w-4" />
        </button>
      </header>

      <div className="relative flex-1 overflow-hidden p-3 sm:p-4">
        {instanceId && instanceVersion && instanceLoader ? (
          <div className="h-full overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-xl">
            <ModsManager
              instanceId={instanceId}
              instanceVersion={instanceVersion}
              instanceLoader={instanceLoader}
            />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center">
            <div className="max-w-md rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-8 py-10 shadow-xl">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
                <Puzzle className="h-6 w-6" />
              </div>
              <p className="mb-2 text-base font-semibold text-[var(--app-text)]">
                {tr('No se encontraron los datos de la instancia', 'Instance data not found')}
              </p>
              <p className="text-xs leading-relaxed text-[var(--app-muted)]">
                {tr(
                  'Cierra esta ventana y vuelve a abrir el gestor desde tu lista de instancias.',
                  'Close this window and reopen the manager from your instances list.'
                )}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ModsManagerWindow
