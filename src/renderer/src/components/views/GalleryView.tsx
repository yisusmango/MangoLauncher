import { useEffect, useState } from 'react'
import { Trash2, FolderOpen, Camera, X, Send, Copy, Check, ChevronLeft, ChevronRight } from 'lucide-react'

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

  // Navegacion con flechas del teclado y Escape en vista ampliada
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
    return date.toLocaleDateString('es-ES', {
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
    <div className="flex h-full flex-col gap-6">
      <div className="flex items-center gap-3">
        <Camera className="h-8 w-8 text-[var(--app-accent)]" />
        <div>
          <h1 className="text-3xl font-bold text-[var(--app-text)]">Galería de Capturas</h1>
          <p className="text-xs text-[var(--app-muted)]">
            Copia imágenes al portapapeles en 1 clic, compártelas en Mango Social o navega con ← / →
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label htmlFor="instance-select" className="text-sm font-medium text-[var(--app-muted)]">
          Filtrar por instancia:
        </label>
        <select
          id="instance-select"
          value={selectedInstance}
          onChange={(e) => setSelectedInstance(e.target.value)}
          className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-sm text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] focus:border-[var(--app-accent)] focus:outline-none"
        >
          <option value="ALL">Todas las instancias ({instances.length})</option>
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
            className="group flex items-center gap-2 rounded-lg border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-4 py-2 text-[var(--app-accent)] transition-all duration-200 hover:brightness-105"
            title="Abrir carpeta de capturas"
          >
            <FolderOpen className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            <span className="text-sm font-medium">Abrir Carpeta</span>
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto pr-1 pb-6">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-[color:var(--app-border)] border-t-[var(--app-accent)]" />
            <p className="text-[var(--app-muted)]">Cargando capturas...</p>
          </div>
        ) : screenshots.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 py-16">
            <Camera className="h-16 w-16 text-[var(--app-subtle)]" />
            <p className="text-lg text-[var(--app-muted)]">Sin capturas</p>
            <p className="text-sm text-[var(--app-subtle)]">
              Aún no hay capturas F2 {selectedInstance === 'ALL' ? 'en tus instancias' : 'en esta instancia'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {screenshots.map((screenshot, index) => {
              const key = `${screenshot.instanceId}:${screenshot.name}`
              const isCopied = copiedKey === key
              return (
                <div
                  key={key}
                  className="group relative cursor-pointer overflow-hidden rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] transition-all duration-200 hover:border-[color:var(--app-accent)]"
                >
                  <div
                    className="relative aspect-video w-full overflow-hidden bg-[var(--app-surface-3)]"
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
                      <span className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
                        {screenshot.instanceName}
                      </span>
                    )}
                    <div className="absolute inset-0 bg-black/25 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  </div>

                  <div className="flex flex-col gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--app-text)]" title={screenshot.name}>
                        {screenshot.name}
                      </p>
                      <p className="text-[11px] text-[var(--app-subtle)]">{formatDate(screenshot.date)}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleCopyScreenshot(screenshot)}
                        className={`flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-medium transition-all ${
                          isCopied
                            ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                            : 'border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text)] hover:border-[var(--app-accent)]'
                        }`}
                        title="Copiar imagen al portapapeles"
                      >
                        {isCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{isCopied ? 'Copiada' : 'Copiar'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShareScreenshot(screenshot)}
                        disabled={sharingKey === key}
                        className="flex items-center justify-center gap-1 rounded-lg border border-[color:var(--app-accent)]/40 bg-[var(--app-accent)]/15 px-2.5 py-1.5 text-xs font-medium text-[var(--app-accent)] transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                        title="Enviar al chat social"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteScreenshot(screenshot, index)}
                        disabled={isDeletingKey === key}
                        className="flex items-center justify-center gap-1 rounded-lg border border-red-500/40 bg-red-600/20 px-2 py-1.5 text-xs font-medium text-red-400 transition-all duration-200 hover:border-red-500/60 hover:bg-red-600/30 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Eliminar captura"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setSelectedIndex(null)}
        >
          <div
            className="w-full max-w-5xl overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--app-border)] px-5 py-3.5">
              <div className="min-w-0">
                <h2 className="truncate font-semibold text-[var(--app-text)]">{activeLightbox.name}</h2>
                <p className="text-xs text-[var(--app-subtle)]">
                  {activeLightbox.instanceName} · {selectedIndex + 1} / {screenshots.length} · Usa ← / → para navegar
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyScreenshot(activeLightbox)}
                  className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all ${
                    copiedKey === activeLightboxKey
                      ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                      : 'border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-text)] hover:border-[var(--app-accent)]'
                  }`}
                >
                  {copiedKey === activeLightboxKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === activeLightboxKey ? 'Imagen copiada' : 'Copiar imagen'}
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedIndex(null)}
                  className="rounded-xl p-1.5 transition-colors hover:bg-[var(--app-surface-3)]"
                  title="Cerrar (Esc)"
                >
                  <X className="h-5 w-5 text-[var(--app-muted)]" />
                </button>
              </div>
            </div>

            <div className="relative flex items-center justify-center bg-black/60 p-4">
              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex - 1 + screenshots.length) % screenshots.length)}
                  className="absolute left-4 z-10 rounded-full border border-white/15 bg-black/60 p-2.5 text-white transition-colors hover:bg-black/85"
                  title="Anterior (←)"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
              )}

              <img
                src={activeLightbox.url}
                alt={activeLightbox.name}
                className="max-h-[72vh] max-w-full rounded-lg"
              />

              {screenshots.length > 1 && (
                <button
                  type="button"
                  onClick={() => setSelectedIndex((selectedIndex + 1) % screenshots.length)}
                  className="absolute right-4 z-10 rounded-full border border-white/15 bg-black/60 p-2.5 text-white transition-colors hover:bg-black/85"
                  title="Siguiente (→)"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
