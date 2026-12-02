import { useEffect, useRef, useState } from 'react'
import type {
  DirectMessageItem,
  FriendItem,
  LauncherInstanceSummary,
  SharedInstanceManifest
} from '../../../social/types'
import { describePresence, formatRelativeTime, getStatusStyles } from '../../../social/utils'
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar'
import { RichMessageBody } from './RichMessageBody'

interface FriendChatPanelProps {
  friend: FriendItem
  currentUserId: number
  messages: DirectMessageItem[]
  instances?: LauncherInstanceSummary[]
  isLoading: boolean
  isSending: boolean
  isFriendTyping: boolean
  readReceiptsEnabled: boolean
  onBack: () => void
  onSendMessage: (content: string) => Promise<void>
  onShareInstance?: (instanceId: string) => Promise<void>
  onInstallSharedInstance?: (manifest: SharedInstanceManifest) => Promise<void>
  onTypingChange: (isTyping: boolean) => void
}

export function FriendChatPanel({
  friend,
  currentUserId,
  messages,
  instances = [],
  isLoading,
  isSending,
  isFriendTyping,
  readReceiptsEnabled,
  onBack,
  onSendMessage,
  onShareInstance,
  onInstallSharedInstance,
  onTypingChange
}: FriendChatPanelProps): React.JSX.Element {
  const [draft, setDraft] = useState('')
  const [showShareInstance, setShowShareInstance] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)
  const typingTimeoutRef = useRef<number | null>(null)
  const isTypingSentRef = useRef(false)
  const summary = describePresence(friend.presence)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, isFriendTyping, friend.id])

  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        window.clearTimeout(typingTimeoutRef.current)
      }
      if (isTypingSentRef.current) {
        onTypingChange(false)
        isTypingSentRef.current = false
      }
    }
  }, [friend.id, onTypingChange])

  const stopTypingSignal = () => {
    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current)
      typingTimeoutRef.current = null
    }
    if (isTypingSentRef.current) {
      isTypingSentRef.current = false
      onTypingChange(false)
    }
  }

  const handleDraftChange = (value: string) => {
    setDraft(value)

    if (!value.trim()) {
      stopTypingSignal()
      return
    }

    if (!isTypingSentRef.current) {
      isTypingSentRef.current = true
      onTypingChange(true)
    }

    if (typingTimeoutRef.current) {
      window.clearTimeout(typingTimeoutRef.current)
    }

    typingTimeoutRef.current = window.setTimeout(() => {
      isTypingSentRef.current = false
      typingTimeoutRef.current = null
      onTypingChange(false)
    }, 2500)
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || isSending) return

    stopTypingSignal()
    setDraft('')
    await onSendMessage(trimmed)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 flex items-center gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2.5">
        <button
          type="button"
          onClick={onBack}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
          aria-label="Volver a amigos"
          title="Volver a amigos"
        >
          ←
        </button>
        <MinecraftHeadAvatar username={friend.username} size="h-9 w-9" textSize="text-xs" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="truncate text-sm font-semibold text-[var(--app-text)]">{friend.username}</p>
            <span
              className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${getStatusStyles(friend.presence.status, friend.presence.presence_mode)}`}
            >
              {summary.badge}
            </span>
          </div>
          <p className="truncate text-[11px] text-[var(--app-muted)]">
            {isFriendTyping ? 'Escribiendo...' : summary.subtitle}
          </p>
        </div>
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4 text-xs text-[var(--app-muted)]">
            Cargando mensajes...
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-xs leading-5 text-[var(--app-muted)]">
            Aun no hay mensajes con {friend.username}. Escribe el primero abajo.
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId
            const showDoubleCheck = isMine && readReceiptsEnabled && Boolean(msg.read_at)

            return (
              <div key={msg.id} className={`flex ${isMine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-5 ${
                    isMine
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)]'
                      : 'border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-text)]'
                  }`}
                >
                  <RichMessageBody
                    content={msg.content}
                    messageType={msg.message_type}
                    attachmentJson={msg.attachment_json}
                    isMine={isMine}
                    onInstallSharedInstance={onInstallSharedInstance}
                  />
                  <div
                    className={`mt-1 flex items-center justify-end gap-1.5 text-[9px] ${
                      isMine ? 'text-[var(--app-accent-contrast)]/75' : 'text-[var(--app-subtle)]'
                    }`}
                  >
                    <span>{formatRelativeTime(msg.created_at)}</span>
                    {isMine && (
                      <span
                        title={
                          showDoubleCheck
                            ? 'Visto'
                            : readReceiptsEnabled
                              ? 'Enviado'
                              : 'Confirmaciones de lectura desactivadas'
                        }
                        className={showDoubleCheck ? 'font-bold text-sky-950' : 'opacity-70'}
                      >
                        {showDoubleCheck ? '✓✓' : '✓'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })
        )}

        {isFriendTyping && (
          <div className="flex justify-start">
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2 text-[11px] italic text-[var(--app-muted)]">
              {friend.username} esta escribiendo...
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {showShareInstance && onShareInstance && (
        <div className="mt-2 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-muted)]">
              Compartir instancia (1 clic)
            </span>
            <button
              type="button"
              onClick={() => setShowShareInstance(false)}
              className="text-[10px] text-[var(--app-muted)] hover:text-[var(--app-text)]"
            >
              Cerrar
            </button>
          </div>
          <div className="max-h-32 space-y-1 overflow-y-auto">
            {instances.map((inst) => (
              <button
                key={inst.id}
                type="button"
                disabled={isSending}
                onClick={async () => {
                  setShowShareInstance(false)
                  await onShareInstance(inst.id)
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-black/20 px-2.5 py-1.5 text-left text-xs text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
              >
                <span className="truncate font-medium">{inst.name}</span>
                <span className="ml-2 shrink-0 text-[10px] text-[var(--app-muted)]">
                  {inst.loader} {inst.version}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form className="mt-3 flex gap-2" onSubmit={(event) => void handleSubmit(event)}>
        {onShareInstance && instances.length > 0 && (
          <button
            type="button"
            title="Compartir instancia / modpack"
            onClick={() => setShowShareInstance((prev) => !prev)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-sm text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
          >
            📦
          </button>
        )}
        <input
          value={draft}
          onChange={(event) => handleDraftChange(event.target.value)}
          maxLength={500}
          placeholder={`Mensaje para ${friend.username}...`}
          className="h-11 flex-1 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3.5 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          className="rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSending ? '...' : 'Enviar'}
        </button>
      </form>
    </div>
  )
}
