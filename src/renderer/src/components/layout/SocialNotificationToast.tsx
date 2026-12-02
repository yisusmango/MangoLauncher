import { useEffect, useState } from 'react'

export interface SocialToastItem {
  id: string
  kind: 'friend-connected' | 'friend-request' | 'friend-accepted' | 'chat-message' | 'friend-invite'
  message: string
  username: string
}

interface SocialNotificationToastProps {
  item: SocialToastItem
  index: number
  isFriendsOpen: boolean
  onClose: (id: string) => void
}

function getMinecraftHeadUrl(username: string, size = 64): string {
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/${size}`
}

export default function SocialNotificationToast({
  item,
  index,
  isFriendsOpen,
  onClose
}: SocialNotificationToastProps): React.JSX.Element {
  const [isExiting, setIsExiting] = useState(false)
  const [hasAvatarError, setHasAvatarError] = useState(false)

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setIsExiting(true), 4200)
    const closeTimer = window.setTimeout(() => onClose(item.id), 4550)

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(closeTimer)
    }
  }, [item.id, onClose])

  const offsetTop = 24 + index * 82
  const rightOffset = isFriendsOpen ? 404 : 24

  return (
    <div
      className={`fixed z-[70] w-[290px] max-w-[calc(100vw-2rem)] transition-all duration-300 ease-out ${
        isExiting
          ? 'translate-x-8 opacity-0'
          : 'translate-x-0 opacity-100'
      }`}
      style={{
        top: `${offsetTop}px`,
        right: `${rightOffset}px`
      }}
    >
      <div className="overflow-hidden rounded-[18px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface-overlay)_0%,var(--app-surface-2)_100%)] shadow-[0_14px_34px_rgba(0,0,0,0.2)] backdrop-blur-xl">
        <div className="flex items-center gap-3 px-3 py-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-[14px] border border-[color:var(--app-border)] bg-[var(--app-surface-3)]">
            {!hasAvatarError ? (
              <img
                src={getMinecraftHeadUrl(item.username)}
                alt={`Avatar de ${item.username}`}
                className="h-full w-full object-cover"
                loading="lazy"
                onError={() => setHasAvatarError(true)}
              />
            ) : (
              <span className="text-xs font-semibold text-[var(--app-accent)]">
                {item.username.slice(0, 2).toUpperCase()}
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-3">
              <p className="truncate text-[14px] font-semibold leading-5 text-[var(--app-text)]">
                {item.message}
              </p>
              <button
                type="button"
                onClick={() => onClose(item.id)}
                className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2 py-0.5 text-[9px] font-semibold text-[var(--app-subtle)] transition-all hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
              >
                x
              </button>
            </div>
          </div>
        </div>

        <div className="h-1 w-full overflow-hidden bg-[var(--app-surface-3)]">
          <div
            className={`h-full origin-left animate-[social-toast-shrink_4.4s_linear_forwards] ${
              item.kind === 'friend-request' ? 'bg-sky-400/75' : 'bg-emerald-400/75'
            }`}
          />
        </div>
      </div>
    </div>
  )
}
