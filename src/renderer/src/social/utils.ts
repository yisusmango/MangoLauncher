import type {
  AuthData,
  FriendPresence,
  InlineNotice,
  LauncherInstanceSummary,
  PresenceMode,
  SocialAuthData,
  SocialSession,
  SocialStats,
  UserAccount
} from './types'

export const DEFAULT_SOCIAL_AUTH_DATA: SocialAuthData = {
  backendUrl: 'https://social.panastecnicos.live',
  deviceId: '',
  session: null
}

export const DEFAULT_PRESENCE: FriendPresence = {
  status: 'offline',
  launcher_state: 'offline',
  current_instance: null,
  mc_version: null,
  loader: null,
  server_address: null,
  presence_mode: 'online',
  custom_status: null,
  last_seen: null
}

export const MIN_OFFLINE_PASSWORD_LENGTH = 8

export function emitSocialToast(detail: {
  kind: 'friend-connected' | 'friend-request' | 'friend-accepted' | 'chat-message' | 'friend-invite'
  message: string
  username: string
}): void {
  window.dispatchEvent(
    new CustomEvent('mango-social-toast', {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        ...detail
      }
    })
  )
}

export function getMinecraftHeadUrl(username: string, size = 64): string {
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/${size}`
}

export function getMinecraftBodyUrl(username: string, size = 120): string {
  return `https://mc-heads.net/body/${encodeURIComponent(username)}/${size}`
}

export function getSelectedAccount(authData: AuthData): UserAccount | null {
  return authData.accounts.find((account) => account.uuid === authData.selectedId) ?? null
}

export function normalizePresenceMode(value: unknown): PresenceMode {
  if (value === 'dnd' || value === 'invisible' || value === 'online') {
    return value
  }
  return 'online'
}

export function normalizePresence(input: Partial<FriendPresence> | null | undefined): FriendPresence {
  return {
    status:
      input?.status === 'online' || input?.status === 'in_game' || input?.status === 'offline'
        ? input.status
        : DEFAULT_PRESENCE.status,
    launcher_state:
      typeof input?.launcher_state === 'string' || input?.launcher_state === null
        ? input.launcher_state
        : DEFAULT_PRESENCE.launcher_state,
    current_instance:
      typeof input?.current_instance === 'string' || input?.current_instance === null
        ? input.current_instance
        : DEFAULT_PRESENCE.current_instance,
    mc_version:
      typeof input?.mc_version === 'string' || input?.mc_version === null
        ? input.mc_version
        : DEFAULT_PRESENCE.mc_version,
    loader:
      typeof input?.loader === 'string' || input?.loader === null ? input.loader : DEFAULT_PRESENCE.loader,
    server_address:
      typeof input?.server_address === 'string' || input?.server_address === null
        ? input.server_address
        : DEFAULT_PRESENCE.server_address,
    presence_mode: normalizePresenceMode(input?.presence_mode),
    custom_status:
      typeof input?.custom_status === 'string' && input.custom_status.trim()
        ? input.custom_status.trim()
        : null,
    last_seen:
      typeof input?.last_seen === 'string' || input?.last_seen === null
        ? input.last_seen
        : DEFAULT_PRESENCE.last_seen
  }
}

export function normalizeSocialStats(input: Partial<SocialStats> | null | undefined): SocialStats {
  return {
    onlineUsers: Math.max(0, Number(input?.onlineUsers) || 0),
    launcherUsers: Math.max(0, Number(input?.launcherUsers) || 0),
    playingUsers: Math.max(0, Number(input?.playingUsers) || 0)
  }
}

export function parseUtcTimestamp(value: string): Date | null {
  const trimmed = value.trim()
  if (!trimmed) return null

  const isoLike = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T')
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(isoLike)
  const parsed = new Date(hasTimezone ? isoLike : `${isoLike}Z`)

  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatRelativeTime(value: string | null): string {
  if (!value) return 'Sin registro'

  const parsed = parseUtcTimestamp(value)
  if (!parsed) return 'Sin registro'

  const diffMs = Date.now() - parsed.getTime()
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000))

  if (diffMinutes < 1) return 'Hace unos segundos'
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `Hace ${diffHours} h`

  const diffDays = Math.floor(diffHours / 24)
  return `Hace ${diffDays} d`
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return 'Sin registro'
  const parsed = parseUtcTimestamp(value)
  if (!parsed) return 'Sin registro'

  return parsed.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

export function formatActivityElapsed(createdAt: number, now: number): string {
  const diffMs = Math.max(0, now - createdAt)
  const diffSeconds = Math.floor(diffMs / 1000)

  if (diffSeconds < 60) return `Hace ${diffSeconds}s`

  const diffMinutes = Math.floor(diffSeconds / 60)
  if (diffMinutes < 60) return `Hace ${diffMinutes}m`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `Hace ${diffHours}h`

  const diffDays = Math.floor(diffHours / 24)
  return `Hace ${diffDays}d`
}

export function getStatusStyles(status: FriendPresence['status'], mode?: PresenceMode): string {
  if (status !== 'offline' && mode === 'dnd') {
    return 'border-rose-300/25 bg-rose-400/15 text-rose-200'
  }

  if (status === 'in_game') {
    return 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
  }

  if (status === 'online') {
    return 'border-sky-300/20 bg-sky-400/10 text-sky-200'
  }

  return 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-subtle)]'
}

export function getNoticeStyles(kind: InlineNotice['kind']): string {
  if (kind === 'success') {
    return 'border-emerald-300/20 bg-emerald-400/10 text-emerald-100'
  }

  if (kind === 'error') {
    return 'border-red-300/20 bg-red-400/10 text-red-100'
  }

  return 'border-sky-300/20 bg-sky-400/10 text-sky-100'
}

export function describePresence(presence: FriendPresence): { badge: string; subtitle: string; detail: string } {
  const isDnd = presence.status !== 'offline' && presence.presence_mode === 'dnd'
  const customNote = presence.status !== 'offline' ? presence.custom_status : null

  if (presence.status === 'in_game') {
    const versionLine = [presence.mc_version, presence.loader].filter(Boolean).join(' ')
    const currentInstance = presence.current_instance?.trim() || null
    const normalizedInstance = currentInstance?.toLowerCase() || ''
    const normalizedVersion = (presence.mc_version || '').trim().toLowerCase()
    const normalizedVersionLine = versionLine.trim().toLowerCase()
    const repeatsVersion =
      Boolean(normalizedInstance) &&
      (normalizedInstance === normalizedVersion || normalizedInstance === normalizedVersionLine)

    const detail = customNote
      ? `"${customNote}"`
      : currentInstance && !repeatsVersion
        ? `Instancia: ${currentInstance}`
        : presence.server_address
          ? `Servidor: ${presence.server_address}`
          : 'Dentro del juego.'

    return {
      badge: isDnd ? 'No molestar' : 'Jugando',
      subtitle: versionLine ? `Jugando ${versionLine}` : 'Jugando Minecraft',
      detail
    }
  }

  if (presence.status === 'online') {
    const launcherState = (presence.launcher_state || '').toLowerCase()

    const launcherLabels: Record<string, { badge: string; subtitle: string; detail: string }> = {
      idle: {
        badge: isDnd ? 'No molestar' : 'Idle',
        subtitle: 'Idle en Mango Launcher',
        detail: customNote ? `"${customNote}"` : 'Sin actividad desde hace 5 minutos.'
      },
      instances: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Instancias',
        detail: customNote ? `"${customNote}"` : 'Gestionando sus perfiles y versiones de juego.'
      },
      settings: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Ajustes',
        detail: customNote ? `"${customNote}"` : 'Configurando el launcher.'
      },
      updates: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Notas de version',
        detail: customNote ? `"${customNote}"` : 'Revisando cambios y novedades.'
      },
      gallery: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Galeria',
        detail: customNote ? `"${customNote}"` : 'Revisando capturas de pantalla.'
      },
      friends: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Amigos',
        detail: customNote ? `"${customNote}"` : 'Revisando solicitudes y presencia social.'
      },
      console: {
        badge: isDnd ? 'No molestar' : 'En linea',
        subtitle: 'Viendo Consola',
        detail: customNote ? `"${customNote}"` : 'Revisando logs del launcher.'
      }
    }

    const resolved = launcherLabels[launcherState]
    if (resolved) {
      return resolved
    }

    return {
      badge: isDnd ? 'No molestar' : 'En linea',
      subtitle: 'En Mango Launcher',
      detail: customNote ? `"${customNote}"` : 'Activo dentro del launcher.'
    }
  }

  return {
    badge: 'Desconectado',
    subtitle: 'Sin conexion activa',
    detail: `Ultima vez visto: ${formatRelativeTime(presence.last_seen)}`
  }
}

export function findCompatibleInstance(
  instances: LauncherInstanceSummary[],
  mcVersion?: string | null,
  loader?: string | null
): LauncherInstanceSummary | null {
  const targetVersion = (mcVersion || '').trim().toLowerCase()
  if (!targetVersion) return null

  const normalizeLoader = (value?: string | null) => {
    const clean = (value || '').trim().toLowerCase()
    return !clean || clean === 'vanilla' ? 'vanilla' : clean
  }

  const targetLoader = normalizeLoader(loader)

  const exactMatch = instances.find(
    (inst) =>
      inst.version.trim().toLowerCase() === targetVersion && normalizeLoader(inst.loader) === targetLoader
  )
  if (exactMatch) return exactMatch

  return instances.find((inst) => inst.version.trim().toLowerCase() === targetVersion) ?? null
}

export function sessionMatchesSelectedAccount(
  session: SocialSession | null,
  deviceId: string,
  account: UserAccount | null
): boolean {
  if (!session || !account) return false

  if (account.type === 'offline') {
    return session.authType === 'offline' && session.linkedDeviceId === deviceId
  }

  return session.authType === 'premium' && session.linkedUuid === account.uuid
}
