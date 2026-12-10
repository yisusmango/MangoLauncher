import { useState } from 'react'
import type { FriendItem, LauncherInstanceSummary } from '../../../social/types'
import { describePresence, getStatusStyles } from '../../../social/utils'
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar'
import { useI18n } from '../../../i18n'

interface FriendCardProps {
  friend: FriendItem
  unreadCount: number
  canInvite: boolean
  inviteLabel?: string
  isInviting: boolean
  compatibleInstance: LauncherInstanceSummary | null
  onOpenProfile: (friend: FriendItem) => void
  onOpenChat: (friend: FriendItem) => void
  onCopyServerIp: (serverAddress: string) => void
  onLaunchCompatibleInstance: (instance: LauncherInstanceSummary, serverAddress: string) => void
  onInviteFriend: (friend: FriendItem) => void
  onRequestRemove: (username: string) => void
}

export function FriendCard({
  friend,
  unreadCount,
  canInvite,
  inviteLabel,
  isInviting,
  compatibleInstance,
  onOpenProfile,
  onOpenChat,
  onCopyServerIp,
  onLaunchCompatibleInstance,
  onInviteFriend,
  onRequestRemove
}: FriendCardProps): React.JSX.Element {
  const { tr } = useI18n()
  const [justCopied, setJustCopied] = useState(false)
  const summary = describePresence(friend.presence)
  const serverAddress = friend.presence.status === 'in_game' ? friend.presence.server_address : null
  const resolvedInviteLabel = inviteLabel ?? tr('Invitar a servidor', 'Invite to server')

  const handleCopy = () => {
    if (!serverAddress) return
    onCopyServerIp(serverAddress)
    setJustCopied(true)
    window.setTimeout(() => setJustCopied(false), 1800)
  }

  return (
    <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3 transition-all hover:border-[color:var(--app-accent)]">
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={() => onOpenProfile(friend)}
          className="shrink-0 rounded-2xl transition-transform hover:scale-[1.03]"
          title={tr(`Ver perfil de ${friend.username}`, `View ${friend.username}'s profile`)}
        >
          <MinecraftHeadAvatar username={friend.username} />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenProfile(friend)}
                className="truncate text-left text-sm font-semibold text-[var(--app-text)] transition-colors hover:text-[var(--app-accent)]"
                title={tr(`Ver perfil de ${friend.username}`, `View ${friend.username}'s profile`)}
              >
                {friend.username}
              </button>
              <span
                className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] ${getStatusStyles(friend.presence.status, friend.presence.presence_mode)}`}
              >
                {summary.badge}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onRequestRemove(friend.username)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-red-300/20 bg-red-400/10 text-xs font-semibold text-red-200 transition-all hover:brightness-110"
              aria-label={tr(`Eliminar a ${friend.username}`, `Remove ${friend.username}`)}
              title={tr(`Eliminar a ${friend.username}`, `Remove ${friend.username}`)}
            >
              ×
            </button>
          </div>
          <p className="mt-1 text-xs font-medium text-[var(--app-text)]">{summary.subtitle}</p>
          <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--app-muted)]">{summary.detail}</p>

          {serverAddress && (
            <div className="mt-2 space-y-1.5 rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-medium text-emerald-100">{serverAddress}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="shrink-0 rounded-lg border border-emerald-200/30 bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-100 transition-all hover:brightness-110"
                >
                  {justCopied ? tr('Copiada', 'Copied') : tr('Copiar IP', 'Copy IP')}
                </button>
              </div>
              {compatibleInstance && (
                <button
                  type="button"
                  onClick={() => onLaunchCompatibleInstance(compatibleInstance, serverAddress)}
                  className="w-full rounded-lg border border-emerald-200/30 bg-emerald-500/25 px-2.5 py-1 text-[10px] font-semibold text-emerald-50 transition-all hover:brightness-110"
                >
                  {tr(
                    `Lanzar ${compatibleInstance.name} y copiar IP`,
                    `Launch ${compatibleInstance.name} & copy IP`
                  )}
                </button>
              )}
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
                {isInviting ? tr('Enviando...', 'Sending...') : resolvedInviteLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
