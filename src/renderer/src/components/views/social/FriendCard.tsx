import { useState } from 'react'
import type { FriendItem } from '../../../social/types'
import { describePresence, getStatusStyles } from '../../../social/utils'
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar'

interface FriendCardProps {
  friend: FriendItem
  unreadCount: number
  canInvite: boolean
  isInviting: boolean
  onOpenChat: (friend: FriendItem) => void
  onCopyServerIp: (serverAddress: string) => void
  onInviteFriend: (friend: FriendItem) => void
  onRequestRemove: (username: string) => void
}

export function FriendCard({
  friend,
  unreadCount,
  canInvite,
  isInviting,
  onOpenChat,
  onCopyServerIp,
  onInviteFriend,
  onRequestRemove
}: FriendCardProps): React.JSX.Element {
  const [justCopied, setJustCopied] = useState(false)
  const summary = describePresence(friend.presence)
  const serverAddress = friend.presence.status === 'in_game' ? friend.presence.server_address : null

  const handleCopy = () => {
    if (!serverAddress) return
    onCopyServerIp(serverAddress)
    setJustCopied(true)
    window.setTimeout(() => setJustCopied(false), 1800)
  }

  return (
    <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3 transition-all hover:border-[color:var(--app-accent)]">
      <div className="flex items-start gap-3">
        <MinecraftHeadAvatar username={friend.username} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-sm font-semibold text-[var(--app-text)]">{friend.username}</p>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] ${getStatusStyles(friend.presence.status)}`}
              >
                {summary.badge}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRequestRemove(friend.username)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-red-300/20 bg-red-400/10 text-xs font-semibold text-red-200 transition-all hover:brightness-110"
              aria-label={`Eliminar a ${friend.username}`}
              title={`Eliminar a ${friend.username}`}
            >
              ×
            </button>
          </div>
          <p className="mt-1 text-xs font-medium text-[var(--app-text)]">{summary.subtitle}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--app-muted)]">{summary.detail}</p>

          {serverAddress && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1.5">
              <span className="truncate text-[11px] font-medium text-emerald-100">{serverAddress}</span>
              <button
                type="button"
                onClick={handleCopy}
                className="shrink-0 rounded-lg border border-emerald-200/30 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 transition-all hover:brightness-110"
              >
                {justCopied ? 'Copiada' : 'Copiar IP'}
              </button>
            </div>
          )}

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChat(friend)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)]"
            >
              <span>Chat</span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-[var(--app-accent)] px-1.5 py-0.5 text-[9px] font-bold leading-none text-[var(--app-accent-contrast)]">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {canInvite && friend.presence.status !== 'offline' && (
              <button
                type="button"
                disabled={isInviting}
                onClick={() => onInviteFriend(friend)}
                className="rounded-xl border border-sky-300/25 bg-sky-400/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isInviting ? 'Enviando...' : 'Invitar a servidor'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
