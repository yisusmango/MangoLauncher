import { useState } from 'react'
import type { ChatImageAttachment, SharedInstanceManifest } from '../../../social/types'
import { useI18n } from '../../../i18n'

interface RichMessageBodyProps {
  content: string
  messageType?: 'text' | 'instance_share' | 'image'
  attachmentJson?: string | null
  isMine: boolean
  onInstallSharedInstance?: (manifest: SharedInstanceManifest) => Promise<void>
}

export function RichMessageBody({
  content,
  messageType = 'text',
  attachmentJson,
  isMine,
  onInstallSharedInstance
}: RichMessageBodyProps): React.JSX.Element {
  const { tr } = useI18n()
  const [isInstalling, setIsInstalling] = useState(false)
  const [isZoomed, setIsZoomed] = useState(false)

  if (messageType === 'instance_share' && attachmentJson) {
    let manifest: SharedInstanceManifest | null = null
    try {
      manifest = JSON.parse(attachmentJson) as SharedInstanceManifest
    } catch {
      manifest = null
    }

    if (manifest) {
      const modsCount = Array.isArray(manifest.mods) ? manifest.mods.length : 0
      return (
        <div className="space-y-2">
          <div
            className={`rounded-xl border p-2.5 ${
              isMine
                ? 'border-black/15 bg-black/15 text-[var(--app-accent-contrast)]'
                : 'border-[color:var(--app-border)] bg-black/25 text-[var(--app-text)]'
            }`}
          >
            <p className="text-[9px] font-bold uppercase tracking-[0.2em] opacity-75">
              {tr('Instancia compartida', 'Shared instance')}
            </p>
            <p className="mt-0.5 text-xs font-bold">{manifest.name}</p>
            <p className="mt-0.5 text-[11px] opacity-85">
              {manifest.loader} {manifest.version} · {modsCount} {modsCount === 1 ? 'mod' : 'mods'}{' '}
              {tr('de Modrinth', 'from Modrinth')}
            </p>
            {onInstallSharedInstance && (
              <button
                type="button"
                disabled={isInstalling}
                onClick={async () => {
                  setIsInstalling(true)
                  try {
                    await onInstallSharedInstance(manifest!)
                  } finally {
                    setIsInstalling(false)
                  }
                }}
                className={`mt-2 w-full rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-all hover:brightness-110 disabled:opacity-60 ${
                  isMine
                    ? 'bg-black/25 text-[var(--app-accent-contrast)]'
                    : 'bg-emerald-500/25 text-emerald-100 border border-emerald-300/30'
                }`}
              >
                {isInstalling
                  ? tr('Instalando instancia...', 'Installing instance...')
                  : tr('Instalar instancia (1 clic)', 'Install instance (1-click)')}
              </button>
            )}
          </div>
        </div>
      )
    }
  }

  if (messageType === 'image' && attachmentJson) {
    let imageAtt: ChatImageAttachment | null = null
    try {
      imageAtt = JSON.parse(attachmentJson) as ChatImageAttachment
    } catch {
      imageAtt = null
    }

    if (imageAtt?.dataUrl) {
      return (
        <div className="space-y-1.5">
          <img
            src={imageAtt.dataUrl}
            alt={imageAtt.caption || tr('Captura', 'Screenshot')}
            onClick={() => setIsZoomed(true)}
            className="max-h-48 w-full cursor-zoom-in rounded-xl border border-black/20 object-cover"
          />
          {imageAtt.caption && <p className="text-[11px] opacity-90">{imageAtt.caption}</p>}

          {isZoomed && (
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-6"
              onClick={() => setIsZoomed(false)}
            >
              <img
                src={imageAtt.dataUrl}
                alt={imageAtt.caption || tr('Captura', 'Screenshot')}
                className="max-h-[90vh] max-w-[90vw] rounded-2xl border border-white/15 object-contain shadow-2xl"
              />
            </div>
          )}
        </div>
      )
    }
  }

  return <p className="whitespace-pre-wrap break-words">{content}</p>
}
