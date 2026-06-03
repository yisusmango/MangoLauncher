import { useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { playSocialSound } from '../../utils/socialSounds'

interface UserAccount {
  type: 'microsoft' | 'offline' | 'premium'
  username: string
  uuid: string
  access_token?: string
}

interface AuthData {
  selectedId: string | null
  accounts: UserAccount[]
}

interface SocialUser {
  id: number
  username: string
}

interface SocialSession {
  token: string
  user: SocialUser
  authType: 'premium' | 'offline'
  linkedUuid: string | null
  linkedDeviceId: string | null
}

interface SocialAuthData {
  backendUrl: string
  deviceId: string
  session: SocialSession | null
}

interface FriendPresence {
  status: 'online' | 'in_game' | 'offline'
  launcher_state: string | null
  current_instance: string | null
  mc_version: string | null
  loader: string | null
  server_address: string | null
  last_seen: string | null
}

interface FriendItem {
  id: number
  username: string
  presence: FriendPresence
}

interface FriendRequestItem {
  id: number
  user_id: number
  username: string
  created_at: string
}

interface SocialStats {
  onlineUsers: number
  launcherUsers?: number
  playingUsers?: number
}

interface FriendAcceptedPayload {
  byUserId: number
  byUsername: string
}

interface FriendConnectedPayload {
  userId: number
  username: string
  message: string
}

interface FriendPresencePayload {
  userId: number
  username: string
  presence: Partial<FriendPresence> | null
}

interface FriendRequestPayload {
  fromUserId: number
  fromUsername: string
}

interface FriendRequestCancelledPayload {
  byUserId: number
  byUsername: string
  requestId: number
}

interface ActivityItem {
  id: string
  title: string
  createdAt: number
}

interface InlineNotice {
  kind: 'success' | 'error' | 'info'
  message: string
}

interface FriendsViewProps {
  isOpen: boolean
  presenceContext: {
    status: 'online' | 'in_game'
    launcherState: string
    currentInstance: string | null
    mcVersion: string | null
    loader: string | null
    serverAddress: string | null
  }
  onStatsChange?: (stats: SocialStats | null) => void
  onClose: () => void
}

function emitSocialToast(detail: {
  kind: 'friend-connected' | 'friend-request' | 'friend-accepted'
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

const defaultSocialAuthData: SocialAuthData = {
  backendUrl: 'https://social.panastecnicos.live',
  deviceId: '',
  session: null
}

const defaultPresence: FriendPresence = {
  status: 'offline',
  launcher_state: 'offline',
  current_instance: null,
  mc_version: null,
  loader: null,
  server_address: null,
  last_seen: null
}

function getMinecraftHeadUrl(username: string, size = 64): string {
  return `https://mc-heads.net/avatar/${encodeURIComponent(username)}/${size}`
}

function MinecraftHeadAvatar({
  username,
  size = 'h-11 w-11',
  textSize = 'text-sm'
}: {
  username: string
  size?: string
  textSize?: string
}): React.JSX.Element {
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

function getSelectedAccount(authData: AuthData): UserAccount | null {
  return authData.accounts.find((account) => account.uuid === authData.selectedId) ?? null
}

function normalizePresence(input: Partial<FriendPresence> | null | undefined): FriendPresence {
  return {
    status:
      input?.status === 'online' || input?.status === 'in_game' || input?.status === 'offline'
        ? input.status
        : defaultPresence.status,
    launcher_state:
      typeof input?.launcher_state === 'string' || input?.launcher_state === null
        ? input.launcher_state
        : defaultPresence.launcher_state,
    current_instance:
      typeof input?.current_instance === 'string' || input?.current_instance === null
        ? input.current_instance
        : defaultPresence.current_instance,
    mc_version:
      typeof input?.mc_version === 'string' || input?.mc_version === null
        ? input.mc_version
        : defaultPresence.mc_version,
    loader:
      typeof input?.loader === 'string' || input?.loader === null ? input.loader : defaultPresence.loader,
    server_address:
      typeof input?.server_address === 'string' || input?.server_address === null
        ? input.server_address
        : defaultPresence.server_address,
    last_seen:
      typeof input?.last_seen === 'string' || input?.last_seen === null
        ? input.last_seen
        : defaultPresence.last_seen
  }
}

function normalizeSocialStats(input: Partial<SocialStats> | null | undefined): SocialStats {
  return {
    onlineUsers: Math.max(0, Number(input?.onlineUsers) || 0),
    launcherUsers: Math.max(0, Number(input?.launcherUsers) || 0),
    playingUsers: Math.max(0, Number(input?.playingUsers) || 0)
  }
}

function formatRelativeTime(value: string | null): string {
  if (!value) return 'Sin registro'

  const parsed = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(parsed.getTime())) return 'Sin registro'

  const diffMs = Date.now() - parsed.getTime()
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000))

  if (diffMinutes < 1) return 'Hace unos segundos'
  if (diffMinutes < 60) return `Hace ${diffMinutes} min`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `Hace ${diffHours} h`

  const diffDays = Math.floor(diffHours / 24)
  return `Hace ${diffDays} d`
}

function formatActivityElapsed(createdAt: number, now: number): string {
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

function getStatusStyles(status: FriendPresence['status']): string {
  if (status === 'in_game') {
    return 'border-emerald-300/20 bg-emerald-400/10 text-emerald-200'
  }

  if (status === 'online') {
    return 'border-sky-300/20 bg-sky-400/10 text-sky-200'
  }

  return 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-subtle)]'
}

function getNoticeStyles(kind: InlineNotice['kind']): string {
  if (kind === 'success') {
    return 'border-emerald-300/20 bg-emerald-400/10 text-emerald-100'
  }

  if (kind === 'error') {
    return 'border-red-300/20 bg-red-400/10 text-red-100'
  }

  return 'border-sky-300/20 bg-sky-400/10 text-sky-100'
}

function describePresence(presence: FriendPresence): { badge: string; subtitle: string; detail: string } {
  if (presence.status === 'in_game') {
    const versionLine = [presence.mc_version, presence.loader].filter(Boolean).join(' ')
    const currentInstance = presence.current_instance?.trim() || null
    const normalizedInstance = currentInstance?.toLowerCase() || ''
    const normalizedVersion = (presence.mc_version || '').trim().toLowerCase()
    const normalizedVersionLine = versionLine.trim().toLowerCase()
    const repeatsVersion =
      Boolean(normalizedInstance) &&
      (normalizedInstance === normalizedVersion || normalizedInstance === normalizedVersionLine)

    const detail = currentInstance && !repeatsVersion
      ? `Instancia: ${currentInstance}`
      : presence.server_address
        ? `Servidor: ${presence.server_address}`
        : 'Dentro del juego.'

    return {
      badge: 'Jugando',
      subtitle: versionLine ? `Jugando ${versionLine}` : 'Jugando Minecraft',
      detail
    }
  }

  if (presence.status === 'online') {
    const launcherState = (presence.launcher_state || '').toLowerCase()

    const launcherLabels: Record<string, { badge: string; subtitle: string; detail: string }> = {
      idle: {
        badge: 'Idle',
        subtitle: 'Idle en Mango Launcher',
        detail: 'Sin actividad desde hace 5 minutos.'
      },
      instances: {
        badge: 'En linea',
        subtitle: 'Viendo Instancias',
        detail: 'Gestionando sus perfiles y versiones de juego.'
      },
      settings: {
        badge: 'En linea',
        subtitle: 'Viendo Ajustes',
        detail: 'Configurando el launcher.'
      },
      updates: {
        badge: 'En linea',
        subtitle: 'Viendo Notas de version',
        detail: 'Revisando cambios y novedades.'
      },
      gallery: {
        badge: 'En linea',
        subtitle: 'Viendo Galeria',
        detail: 'Revisando capturas de pantalla.'
      },
      friends: {
        badge: 'En linea',
        subtitle: 'Viendo Amigos',
        detail: 'Revisando solicitudes y presencia social.'
      },
      console: {
        badge: 'En linea',
        subtitle: 'Viendo Consola',
        detail: 'Revisando logs del launcher.'
      }
    }

    const resolved = launcherLabels[launcherState]
    if (resolved) {
      return resolved
    }

    return {
      badge: 'En linea',
      subtitle: 'En Mango Launcher',
      detail: 'Activo dentro del launcher.'
    }
  }

  return {
    badge: 'Desconectado',
    subtitle: 'Sin conexion activa',
    detail: `Ultima vez visto: ${formatRelativeTime(presence.last_seen)}`
  }
}

function sessionMatchesSelectedAccount(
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

function FriendsView({ isOpen, presenceContext, onStatsChange, onClose }: FriendsViewProps): React.JSX.Element {
  const socketRef = useRef<Socket | null>(null)
  const noticeTimeoutRef = useRef<number | null>(null)
  const latestPresenceContextRef = useRef(presenceContext)

  const [isReady, setIsReady] = useState(false)
  const [isPremiumConnecting, setIsPremiumConnecting] = useState(false)
  const [isOfflineAuthSubmitting, setIsOfflineAuthSubmitting] = useState(false)
  const [isRequestSubmitting, setIsRequestSubmitting] = useState(false)
  const [launcherAuthData, setLauncherAuthData] = useState<AuthData>({ selectedId: null, accounts: [] })
  const [socialAuth, setSocialAuth] = useState<SocialAuthData>(defaultSocialAuthData)
  const [offlineAuthMode, setOfflineAuthMode] = useState<'login' | 'register'>('login')
  const [offlineUsername, setOfflineUsername] = useState('')
  const [offlinePassword, setOfflinePassword] = useState('')
  const [friendUsername, setFriendUsername] = useState('')
  const [friends, setFriends] = useState<FriendItem[]>([])
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestItem[]>([])
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestItem[]>([])
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [notice, setNotice] = useState<InlineNotice | null>(null)
  const [premiumConnectError, setPremiumConnectError] = useState<string | null>(null)
  const [pendingFriendRemoval, setPendingFriendRemoval] = useState<string | null>(null)
  const [activityNow, setActivityNow] = useState(() => Date.now())

  const session = socialAuth.session
  const baseUrl = socialAuth.backendUrl.replace(/\/+$/, '')
  const activeAccount = useMemo(() => getSelectedAccount(launcherAuthData), [launcherAuthData])
  const isOfflineAccount = activeAccount?.type === 'offline'
  const isPremiumAccount = Boolean(activeAccount && activeAccount.type !== 'offline')
  const sessionMatchesAccount = sessionMatchesSelectedAccount(session, socialAuth.deviceId, activeAccount)
  const socialAccountLabel =
    session?.authType === 'premium' && activeAccount ? activeAccount.username : session?.user.username ?? ''
  const onlineCount = friends.filter((friend) => friend.presence.status !== 'offline').length

  useEffect(() => {
    latestPresenceContextRef.current = presenceContext
  }, [presenceContext])

  const groupedFriends = useMemo(() => {
    const inGame = friends.filter((friend) => friend.presence.status === 'in_game')
    const online = friends.filter((friend) => friend.presence.status === 'online')
    const offline = friends.filter((friend) => friend.presence.status === 'offline')

    return { inGame, online, offline }
  }, [friends])

  const setTimedNotice = (nextNotice: InlineNotice) => {
    setNotice(nextNotice)

    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current)
    }

    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice(null)
      noticeTimeoutRef.current = null
    }, 3600)
  }

  const pushActivity = (title: string) => {
    const nextItem: ActivityItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      title,
      createdAt: Date.now()
    }

    setActivity((previous) => [nextItem, ...previous].slice(0, 10))
  }

  const removeFriendConnectionActivity = (username: string) => {
    const normalizedTarget = username.trim().toLowerCase()
    setActivity((previous) =>
      previous.filter((item) => item.title.trim().toLowerCase() !== `${normalizedTarget} se conecto`)
    )
  }

  const persistSocialAuth = async (nextAuth: SocialAuthData): Promise<SocialAuthData> => {
    const saved = await window.api.saveSocialAuthData(nextAuth)
    setSocialAuth(saved)
    return saved
  }

  const clearLiveLists = () => {
    setFriends([])
    setIncomingRequests([])
    setOutgoingRequests([])
  }

  const fetchJson = async <T,>(
    path: string,
    init?: RequestInit,
    explicitSession?: SocialSession | null,
    explicitBaseUrl?: string
  ): Promise<T> => {
    const activeSession = explicitSession ?? session
    const activeBaseUrl = (explicitBaseUrl ?? baseUrl).replace(/\/+$/, '')

    const headers = new Headers(init?.headers)
    if (!headers.has('Content-Type') && init?.body) {
      headers.set('Content-Type', 'application/json')
    }
    if (activeSession?.token) {
      headers.set('Authorization', `Bearer ${activeSession.token}`)
    }

    const response = await fetch(`${activeBaseUrl}${path}`, {
      ...init,
      headers
    })

    const raw = await response.text()
    let parsed: unknown = null

    if (raw) {
      try {
        parsed = JSON.parse(raw)
      } catch {
        parsed = raw
      }
    }

    if (!response.ok) {
      const errorMessage =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof parsed.error === 'string'
          ? parsed.error
          : `Error ${response.status}`
      throw new Error(errorMessage)
    }

    return parsed as T
  }

  const refreshFriends = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    const response = await fetchJson<{
      friends: Array<{ id: number; username: string; presence: Partial<FriendPresence> | null }>
    }>('/friends', { method: 'GET' }, explicitSession, explicitBaseUrl)

    setFriends(
      response.friends.map((friend) => ({
        id: friend.id,
        username: friend.username,
        presence: normalizePresence(friend.presence)
      }))
    )
  }

  const refreshRequests = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    const response = await fetchJson<{ incoming: FriendRequestItem[]; outgoing: FriendRequestItem[] }>(
      '/friends/requests',
      { method: 'GET' },
      explicitSession,
      explicitBaseUrl
    )

    setIncomingRequests(response.incoming)
    setOutgoingRequests(response.outgoing)
  }

  const refreshSocialStats = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    try {
      const response = await fetchJson<SocialStats>(
        '/stats',
        { method: 'GET' },
        explicitSession ?? session,
        explicitBaseUrl
      )
      const nextStats = normalizeSocialStats(response)
      onStatsChange?.(nextStats)
    } catch {
      onStatsChange?.(null)
    }
  }

  const sendPresenceHeartbeat = async (
    explicitSession?: SocialSession | null,
    explicitBaseUrl?: string
  ): Promise<void> => {
    const activeSession = explicitSession ?? session
    if (!activeSession) return

    const latestPresence = latestPresenceContextRef.current
    const response = await fetchJson<{ stats: SocialStats }>(
      '/presence/heartbeat',
      {
        method: 'POST',
        body: JSON.stringify({
          status: latestPresence.status,
          launcherState: latestPresence.launcherState,
          currentInstance: latestPresence.currentInstance,
          mcVersion: latestPresence.mcVersion,
          loader: latestPresence.loader,
          serverAddress: latestPresence.serverAddress
        })
      },
      activeSession,
      explicitBaseUrl
    )

    onStatsChange?.(normalizeSocialStats(response.stats))
  }

  const refreshSocialData = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    const activeSession = explicitSession ?? session
    if (!activeSession) return

    await sendPresenceHeartbeat(activeSession, explicitBaseUrl)

    await Promise.all([
      refreshFriends(activeSession, explicitBaseUrl),
      refreshRequests(activeSession, explicitBaseUrl),
      refreshSocialStats(activeSession, explicitBaseUrl)
    ])
  }

  const connectPremiumAccount = async (
    account: UserAccount,
    currentAuth: SocialAuthData,
    options?: { silentSuccess?: boolean }
  ): Promise<SocialAuthData> => {
    setIsPremiumConnecting(true)
    setPremiumConnectError(null)

    try {
      const response = await fetchJson<{ token: string; user: SocialUser }>(
        '/auth/minecraft',
        {
          method: 'POST',
          body: JSON.stringify({
            uuid: account.uuid,
            username: account.username,
            accessToken: account.access_token
          })
        },
        null,
        currentAuth.backendUrl
      )

      const saved = await persistSocialAuth({
        backendUrl: currentAuth.backendUrl,
        deviceId: currentAuth.deviceId,
        session: {
          token: response.token,
          user: response.user,
          authType: 'premium',
          linkedUuid: account.uuid,
          linkedDeviceId: null
        }
      })

      await refreshSocialData(saved.session, saved.backendUrl)

      if (!options?.silentSuccess) {
        setTimedNotice({
          kind: 'success',
          message: `Conectado automaticamente como ${account.username}.`
        })
      }

      return saved
    } catch (error) {
      clearLiveLists()
      const message =
        error instanceof Error ? error.message : 'No se pudo vincular la cuenta premium al sistema social.'
      setPremiumConnectError(message)
      setTimedNotice({
        kind: 'error',
        message
      })

      const cleared = await persistSocialAuth({
        backendUrl: currentAuth.backendUrl,
        deviceId: currentAuth.deviceId,
        session: null
      })

      return cleared
    } finally {
      setIsPremiumConnecting(false)
    }
  }

  const syncLauncherContext = async (options?: { showRestoreActivity?: boolean; silentPremiumSuccess?: boolean }) => {
    try {
      const [savedAuth, authData] = await Promise.all([
        window.api.getSocialAuthData(),
        window.api.getAuthData()
      ])

      setLauncherAuthData(authData)

      let currentAuth = savedAuth
      setSocialAuth(savedAuth)

      const selectedAccount = getSelectedAccount(authData)

      if (!selectedAccount) {
        if (savedAuth.session) {
          currentAuth = await persistSocialAuth({
            backendUrl: savedAuth.backendUrl,
            deviceId: savedAuth.deviceId,
            session: null
          })
        }
        clearLiveLists()
        return
      }

      if (selectedAccount.type === 'offline') {
        setPremiumConnectError(null)

        if (savedAuth.session?.authType === 'premium') {
          currentAuth = await persistSocialAuth({
            backendUrl: savedAuth.backendUrl,
            deviceId: savedAuth.deviceId,
            session: null
          })
        }

        if (currentAuth.session?.authType === 'offline') {
          try {
            await fetchJson<{ user: SocialUser }>('/me', { method: 'GET' }, currentAuth.session, currentAuth.backendUrl)
            await refreshSocialData(currentAuth.session, currentAuth.backendUrl)
          } catch {
            await persistSocialAuth({
              backendUrl: currentAuth.backendUrl,
              deviceId: currentAuth.deviceId,
              session: null
            })
            clearLiveLists()
          }
        } else {
          clearLiveLists()
        }

        return
      }

      if (
        currentAuth.session?.authType === 'premium' &&
        currentAuth.session.linkedUuid === selectedAccount.uuid
      ) {
        try {
          await fetchJson<{ user: SocialUser }>('/me', { method: 'GET' }, currentAuth.session, currentAuth.backendUrl)
          await refreshSocialData(currentAuth.session, currentAuth.backendUrl)
          setPremiumConnectError(null)

          return
        } catch {
          currentAuth = await persistSocialAuth({
            backendUrl: currentAuth.backendUrl,
            deviceId: currentAuth.deviceId,
            session: null
          })
        }
      } else if (currentAuth.session) {
        currentAuth = await persistSocialAuth({
          backendUrl: currentAuth.backendUrl,
          deviceId: currentAuth.deviceId,
          session: null
        })
      }

      clearLiveLists()
      await connectPremiumAccount(selectedAccount, currentAuth, {
        silentSuccess: options?.silentPremiumSuccess ?? true
      })
    } catch (error) {
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo sincronizar el contexto social.'
      })
    } finally {
      setIsReady(true)
    }
  }

  useEffect(() => {
    void syncLauncherContext({ showRestoreActivity: true, silentPremiumSuccess: true })

    return () => {
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setActivityNow(Date.now())
    }, 1000)

    return () => window.clearInterval(intervalId)
  }, [])

  useEffect(() => {
    const handleLauncherAuthChanged = () => {
      void syncLauncherContext({ showRestoreActivity: false, silentPremiumSuccess: true })
    }

    window.addEventListener('mango-auth-changed', handleLauncherAuthChanged)
    return () => window.removeEventListener('mango-auth-changed', handleLauncherAuthChanged)
  }, [])

  useEffect(() => {
    if (!session || !sessionMatchesAccount) return

    const handleWindowFocus = () => {
      void refreshSocialData()
    }

    const intervalId = window.setInterval(() => {
      void refreshSocialData()
    }, 45000)

    window.addEventListener('focus', handleWindowFocus)

    return () => {
      window.clearInterval(intervalId)
      window.removeEventListener('focus', handleWindowFocus)
    }
  }, [session, sessionMatchesAccount])

  useEffect(() => {
    if (!session || !sessionMatchesAccount) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
      }
      onStatsChange?.(null)
      return
    }

    const socket = io(baseUrl, {
      auth: {
        token: session.token
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      timeout: 10000
    })

    socketRef.current = socket

    socket.on('connect', () => {
      const latestPresence = latestPresenceContextRef.current

      socket.emit('presence:update', {
        status: latestPresence.status,
        launcherState: latestPresence.launcherState,
        currentInstance: latestPresence.currentInstance,
        mcVersion: latestPresence.mcVersion,
        loader: latestPresence.loader,
        serverAddress: latestPresence.serverAddress
      })

      void sendPresenceHeartbeat()
      void refreshSocialStats(session, baseUrl)
    })

    socket.on('friend:connected', (payload: FriendConnectedPayload) => {
      setTimedNotice({
        kind: 'success',
        message: payload.message
      })
      void playSocialSound('friendConnected')
      emitSocialToast({
        kind: 'friend-connected',
        message: `${payload.username} se conecto`,
        username: payload.username
      })
      pushActivity(`${payload.username} se conecto`)
    })

    socket.on('friend:presence', (payload: FriendPresencePayload) => {
      const nextPresence = normalizePresence(payload.presence)
      setFriends((previous) =>
        previous.map((friend) =>
          friend.id === payload.userId
            ? {
                ...friend,
                presence: nextPresence
              }
            : friend
        )
      )

      if (nextPresence.status === 'offline') {
        removeFriendConnectionActivity(payload.username)
      }
    })

    socket.on('friend:request', (payload: FriendRequestPayload) => {
      setTimedNotice({
        kind: 'info',
        message: `${payload.fromUsername} te envio una solicitud de amistad.`
      })
      void playSocialSound('friendRequestReceived')
      emitSocialToast({
        kind: 'friend-request',
        message: `${payload.fromUsername} te envio una solicitud`,
        username: payload.fromUsername
      })
      void refreshRequests()
    })

    socket.on('friend:accepted', (payload: FriendAcceptedPayload) => {
      setTimedNotice({
        kind: 'success',
        message: `${payload.byUsername} acepto tu solicitud.`
      })
      void playSocialSound('friendRequestAccepted')
      emitSocialToast({
        kind: 'friend-accepted',
        message: `${payload.byUsername} acepto tu solicitud`,
        username: payload.byUsername
      })
      void refreshSocialData()
    })

    socket.on('friend:request-cancelled', (_payload: FriendRequestCancelledPayload) => {
      void refreshRequests()
    })

    socket.on('stats:update', (payload: SocialStats) => {
      const nextStats = normalizeSocialStats(payload)
      onStatsChange?.(nextStats)
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
    }
  }, [baseUrl, onStatsChange, session, sessionMatchesAccount, socialAccountLabel])

  useEffect(() => {
    if (!socketRef.current || !session || !sessionMatchesAccount) return

    socketRef.current.emit('presence:update', {
      status: presenceContext.status,
      launcherState: presenceContext.launcherState,
      currentInstance: presenceContext.currentInstance,
      mcVersion: presenceContext.mcVersion,
      loader: presenceContext.loader,
      serverAddress: presenceContext.serverAddress
    })
    void sendPresenceHeartbeat()
  }, [presenceContext, session, sessionMatchesAccount])

  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const handleOfflineAuthSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!offlineUsername.trim() || !offlinePassword.trim()) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: 'Escribe username y password para continuar.'
      })
      return
    }

    setIsOfflineAuthSubmitting(true)
    try {
      const endpoint = offlineAuthMode === 'login' ? '/auth/login' : '/auth/register'
      const response = await fetchJson<{ token: string; user: SocialUser }>(
        endpoint,
        {
          method: 'POST',
          body: JSON.stringify({
            username: offlineUsername.trim(),
            password: offlinePassword,
            deviceId: socialAuth.deviceId
          })
        },
        null,
        socialAuth.backendUrl
      )

      const saved = await persistSocialAuth({
        backendUrl: socialAuth.backendUrl || defaultSocialAuthData.backendUrl,
        deviceId: socialAuth.deviceId,
        session: {
          token: response.token,
          user: response.user,
          authType: 'offline',
          linkedUuid: null,
          linkedDeviceId: socialAuth.deviceId
        }
      })

      setOfflinePassword('')
      setFriendUsername('')
      setPremiumConnectError(null)
      void playSocialSound('confirmAction')
      setTimedNotice({
        kind: 'success',
        message:
          offlineAuthMode === 'login'
            ? `Sesion iniciada como ${response.user.username}.`
            : `Perfil offline ${response.user.username} creado y conectado.`
      })

      await refreshSocialData(saved.session, saved.backendUrl)
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo autenticar el perfil offline.'
      })
    } finally {
      setIsOfflineAuthSubmitting(false)
    }
  }

  const handleOfflineSignOut = async () => {
    await persistSocialAuth({
      backendUrl: socialAuth.backendUrl,
      deviceId: socialAuth.deviceId,
      session: null
    })
    clearLiveLists()
    setTimedNotice({
      kind: 'info',
      message: 'Sesion social offline cerrada.'
    })
  }

  const handleSendRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!session) return
    if (!friendUsername.trim()) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: 'Escribe el username del amigo que quieres agregar.'
      })
      return
    }

    const targetUsername = friendUsername.trim()

    setIsRequestSubmitting(true)
    try {
      await fetchJson<{ ok: boolean }>('/friends/request', {
        method: 'POST',
        body: JSON.stringify({
          username: targetUsername
        })
      })

      setFriendUsername('')
      void playSocialSound('friendRequestSent')
      setTimedNotice({
        kind: 'success',
        message: 'Solicitud enviada correctamente.'
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo enviar la solicitud.'
      })
    } finally {
      setIsRequestSubmitting(false)
    }
  }

  const confirmRemoveFriend = async () => {
    if (!pendingFriendRemoval) return
    try {
      await fetchJson<{ ok: boolean }>('/friends/remove', {
        method: 'POST',
        body: JSON.stringify({
          username: pendingFriendRemoval
        })
      })

      void playSocialSound('friendRemoved')
      setTimedNotice({
        kind: 'info',
        message: `${pendingFriendRemoval} fue eliminado de tu lista de amigos.`
      })
      setPendingFriendRemoval(null)
      await refreshSocialData()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo eliminar al amigo.'
      })
    }
  }

  const handleAcceptRequest = async (requestId: number, username: string) => {
    try {
      await fetchJson<{ ok: boolean }>(`/friends/request/${requestId}/accept`, {
        method: 'POST'
      })

      void playSocialSound('friendRequestAccepted')
      setTimedNotice({
        kind: 'success',
        message: `${username} ya es tu amigo en Mango.`
      })
      await refreshSocialData()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo aceptar la solicitud.'
      })
    }
  }

  const handleRejectRequest = async (requestId: number, username: string) => {
    try {
      await fetchJson<{ ok: boolean }>(`/friends/request/${requestId}/reject`, {
        method: 'POST'
      })

      void playSocialSound('denyAction')
      setTimedNotice({
        kind: 'info',
        message: `Se rechazo la solicitud de ${username}.`
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo rechazar la solicitud.'
      })
    }
  }

  const handleCancelOutgoingRequest = async (requestId: number, username: string) => {
    try {
      await fetchJson<{ ok: boolean }>(`/friends/request/${requestId}/cancel`, {
        method: 'POST'
      })

      void playSocialSound('denyAction')
      setTimedNotice({
        kind: 'info',
        message: `Cancelaste la solicitud enviada a ${username}.`
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : 'No se pudo cancelar la solicitud.'
      })
    }
  }

  const renderFriendList = (items: FriendItem[], label: string) => {
    if (items.length === 0) return null

    return (
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h4 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
            {label}
          </h4>
          <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-subtle)]">
            {items.length}
          </span>
        </div>

        <div className="space-y-2">
          {items.map((friend) => {
            const summary = describePresence(friend.presence)

            return (
              <div
                key={friend.id}
                className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3 transition-all hover:border-[color:var(--app-accent)]"
              >
                <div className="flex items-start gap-3">
                  <MinecraftHeadAvatar username={friend.username} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                          {friend.username}
                        </p>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.16em] ${getStatusStyles(friend.presence.status)}`}
                        >
                          {summary.badge}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPendingFriendRemoval(friend.username)}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-red-300/20 bg-red-400/10 text-xs font-semibold text-red-200 transition-all hover:brightness-110"
                        aria-label={`Eliminar a ${friend.username}`}
                        title={`Eliminar a ${friend.username}`}
                      >
                        ×
                      </button>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[var(--app-text)]">{summary.subtitle}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-[var(--app-muted)]">
                      {summary.detail}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    )
  }

  const renderOfflineAuthCard = () => (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4 text-sm leading-6 text-[var(--app-muted)]">
        Tu cuenta actual en Mango es offline. Aqui puedes crear o recuperar un unico perfil social para esta
        instalacion del launcher.
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOfflineAuthMode('login')}
          className={`rounded-2xl px-4 py-2 text-sm font-semibold transition-all ${
            offlineAuthMode === 'login'
              ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_12px_32px_var(--app-glow)]'
              : 'border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-[var(--app-text)]'
          }`}
        >
          Iniciar sesion
        </button>
        <button
          type="button"
          onClick={() => setOfflineAuthMode('register')}
          className={`rounded-2xl px-4 py-2 text-sm font-semibold transition-all ${
            offlineAuthMode === 'register'
              ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_12px_32px_var(--app-glow)]'
              : 'border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-[var(--app-text)]'
          }`}
        >
          Crear perfil
        </button>
      </div>

      <form
        className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4"
        onSubmit={(event) => void handleOfflineAuthSubmit(event)}
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
              Username social
            </span>
            <input
              value={offlineUsername}
              onChange={(event) => setOfflineUsername(event.target.value)}
              placeholder="mango_offline"
              className="mt-2 h-11 w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
            />
          </label>

          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
              Password
            </span>
            <input
              type="password"
              value={offlinePassword}
              onChange={(event) => setOfflinePassword(event.target.value)}
              placeholder="1234"
              className="mt-2 h-11 w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
            />
          </label>

          <p className="text-xs leading-5 text-[var(--app-muted)]">
            El modo offline solo permite un perfil social por instalacion para evitar cuentas duplicadas.
          </p>

          <button
            type="submit"
            disabled={isOfflineAuthSubmitting}
            className="w-full rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isOfflineAuthSubmitting
              ? 'Conectando...'
              : offlineAuthMode === 'login'
                ? 'Entrar con perfil offline'
                : 'Crear perfil offline'}
          </button>
        </div>
      </form>
    </div>
  )

  const renderPremiumBridgeCard = () => (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
          Cuenta premium detectada
        </p>
        <h3 className="mt-2 text-xl font-semibold text-[var(--app-text)]">{activeAccount?.username}</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
          Mango usa automaticamente tu cuenta de Minecraft como identidad social. No hace falta crear otro
          usuario aparte.
        </p>
      </div>

      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4">
        {isPremiumConnecting ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--app-text)]">Sincronizando perfil premium...</p>
            <p className="text-sm leading-6 text-[var(--app-muted)]">
              Estamos validando la cuenta seleccionada del launcher y conectandola al sistema social.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[var(--app-text)]">Perfil premium listo para conectarse</p>
            <p className="text-sm leading-6 text-[var(--app-muted)]">
              Si no se vinculo solo o acabas de cambiar de cuenta en Mango, puedes volver a intentarlo aqui.
            </p>
            {premiumConnectError && (
              <div className="rounded-2xl border border-red-300/20 bg-red-400/10 px-3 py-3 text-sm text-red-100">
                {premiumConnectError}
              </div>
            )}
            <button
              type="button"
              onClick={() => activeAccount && void connectPremiumAccount(activeAccount, socialAuth)}
              className="w-full rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110"
            >
              Reintentar vinculacion premium
            </button>
          </div>
        )}
      </div>
    </div>
  )

  const renderNoAccountCard = () => (
    <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
      Primero selecciona una cuenta dentro del launcher. Si es premium, Mango la usara automaticamente como
      perfil social. Si es offline, aqui podras crear un unico perfil social para esta instalacion.
    </div>
  )

  const canUseSocialFeatures = Boolean(session && activeAccount && sessionMatchesAccount)

  return (
    <>
      <button
        type="button"
        aria-label="Cerrar panel de amigos"
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-black/45 transition-all duration-300 ${
          isOpen ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      <aside
        className={`fixed inset-y-4 right-4 z-50 flex w-[380px] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden rounded-[28px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] shadow-[0_34px_90px_rgba(0,0,0,0.45)] backdrop-blur-xl transition-all duration-300 ${
          isOpen ? 'translate-x-0 opacity-100' : 'pointer-events-none translate-x-[108%] opacity-0'
        }`}
      >
        <div className="border-b border-[color:var(--app-border-soft)] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] uppercase tracking-[0.3em] text-[var(--app-subtle)]">Social</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--app-text)]">Amigos</h2>
              <p className="mt-1 text-sm text-[var(--app-muted)]">
                {canUseSocialFeatures
                  ? `${onlineCount} conectados de ${friends.length} amigos`
                  : 'Solicitudes, presencia y lista social integrada en Mango'}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-10 w-10 items-center justify-center rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-lg text-[var(--app-subtle)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
            >
              x
            </button>
          </div>

          {canUseSocialFeatures && session && (
            <div className="mt-4 flex items-center gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3">
              <MinecraftHeadAvatar username={socialAccountLabel} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--app-text)]">{socialAccountLabel}</p>
                <p className="text-xs text-[var(--app-muted)]">
                  {session.authType === 'premium'
                    ? 'Perfil social vinculado a tu cuenta de Minecraft'
                    : 'Perfil social offline activo'}
                </p>
              </div>
              {session.authType === 'offline' && (
                <button
                  type="button"
                  onClick={() => void handleOfflineSignOut()}
                  className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-red-200 transition-all hover:brightness-110"
                >
                  Salir
                </button>
              )}
            </div>
          )}

          {notice && (
            <div className={`mt-4 rounded-2xl border px-3 py-2 text-sm font-medium ${getNoticeStyles(notice.kind)}`}>
              {notice.message}
            </div>
          )}
        </div>

        <div className="custom-scrollbar flex-1 overflow-y-auto px-5 py-4">
          {!isReady ? (
            <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-5 text-sm text-[var(--app-muted)]">
              Preparando la lista de amigos...
            </div>
          ) : !activeAccount ? (
            renderNoAccountCard()
          ) : isPremiumAccount && !canUseSocialFeatures ? (
            renderPremiumBridgeCard()
          ) : isOfflineAccount && !canUseSocialFeatures ? (
            renderOfflineAuthCard()
          ) : (
            <div className="space-y-5">
              <section className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                  Agregar amigo
                </h3>
                <form className="mt-3 flex gap-2" onSubmit={(event) => void handleSendRequest(event)}>
                  <input
                    value={friendUsername}
                    onChange={(event) => setFriendUsername(event.target.value)}
                    placeholder="Username social"
                    className="h-11 flex-1 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={isRequestSubmitting}
                    className="rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--app-accent)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    {isRequestSubmitting ? '...' : '+'}
                  </button>
                </form>
              </section>

              <section className="space-y-4">
                {friends.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
                    Aun no tienes amigos agregados. Pidele a un amigo su username social y mandale una
                    solicitud.
                  </div>
                ) : (
                  <>
                    {renderFriendList(groupedFriends.inGame, 'En juego')}
                    {renderFriendList(groupedFriends.online, 'En linea')}
                    {renderFriendList(groupedFriends.offline, 'Desconectados')}
                  </>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                    Solicitudes
                  </h3>
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-subtle)]">
                    {incomingRequests.length + outgoingRequests.length}
                  </span>
                </div>

                {incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
                    Aun no hay solicitudes pendientes.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {incomingRequests.map((request) => (
                      <div
                        key={`incoming-${request.id}`}
                        className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3"
                      >
                        <div className="flex items-start gap-3">
                          <MinecraftHeadAvatar username={request.username} size="h-10 w-10" textSize="text-xs" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                                {request.username}
                              </p>
                              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-[var(--app-subtle)]">
                                Entrante
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                              Solicitud recibida {formatRelativeTime(request.created_at)}.
                            </p>
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleAcceptRequest(request.id, request.username)}
                                className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold text-emerald-200"
                              >
                                Aceptar
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectRequest(request.id, request.username)}
                                className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold text-red-200"
                              >
                                Denegar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}

                    {outgoingRequests.map((request) => (
                      <div
                        key={`outgoing-${request.id}`}
                        className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3"
                      >
                        <div className="flex items-start gap-3">
                          <MinecraftHeadAvatar username={request.username} size="h-10 w-10" textSize="text-xs" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                                {request.username}
                              </p>
                              <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-[var(--app-subtle)]">
                                Enviada
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                              Esperando respuesta desde {formatRelativeTime(request.created_at)}.
                            </p>
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCancelOutgoingRequest(request.id, request.username)}
                                className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold text-red-200"
                              >
                                Cancelar
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                    Feed social
                  </h3>
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-subtle)]">
                    {activity.length}
                  </span>
                </div>

                {activity.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
                    Aqui empezaran a salir las conexiones de tus amigos.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {activity.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--app-text)]">{item.title}</p>
                          </div>
                          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--app-subtle)]">
                            {formatActivityElapsed(item.createdAt, activityNow)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {pendingFriendRemoval && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 px-5 backdrop-blur-sm">
            <div className="w-full max-w-[320px] rounded-[26px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] p-5 shadow-[0_28px_70px_rgba(0,0,0,0.4)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                Eliminar amigo
              </p>
              <h3 className="mt-3 text-xl font-semibold text-[var(--app-text)]">
                ¿Quitar a {pendingFriendRemoval}?
              </h3>
              <p className="mt-3 text-sm leading-6 text-[var(--app-muted)]">
                Se eliminará de ambos lados y también se limpiarán las solicitudes pendientes entre ustedes.
              </p>

              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void playSocialSound('denyAction')
                    setPendingFriendRemoval(null)
                  }}
                  className="flex-1 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 py-3 text-sm font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => void confirmRemoveFriend()}
                  className="flex-1 rounded-2xl border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm font-semibold text-red-100 transition-all hover:brightness-110"
                >
                  Eliminar
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}

export default FriendsView
