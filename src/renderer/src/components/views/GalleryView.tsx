import { useEffect, useState } from 'react'
import { Trash2, FolderOpen, Camera, X, Send } from 'lucide-react'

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
}

interface SelectedImage {
  url: string
  name: string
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
  const [selectedInstance, setSelectedInstance] = useState<string | null>(null)
  const [screenshots, setScreenshots] = useState<ScreenshotData[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedImage, setSelectedImage] = useState<SelectedImage | null>(null)
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null)
  const [sharingName, setSharingName] = useState<string | null>(null)

  useEffect(() => {
    void loadInstances()
  }, [])

  useEffect(() => {
    if (selectedInstance) {
      void loadScreenshots(selectedInstance)
    }
  }, [selectedInstance])

  const loadInstances = async (): Promise<void> => {
    try {
      if (typeof window !== 'undefined' && window.api && window.api.getInstances) {
        const loadedInstances = await window.api.getInstances()
        setInstances(loadedInstances)

        if (loadedInstances.length > 0) {
          setSelectedInstance(loadedInstances[0].id)
        }
      }
    } catch (err) {
      console.error('[GalleryView] Error cargando instancias:', err)
    }
  }

  const loadScreenshots = async (instanceId: string): Promise<void> => {
    try {
      setIsLoading(true)
      if (typeof window !== 'undefined' && window.api && window.api.getScreenshots) {
        const loadedScreenshots = await window.api.getScreenshots(instanceId)
        setScreenshots(loadedScreenshots)
      }
    } catch (err) {
      console.error('[GalleryView] Error cargando capturas:', err)
      setScreenshots([])
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteScreenshot = async (fileName: string, index: number): Promise<void> => {
    if (!selectedInstance) return

    try {
      setIsDeletingId(fileName)
      if (typeof window !== 'undefined' && window.api && window.api.deleteScreenshot) {
        const success = await window.api.deleteScreenshot(selectedInstance, fileName)
        if (success) {
          const updatedScreenshots = screenshots.filter((_, i) => i !== index)
          setScreenshots(updatedScreenshots)
        }
      }
    } catch (err) {
      console.error('[GalleryView] Error eliminando captura:', err)
    } finally {
      setIsDeletingId(null)
    }
  }

  const handleShareScreenshot = async (screenshot: ScreenshotData): Promise<void> => {
    try {
      setSharingName(screenshot.name)
      const dataUrl = await compressScreenshotToDataUrl(screenshot.url)
      const currentInstanceName = instances.find((i) => i.id === selectedInstance)?.name
      const caption = currentInstanceName ? `Captura de ${currentInstanceName}` : screenshot.name
      window.dispatchEvent(
        new CustomEvent('mango-share-screenshot', {
          detail: { dataUrl, caption }
        })
      )
    } catch (err) {
      console.error('[GalleryView] Error compartiendo captura:', err)
    } finally {
      setSharingName(null)
    }
  }

  const handleOpenFolder = (): void => {
    if (!selectedInstance) return

    try {
      if (typeof window !== 'undefined' && window.api && window.api.openScreenshotFolder) {
        window.api.openScreenshotFolder(selectedInstance)
      }
    } catch (err) {
      console.error('[GalleryView] Error abriendo carpeta:', err)
    }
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

  return (
    <div className="flex h-full flex-col gap-6">
      <div className="flex items-center gap-3">
        <Camera className="h-8 w-8 text-[var(--app-accent)]" />
        <h1 className="text-3xl font-bold text-[var(--app-text)]">Galeria de Capturas</h1>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label htmlFor="instance-select" className="text-sm font-medium text-[var(--app-muted)]">
          Instancia:
        </label>
        <select
          id="instance-select"
          value={selectedInstance || ''}
          onChange={(e) => setSelectedInstance(e.target.value)}
          className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)] focus:border-[var(--app-accent)] focus:outline-none"
        >
          <option value="">Selecciona una instancia</option>
          {instances.map((instance) => (
            <option key={instance.id} value={instance.id}>
              {instance.name} ({instance.version})
            </option>
          ))}
        </select>

        {selectedInstance && (
          <button
            onClick={handleOpenFolder}
            className="group flex items-center gap-2 rounded-lg border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-4 py-2 text-[var(--app-accent)] transition-all duration-200 hover:brightness-105"
            title="Abrir carpeta de capturas"
          >
            <FolderOpen className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            <span className="text-sm font-medium">Abrir Carpeta</span>
          </button>
        )}
      </div>

      {selectedInstance ? (
        <>
          {isLoading ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-[color:var(--app-border)] border-t-[var(--app-accent)]" />
              <p className="text-[var(--app-muted)]">Cargando capturas...</p>
            </div>
          ) : screenshots.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16">
              <Camera className="h-16 w-16 text-[var(--app-subtle)]" />
              <p className="text-lg text-[var(--app-muted)]">Sin capturas</p>
              <p className="text-sm text-[var(--app-subtle)]">Aun no hay capturas en esta instancia</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {screenshots.map((screenshot, index) => (
                <div
                  key={screenshot.name}
                  className="group relative cursor-pointer overflow-hidden rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] transition-all duration-200 hover:border-[color:var(--app-accent)]"
                >
                  <div
                    className="relative aspect-video w-full overflow-hidden bg-[var(--app-surface-3)]"
                    onClick={() => setSelectedImage({ url: screenshot.url, name: screenshot.name })}
                  >
                    <img
                      src={screenshot.url}
                      alt={screenshot.name}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement
                        target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"%3E%3Crect fill="%23404040" width="400" height="300"/%3E%3C/svg%3E'
                      }}
                    />
                    <div className="absolute inset-0 bg-black/30 opacity-0 transition-opacity duration-200 group-hover:opacity-100" />
                  </div>

                  <div className="flex flex-col gap-2 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs text-[var(--app-muted)]" title={screenshot.name}>
                        {screenshot.name}
                      </p>
                      <p className="text-xs text-[var(--app-subtle)]">{formatDate(screenshot.date)}</p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => void handleShareScreenshot(screenshot)}
                        disabled={sharingName === screenshot.name}
                        className="flex flex-1 items-center justify-center gap-1 rounded border border-[color:var(--app-accent)]/40 bg-[var(--app-accent)]/15 px-2 py-1.5 text-xs font-medium text-[var(--app-accent)] transition-all duration-200 hover:brightness-110 disabled:opacity-50"
                        title="Enviar al chat social"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{sharingName === screenshot.name ? '...' : 'Enviar'}</span>
                      </button>

                      <button
                        onClick={() => handleDeleteScreenshot(screenshot.name, index)}
                        disabled={isDeletingId === screenshot.name}
                        className="flex items-center justify-center gap-1 rounded border border-red-500/40 bg-red-600/20 px-2.5 py-1.5 text-xs font-medium text-red-400 transition-all duration-200 hover:border-red-500/60 hover:bg-red-600/30 disabled:cursor-not-allowed disabled:opacity-50"
                        title="Eliminar captura"
                      >
                        {isDeletingId === screenshot.name ? (
                          <div className="h-3 w-3 animate-spin rounded-full border-2 border-red-400 border-t-transparent" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <Camera className="h-16 w-16 text-[var(--app-subtle)]" />
          <p className="text-lg text-[var(--app-muted)]">Selecciona una instancia</p>
          <p className="text-sm text-[var(--app-subtle)]">Elige una instancia para ver sus capturas</p>
        </div>
      )}

      {selectedImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setSelectedImage(null)}
        >
          <div
            className="w-full max-w-4xl overflow-hidden rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[color:var(--app-border)] p-4">
              <h2 className="truncate pr-4 font-semibold text-[var(--app-text)]">{selectedImage.name}</h2>
              <button
                onClick={() => setSelectedImage(null)}
                className="rounded p-1.5 transition-colors hover:bg-[var(--app-surface-3)]"
                title="Cerrar"
              >
                <X className="h-5 w-5 text-[var(--app-muted)]" />
              </button>
            </div>

            <div className="flex items-center justify-center bg-black/50 p-4">
              <img
                src={selectedImage.url}
                alt={selectedImage.name}
                className="max-h-[70vh] max-w-full rounded"
                onError={(e) => {
                  const target = e.target as HTMLImageElement
                  target.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"%3E%3Crect fill="%23404040" width="400" height="300"/%3E%3C/svg%3E'
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
