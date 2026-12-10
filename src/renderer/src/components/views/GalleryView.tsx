import { useEffect, useState } from 'react'
import { Trash2, FolderOpen, Camera, X, Send, Copy, Check, ChevronLeft, ChevronRight, Maximize2 } from 'lucide-react'
import { useI18n } from '../../i18n'

interface MinecraftInstance {
  id: string
  name: string
  version: string
  loader: string
  playtime: number
  icon: string
}

interface ScreenshotData {
  name: string
  path: string
  url: string
  date: number
  instanceId: string
  instanceName: string
}

async function compressScreenshotToDataUrl(imageUrl: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      const maxWidth = 1280
      const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1
      const width = Math.max(1, Math.round(img.naturalWidth * scale))
      const height = Math.max(1, Math.round(img.naturalHeight * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('No se pudo procesar la imagen.'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      let quality = 0.78
      let dataUrl = canvas.toDataURL('image/jpeg', quality)
      while (dataUrl.length > 310_000 && quality > 0.35) {
        quality -= 0.12
        dataUrl = canvas.toDataURL('image/jpeg', quality)
      }
      resolve(dataUrl)
    }
    img.onerror = () => reject(new Error('No se pudo cargar la captura para compartir.'))
    img.src = imageUrl
  })
}

export default function GalleryView(): React.JSX.Element {
  const { tr, isEn } = useI18n()
  const [instances, setInstances] = useState<MinecraftInstance[]>([])
  const [selectedInstance, setSelectedInstance] = useState<string>('ALL')
  const [screenshots, setScreenshots] = useState<ScreenshotData[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [isDeletingKey, setIsDeletingKey] = useState<string | null>(null)
  const [sharingKey, setSharingKey] = useState<string | null>(null)
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  useEffect(() => {
    void loadInstances()
  }, [])

  useEffect(() => {
    if (instances.length > 0) {
      void loadScreenshots(selectedInstance, instances)
    }
  }, [selectedInstance, instances])

  useEffect(() => {
    if (selectedIndex === null) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedIndex(null)
      } else if (event.key === 'ArrowRight') {
        setSelectedIndex((prev) => (prev === null ? null : (prev + 1) % screenshots.length))
      } else if (event.key === 'ArrowLeft') {
        setSelectedIndex((prev) => (prev === null ? null : (prev - 1 + screenshots.length) % screenshots.length))
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedIndex, screenshots.length])

  const loadInstances = async (): Promise<void> => {
    try {
      if (typeof window !== 'undefined' && window.api && window.api.getInstances) {
        const loadedInstances = await window.api.getInstances()
        setInstances(loadedInstances)
      }
    } catch (err) {
      console.error('[GalleryView] Error cargando instancias:', err)
    }
  }

  const loadScreenshots = async (filterId: string, instanceList: MinecraftInstance[]): Promise<void> => {
    try {
      setIsLoading(true)
      setSelectedIndex(null)
      const targets = filterId === 'ALL' ? instanceList : instanceList.filter((i) => i.id === filterId)
      const combined: ScreenshotData[] = []

      await Promise.all(
        targets.map(async (inst) => {
          const list = await window.api.getScreenshots(inst.id).catch(() => [])
          for (const item of list) {
            combined.push({
              ...item,
              instanceId: inst.id,
              instanceName: inst.name
            })
          }
        })
      )

      combined.sort((a, b) => b.date - a.date)
      setScreenshots(combined)
    } catch (err) {
      console.error('[GalleryView] Error cargando capturas:', err)
      setScreenshots([])
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteScreenshot = async (screenshot: ScreenshotData, index: number): Promise<void> => {
    const key = `${screenshot.instanceId}:${screenshot.name}`
    try {
      setIsDeletingKey(key)
      const success = await window.api.deleteScreenshot(screenshot.instanceId, screenshot.name)
      if (success) {
        setScreenshots((prev) => prev.filter((_, i) => i !== index))
        setSelectedIndex((prev) => {
          if (prev === null) return null
          if (prev === index) return null
          return prev > index ? prev - 1 : prev
        })
      }
    } catch (err) {
      console.error('[GalleryView] Error eliminando captura:', err)
    } finally {
      setIsDeletingKey(null)
    }
  }

  const handleCopyScreenshot = async (screenshot: ScreenshotData): Promise<void> => {
    const key = `${screenshot.instanceId}:${screenshot.name}`
    try {
      const res = await window.api.copyScreenshotToClipboard(screenshot.instanceId, screenshot.name)
      if (res.success) {
        setCopiedKey(key)
        window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current))
        }, 2000)
      }
    } catch (err) {
      console.error('[GalleryView] Error copiando captura:', err)
    }
  }

  const handleShareScreenshot = async (screenshot: ScreenshotData): Promise<void> => {
    const key = `${screenshot.instanceId}:${screenshot.name}`
    try {
      setSharingKey(key)
      const dataUrl = await compressScreenshotToDataUrl(screenshot.url)
      const caption = screenshot.instanceName ? `Captura de ${screenshot.instanceName}` : screenshot.name
      window.dispatchEvent(
        new CustomEvent('mango-share-screenshot', {
          detail: { dataUrl, caption }
        })
      )
    } catch (err) {
      console.error('[GalleryView] Error compartiendo captura:', err)
    } finally {
      setSharingKey(null)
    }
  }

  const handleOpenFolder = (): void => {
    if (!selectedInstance || selectedInstance === 'ALL') return
    window.api.openScreenshotFolder(selectedInstance)
  }

  const formatDate = (timestamp: number): string => {
    const date = new Date(timestamp)
    return date.toLocaleDateString(isEn ? 'en-US' : 'es-ES', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const activeLightbox = selectedIndex !== null ? screenshots[selectedIndex] ?? null : null
  const activeLightboxKey = activeLightbox ? `${activeLightbox.instanceId}:${activeLightbox.name}` : null

  return (
    <div className="flex h-full flex-col pb-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
              {tr('Galería', 'Gallery')}
            </h2>
            <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-muted)]">
              {screenshots.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr(
              'Copia al portapapeles en 1 clic, comparte en Mango Social o navega con ← / →',
              'Copy to clipboard in 1 click, share in Mango Social, or browse with ← / →'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            id="instance-select"
            value={selectedInstance}
            onChange={(e) => setSelectedInstance(e.target.value)}
            className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-medium text-[var(--app-text)] outline-none transition-colors hover:border-[color:var(--app-accent)] focus:border-[var(--app-accent)]"
          >
            <option value="ALL">
              {tr(`Todas las instancias (${instances.length})`, `All instances (${instances.length})`)}
            </option>
            {instances.map((instance) => (
              <option key={instance.id} value={instance.id}>
                {instance.name} ({instance.version})
              </option>
            ))}
          </select>

          {selectedInstance !== 'ALL' && (
            <button
              type="button"
              onClick={handleOpenFolder}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)]"
              title={tr('Abrir carpeta de capturas', 'Open screenshots folder')}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {tr('Abrir carpeta', 'Open folder')}
            </button>
          )}
        </div>
      </div>

      <div className="flex-1">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div
                key={i}
                className="aspect-video animate-pulse rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)]"
              />
            ))}
          </div>
        ) : screenshots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/70 px-6 py-20 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
              <Camera className="h-7 w-7" />
            </div>
            <h3 className="text-base font-semibold text-[var(--app-text)]">
              {tr('Sin capturas todavía', 'No screenshots yet')}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-[var(--app-muted)]">
              {tr('Presiona', 'Press')}{' '}
              <span className="font-mono font-semibold text-[var(--app-text)]">F2</span>{' '}
              {tr(
                'dentro de Minecraft para guardar capturas y verlas aquí automáticamente.',
                'in Minecraft to take screenshots and see them here automatically.'
              )}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {screenshots.map((screenshot, index) => {
              const key = `${screenshot.instanceId}:${screenshot.name}`
              const isCopied = copiedKey === key
              return (
                <div
                  key={key}
                  className="group overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[color:var(--app-accent)] hover:shadow-[0_12px_26px_var(--app-glow)]"
                >
                  <div
                    className="relative aspect-video w-full cursor-pointer overflow-hidden bg-[var(--app-surface-3)]"
                    onClick={() => setSelectedIndex(index)}
                  >
                    <img
                      src={screenshot.url}
                      alt={screenshot.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement
                        target.src =
                          'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"%3E%3Crect fill="%23404040" width="400" height="300"/%3E%3C/svg%3E'
                      }}
                    />
                    {selectedInstance === 'ALL' && (
                      <span className="absolute left-2.5 top-2.5 rounded-lg bg-black/65 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md">
                        {screenshot.instanceName}
                      </span>
                    )}
                    <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm">
                        <Maximize2 className="h-4 w-4" />
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--app-text)]" title={screenshot.name}>
                        {screenshot.name}
                      </p>
                      <p className="text-[11px] text-[var(--app-subtle)]">{formatDate(screenshot.date)}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyScreenshot(screenshot)}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                          isCopied
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                            : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]'
                        }`}
                        title={isCopied ? tr('Copiada', 'Copied') : tr('Copiar imagen al portapapeles', 'Copy image to clipboard')}
                      >
                        {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShareScreenshot(screenshot)}
                        disabled={sharingKey === key}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)] disabled:opacity-50"
                        title={tr('Enviar al chat social', 'Share to social chat')}
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteScreenshot(screenshot, index)}
                        disabled={isDeletingKey === key}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-red-500/20 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500/20 disabled:opacity-50"
                        title={tr('Eliminar captura', 'Delete screenshot')}
                      >
                        {isDeletingKey === key ? (
                          <div className="h-3 w-3 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {activeLightbox && selectedIndex !== null && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          onClick={() => setSelectedIndex(null)}
        >
          <div
            className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--app-border-soft)] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-semibold text-[var(--app-text)]">{activeLightbox.name}</h2>
                <p className="text-[11px] text-[var(--app-subtle)]">
                  {activeLightbox.instanceName} · {selectedIndex + 1} / {screenshots.length} ·{' '}
                  {tr('Usa ← / → para navegar', 'Use ← / → to navigate')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyScreenshot(activeLightbox)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    copiedKey === activeLightboxKey
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : 'border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text)] hover:border-[var(--app-accent)]'
                  }`}
                >
                  {copiedKey === activeLightboxKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === activeLightboxKey ? tr('Copiada', 'Copied') : tr('Copiar imagen', 'Copy image')}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndex(null)}
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
                  title={tr('Cerrar (Esc)', 'Close (Esc)')}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center bg-black/70 p-4">
              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex - 1 + screenshots.length) % screenshots.length)}
                  className="absolute left-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition-colors hover:bg-black/85"
                  title={tr('Anterior (←)', 'Previous (←)')}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
              )}

              <img
                src={activeLightbox.url}
                alt={activeLightbox.name}
                className="max-h-[74vh] max-w-full rounded-xl"
              />

              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex + 1) % screenshots.length)}
                  className="absolute right-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white transition-colors hover:bg-black/85"
                  title={tr('Siguiente (→)', 'Next (→)')}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
