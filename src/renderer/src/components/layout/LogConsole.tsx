import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Terminal, Copy, Check, X, Search } from 'lucide-react'
import { useI18n } from '../../i18n'

interface LogConsoleProps {
  logs: string[]
  isOpen: boolean
  onClose: () => void
}

type LogFilter = 'all' | 'errors' | 'warnings'

export default function LogConsole({ logs, isOpen, onClose }: LogConsoleProps): React.JSX.Element | null {
  const { tr } = useI18n()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle')
  const [filter, setFilter] = useState<LogFilter>('all')
  const [search, setSearch] = useState('')

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase()
    return logs.filter((line) => {
      if (filter === 'errors' && !line.includes('[ERROR]') && !line.includes('SEVERE') && !line.includes('Exception')) {
        return false
      }
      if (filter === 'warnings' && !line.includes('[WARN]')) {
        return false
      }
      if (q && !line.toLowerCase().includes(q)) return false
      return true
    })
  }, [logs, filter, search])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [filteredLogs.length, isOpen])

  useEffect(() => {
    if (copyState === 'idle') return
    const timeoutId = window.setTimeout(() => setCopyState('idle'), 1800)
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
    <div className="fixed inset-y-0 right-0 z-[100] flex w-[460px] max-w-[92vw] flex-col border-l border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] shadow-2xl backdrop-blur-2xl">
      <div className="flex items-center justify-between border-b border-[color:var(--app-border-soft)] bg-[var(--app-surface)]/80 px-4 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-emerald-400/25 bg-emerald-500/15 text-emerald-300">
            <Terminal className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--app-text)]">
              {tr('Consola de Minecraft', 'Minecraft Console')}
            </h3>
            <p className="text-[10px] text-[var(--app-subtle)]">
              {tr(`${logs.length} líneas capturadas`, `${logs.length} lines captured`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopyLogs()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
              copyState === 'copied'
                ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                : copyState === 'error'
                  ? 'border-red-400/40 bg-red-500/15 text-red-200'
                  : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-text)] hover:border-[var(--app-accent)]'
            }`}
          >
            {copyState === 'copied' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copyState === 'copied' ? tr('Copiado', 'Copied') : tr('Copiar log', 'Copy log')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-[var(--app-subtle)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Filtros y buscador */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--app-border-soft)] bg-[var(--app-surface)]/50 px-4 py-2.5">
        <div className="relative flex-1 min-w-[140px]">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--app-subtle)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('Filtrar texto...', 'Filter text...')}
            className="mango-input w-full rounded-lg py-1 pl-8 pr-2.5 text-xs placeholder:text-[var(--app-subtle)]"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-0.5">
          {(['all', 'errors', 'warnings'] as LogFilter[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`rounded-md px-2 py-1 text-[10px] font-semibold transition-colors ${
                filter === mode
                  ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)]'
                  : 'text-[var(--app-muted)] hover:text-[var(--app-text)]'
              }`}
            >
              {mode === 'all' ? tr('Todos', 'All') : mode === 'errors' ? tr('Errores', 'Errors') : tr('Avisos', 'Warnings')}
            </button>
          ))}
        </div>
      </div>

      <div
        ref={scrollRef}
        className="custom-scrollbar flex-1 overflow-y-auto bg-black/35 p-4 font-mono text-[11px] leading-relaxed select-text"
      >
        {filteredLogs.length === 0 ? (
          <div className="py-12 text-center italic text-[var(--app-subtle)]">
            {logs.length === 0
              ? tr('Esperando inicio del juego...', 'Waiting for game to start...')
              : tr('Ninguna línea coincide con el filtro.', 'No lines match your filter.')}
          </div>
        ) : (
          filteredLogs.map((log, i) => (
            <div key={i} className="mb-1 break-words">
              <span
                className={
                  log.includes('[ERROR]') || log.includes('SEVERE')
                    ? 'text-red-400'
                    : log.includes('[LAUNCHER]') || log.includes('[SISTEMA]')
                      ? 'text-[var(--app-accent)]'
                      : log.includes('[WARN]')
                        ? 'text-amber-300'
                        : 'text-[var(--app-muted)]'
                }
              >
                {log}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
