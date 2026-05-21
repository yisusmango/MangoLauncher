import React, { useEffect, useRef, useState } from 'react'

interface LogConsoleProps {
  logs: string[]
  isOpen: boolean
  onClose: () => void
}

export default function LogConsole({ logs, isOpen, onClose }: LogConsoleProps): React.JSX.Element | null {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [logs])

  useEffect(() => {
    if (copyState === 'idle') return

    const timeoutId = window.setTimeout(() => {
      setCopyState('idle')
    }, 1800)

    return () => window.clearTimeout(timeoutId)
  }, [copyState])

  const handleCopyLogs = async (): Promise<void> => {
    try {
      const sanitizedLogs = logs
        .join('\n')
        .replace(/(--accessToken\s+)(\S+)/g, '$1[REDACTED]')
        .replace(/(--xuid\s+)(\S+)/g, '$1[REDACTED]')
        .replace(/(--clientId\s+)(\S+)/g, '$1[REDACTED]')
        .replace(/("access_token"\s*:\s*")([^"]+)"/g, '$1[REDACTED]"')

      await navigator.clipboard.writeText(sanitizedLogs)
      setCopyState('copied')
    } catch (error) {
      console.error('No se pudieron copiar los logs:', error)
      setCopyState('error')
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-y-0 right-0 z-[100] flex w-[450px] flex-col border-l border-zinc-800 bg-zinc-950/90 shadow-2xl backdrop-blur-xl animate-in slide-in-from-right duration-300">
      <div className="flex items-center justify-between border-b border-zinc-800 bg-zinc-900/50 p-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg font-bold text-emerald-500">{'>_'}</span>
          <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-100">Consola de Minecraft</h3>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => void handleCopyLogs()}
            className={`rounded-md border px-2.5 py-1 text-[11px] transition-colors ${
              copyState === 'copied'
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : copyState === 'error'
                ? 'border-red-500/40 bg-red-500/15 text-red-200'
                : 'border-zinc-700 bg-zinc-900/70 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100'
            }`}
          >
            {copyState === 'copied' ? 'Copiado' : copyState === 'error' ? 'Error al copiar' : 'Copiar log'}
          </button>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-zinc-800 hover:text-zinc-200"
          >
            ×
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="custom-scrollbar flex-1 overflow-y-auto p-4 font-mono text-xs selection:bg-emerald-500/30"
      >
        {logs.length === 0 ? (
          <div className="italic text-zinc-600">Esperando inicio del juego...</div>
        ) : (
          logs.map((log, i) => (
            <div key={i} className="mb-1 break-words">
              <span className="mr-2 text-zinc-500">[{new Date().toLocaleTimeString([], { hour12: false })}]</span>
              <span
                className={
                  log.includes('[ERROR]') || log.includes('SEVERE')
                    ? 'text-red-400'
                    : log.includes('[LAUNCHER]')
                    ? 'text-indigo-400'
                    : log.includes('[WARN]')
                    ? 'text-yellow-400'
                    : 'text-zinc-300'
                }
              >
                {log}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="flex justify-between border-t border-zinc-800 bg-zinc-900/80 p-3 text-[10px] text-zinc-500">
        <span>Mango Terminal v1.0.0</span>
        <span>{logs.length} lineas capturadas</span>
      </div>
    </div>
  )
}
