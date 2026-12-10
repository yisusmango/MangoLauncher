import React from 'react'
import { Download, RefreshCw, X } from 'lucide-react'
import { useI18n } from '../../i18n'

interface UpdateToastProps {
  version: string
  isReady: boolean
  onAction: () => void
  onDismiss: () => void
}

export default function UpdateToast({ version, isReady, onAction, onDismiss }: UpdateToastProps): React.JSX.Element {
  const { tr } = useI18n()

  return (
    <div className="fixed right-6 top-6 z-[100] w-80 rounded-2xl border border-[color:var(--app-accent)]/40 bg-[var(--app-surface-overlay)] p-4 shadow-[0_20px_50px_rgba(0,0,0,0.4)] backdrop-blur-xl">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--app-accent)]/30 bg-[var(--app-accent-soft)] text-xl">
            🥭
          </div>
          <div>
            <h4 className="text-sm font-bold text-[var(--app-text)]">
              {isReady ? tr('Actualización lista', 'Update ready') : tr('Nueva actualización', 'New update')}
            </h4>
            <p className="text-xs text-[var(--app-muted)]">
              {isReady
                ? tr(`Versión ${version} lista para instalar.`, `Version ${version} ready to install.`)
                : tr(`Mango ${version} ya disponible.`, `Mango ${version} is now available.`)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 text-[var(--app-subtle)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={onAction}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--app-accent)] py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_20px_var(--app-glow)] transition-all hover:brightness-105"
        >
          {isReady ? <RefreshCw className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
          {isReady ? tr('Reiniciar ahora', 'Restart now') : tr('Descargar ahora', 'Download now')}
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2 text-xs font-medium text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
        >
          {isReady ? tr('Luego', 'Later') : tr('Ignorar', 'Dismiss')}
        </button>
      </div>
    </div>
  )
}