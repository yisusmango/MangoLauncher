import { useEffect, useState } from 'react'
import { CheckCircle2, X } from 'lucide-react'

interface ToastProps {
  message: string
  files?: string[]
  onClose: () => void
}

export default function Toast({ message, files, onClose }: ToastProps) {
  const [isExiting, setIsExiting] = useState(false)

  useEffect(() => {
    const exitTimer = setTimeout(() => setIsExiting(true), 2900)
    const closeTimer = setTimeout(onClose, 3200)

    return () => {
      clearTimeout(exitTimer)
      clearTimeout(closeTimer)
    }
  }, [onClose])

  return (
    <div
      className={`fixed bottom-6 right-6 z-50 transition-all duration-300 ease-out ${
        isExiting ? 'translate-x-8 opacity-0' : 'translate-x-0 opacity-100'
      }`}
    >
      <div className="min-w-[300px] max-w-[380px] rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-semibold text-[var(--app-text)]">{message}</h4>

            {files && files.length > 0 && (
              <div className="custom-scrollbar mt-2 max-h-28 space-y-1 overflow-y-auto pr-1">
                {files.map((file, i) => (
                  <div
                    key={i}
                    className="flex items-center gap-2 rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-1 font-mono text-[10px] text-[var(--app-muted)]"
                  >
                    <span className="text-emerald-400">+</span>
                    <span className="truncate">{file}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  )
}