import { useState } from 'react'
import type { FriendItem } from '../../../social/types'
import { describePresence, formatShortDate, getMinecraftBodyUrl, getStatusStyles } from '../../../social/utils'
import { useI18n } from '../../../i18n'

interface FriendProfileModalProps {
  friend: FriendItem
  canInvite: boolean
  onClose: () => void
  onOpenChat: (friend: FriendItem) => void
  onInvite: (friend: FriendItem) => void
  onBlock: (friend: FriendItem) => void
  onRemove: (username: string) => void
}

export function FriendProfileModal({
  friend,
  canInvite,
  onClose,
  onOpenChat,
  onInvite,
  onBlock,
  onRemove
}: FriendProfileModalProps): React.JSX.Element {
  const { tr } = useI18n()
  const [hasBodyError, setHasBodyError] = useState(false)
  const summary = describePresence(friend.presence)
  const isPremium = friend.account_type !== 'offline'

  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm">
      <div className="w-full max-w-[330px] rounded-[26px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] p-5 shadow-[0_28px_70px_rgba(0,0,0,0.45)]">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-[var(--app-subtle)]">
              {tr('Perfil social', 'Social profile')}
            </p>
            <h3 className="mt-1 text-xl font-semibold text-[var(--app-text)]">{friend.username}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-sm text-[var(--app-subtle)] hover:text-[var(--app-text)]"
          >
            x
          </button>
        </div>

        <div className="mt-4 flex items-center gap-4 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3.5">
          <div className="flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]">
            {!hasBodyError ? (
              <img
                src={getMinecraftBodyUrl(friend.username, 96)}
                alt={tr(`Skin de ${friend.username}`, `${friend.username}'s skin`)}
                className="h-full w-auto object-contain py-1"
                onError={() => setHasBodyError(true)}
              />
            ) : (
              <span className="text-base font-bold text-[var(--app-accent)]">
                {friend.username.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${getStatusStyles(friend.presence.status, friend.presence.presence_mode)}`}
              >
                {summary.badge}
              </span>
              <span
                className={`rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.14em] ${
                  isPremium
                    ? 'border-amber-300/25 bg-amber-400/10 text-amber-200'
                    : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-subtle)]'
                }`}
              >
                {isPremium ? 'Premium' : 'Offline'}
              </span>
            </div>

            <p className="text-xs font-medium text-[var(--app-text)]">{summary.subtitle}</p>
            <p className="line-clamp-2 text-[11px] leading-4 text-[var(--app-muted)]">{summary.detail}</p>
            {friend.friends_since && (
              <p className="text-[10px] text-[var(--app-subtle)]">
                {tr('Amigos desde', 'Friends since')} {formatShortDate(friend.friends_since)}
              </p>
            )}
          </div>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenChat(friend)
              }}
              className="flex-1 rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-3 py-2.5 text-xs font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110"
            >
              {tr('Abrir chat', 'Open chat')}
            </button>
            {canInvite && friend.presence.status !== 'offline' && (
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onInvite(friend)
                }}
                className="flex-1 rounded-2xl border border-sky-300/25 bg-sky-400/15 px-3 py-2.5 text-xs font-semibold text-sky-100 transition-all hover:brightness-110"
              >
                {tr('Invitar', 'Invite')}
              </button>
            )}
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                onClose()
                onBlock(friend)
              }}
              className="flex-1 rounded-2xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200 transition-all hover:brightness-110"
            >
              {tr('Bloquear', 'Block')}
            </button>
            <button
              type="button"
              onClick={() => {
                onClose()
                onRemove(friend.username)
              }}
              className="flex-1 rounded-2xl border border-red-300/25 bg-red-400/10 px-3 py-2 text-xs font-semibold text-red-200 transition-all hover:brightness-110"
            >
              {tr('Eliminar amigo', 'Remove friend')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
