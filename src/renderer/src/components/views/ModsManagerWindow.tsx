import { useEffect, useMemo, useState } from 'react'
import ModsManager from './ModsManager'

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

function getLoaderAccent(loader: string): string {
  const normalized = loader.toLowerCase()
  if (normalized.includes('fabric')) return 'from-sky-400/30 via-cyan-400/20 to-transparent'
  if (normalized.includes('quilt')) return 'from-amber-400/30 via-yellow-300/20 to-transparent'
  if (normalized.includes('neoforge')) return 'from-teal-400/30 via-emerald-400/20 to-transparent'
  if (normalized.includes('forge')) return 'from-orange-400/30 via-amber-300/20 to-transparent'
  return 'from-zinc-400/20 via-zinc-300/10 to-transparent'
}

function ModsManagerWindow(): React.JSX.Element {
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

  const loaderAccent = useMemo(() => getLoaderAccent(instanceLoader), [instanceLoader])

  const handleClose = () => {
    window.close()
  }

  return (
    <div className="relative flex h-full w-full select-none flex-col overflow-hidden bg-[var(--app-bg)] text-[var(--app-text)]">
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className={`absolute -left-24 top-[-120px] h-72 w-72 rounded-full bg-gradient-to-br ${loaderAccent} blur-3xl`} />
        <div className="absolute bottom-[-140px] right-[-80px] h-80 w-80 rounded-full bg-gradient-to-br from-orange-500/12 via-amber-400/10 to-transparent blur-3xl" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(255,255,255,0.04),_transparent_48%)]" />
      </div>

      <div className="drag-region relative border-b border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-5 py-4 backdrop-blur-xl sm:px-7 sm:py-5">
        <div className="flex items-start justify-between gap-4 sm:gap-6">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--app-border-soft)] bg-gradient-to-br from-orange-400/20 via-amber-300/10 to-transparent shadow-[0_0_30px_var(--app-glow)] sm:h-11 sm:w-11">
                <div className="h-4 w-4 rounded-md border border-[color:var(--app-border)] bg-[var(--app-accent-soft)] sm:h-5 sm:w-5" />
              </div>
              <div>
                <h3 className="text-[1.35rem] font-semibold tracking-tight text-[var(--app-text)] sm:text-[1.65rem]">Gestor de Mods</h3>
                <p className="text-xs text-[var(--app-muted)] sm:text-sm">Explora, instala y organiza el contenido de tu instancia.</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-1 text-xs font-medium text-[var(--app-text)]">
                {instanceName || instanceId || 'Instancia'}
              </span>
              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-1 text-xs text-[var(--app-muted)]">
                Minecraft {instanceVersion || 'sin version'}
              </span>
              <span className="rounded-full border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-3 py-1 text-xs font-medium text-[var(--app-accent)]">
                {instanceLoader || 'Sin loader'}
              </span>
            </div>
          </div>

          <button
            onClick={handleClose}
            className="no-drag flex h-9 w-9 items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-subtle)] transition-all hover:border-red-400/30 hover:bg-red-500/10 hover:text-white sm:h-10 sm:w-10"
            title="Cerrar gestor de mods"
          >
            <span className="text-lg leading-none">x</span>
          </button>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden p-3 sm:p-5">
        {instanceId && instanceVersion && instanceLoader ? (
          <div className="h-full overflow-hidden rounded-[28px] border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-[0_24px_80px_rgba(0,0,0,0.35)] backdrop-blur-xl">
            <ModsManager
              instanceId={instanceId}
              instanceVersion={instanceVersion}
              instanceLoader={instanceLoader}
            />
          </div>
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center">
            <div className="max-w-md rounded-[28px] border border-[color:var(--app-border)] bg-[var(--app-surface)] px-8 py-10 shadow-2xl">
              <div className="mx-auto mb-5 h-14 w-14 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]" />
              <p className="mb-3 text-lg font-semibold text-[var(--app-text)]">No se encontraron los datos de la instancia.</p>
              <p className="text-sm leading-6 text-[var(--app-muted)]">
                Cierra esta ventana y vuelve a abrir el gestor desde tu lista de instancias para reconstruir el contexto.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export default ModsManagerWindow
