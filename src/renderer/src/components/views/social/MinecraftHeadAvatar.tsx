import { useState } from 'react'
import { getMinecraftHeadUrl } from '../../../social/utils'

interface MinecraftHeadAvatarProps {
  username: string
  size?: string
  textSize?: string
}

export function MinecraftHeadAvatar({
  username,
  size = 'h-11 w-11',
  textSize = 'text-sm'
}: MinecraftHeadAvatarProps): React.JSX.Element {
  const [hasError, setHasError] = useState(false)

  return (
    <div
      className={`flex ${size} shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)]`}
    >
      {!hasError ? (
        <img
          src={getMinecraftHeadUrl(username)}
          alt={`Avatar de ${username}`}
          className="h-full w-full object-cover"
          loading="lazy"
          onError={() => setHasError(true)}
        />
      ) : (
        <span className={`${textSize} font-semibold text-[var(--app-accent)]`}>
          {username.slice(0, 2).toUpperCase()}
        </span>
      )}
    </div>
  )
}
