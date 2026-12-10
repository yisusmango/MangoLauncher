import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { playSocialSound } from '../../utils/socialSounds'
import type {
  ActivityItem,
  AuthData,
  BlockedUserItem,
  ChatMessageEventPayload,
  ChatReadEventPayload,
  ChatTypingEventPayload,
  DirectMessageItem,
  FriendAcceptedPayload,
  FriendConnectedPayload,
  FriendInviteItem,
  FriendItem,
  FriendPresence,
  FriendPresencePayload,
  FriendRemovedPayload,
  FriendRequestCancelledPayload,
  FriendRequestItem,
  FriendRequestPayload,
  InlineNotice,
  LauncherInstanceSummary,
  PartyMessageItem,
  PartySummary,
  PresenceMode,
  SharedInstanceManifest,
  SocialAuthData,
  SocialPresenceContext,
  SocialSession,
  SocialStats,
  SocialUser,
  UserAccount
} from '../../social/types'
import {
  DEFAULT_SOCIAL_AUTH_DATA,
  MIN_OFFLINE_PASSWORD_LENGTH,
  emitSocialToast,
  findCompatibleInstance,
  formatActivityElapsed,
  formatRelativeTime,
  getNoticeStyles,
  getSelectedAccount,
  normalizePresence,
  normalizePresenceMode,
  normalizeSocialStats,
  sessionMatchesSelectedAccount
} from '../../social/utils'
import { FriendCard } from './social/FriendCard'
import { FriendChatPanel } from './social/FriendChatPanel'
import { FriendProfileModal } from './social/FriendProfileModal'
import { MinecraftHeadAvatar } from './social/MinecraftHeadAvatar'
import { PartyChatPanel } from './social/PartyChatPanel'
import { MangoP2pManager, type GuestTunnelState, type P2pSignalPayload } from '../../social/p2pManager'
import { useI18n } from '../../i18n'

interface FriendsViewProps {
  isOpen: boolean
  presenceContext: SocialPresenceContext
  onStatsChange?: (stats: SocialStats | null) => void
  onAdminDailyStatsChange?: (stats: { uniqueUsers: number; peakOnline: number; adminUrl: string } | null) => void
  onBadgeCountChange?: (count: number) => void
  onClose: () => void
}

function FriendsView({
  isOpen,
  presenceContext,
  onStatsChange,
  onAdminDailyStatsChange,
  onBadgeCountChange,
  onClose
}: FriendsViewProps): React.JSX.Element {
  const { tr } = useI18n()
  const socketRef = useRef<Socket | null>(null)
  const noticeTimeoutRef = useRef<number | null>(null)
  const latestPresenceContextRef = useRef(presenceContext)
  const onStatsChangeRef = useRef(onStatsChange)
  const onBadgeCountChangeRef = useRef(onBadgeCountChange)
  const isOpenRef = useRef(isOpen)
  const activeChatFriendIdRef = useRef<number | null>(null)
  const presenceModeRef = useRef<PresenceMode>('online')
  const customStatusRef = useRef<string | null>(null)
  const typingTimeoutsRef = useRef<Record<number, number>>({})
  const p2pManagerRef = useRef<MangoP2pManager | null>(null)

  const [isReady, setIsReady] = useState(false)
  const [isPremiumConnecting, setIsPremiumConnecting] = useState(false)
  const [isOfflineAuthSubmitting, setIsOfflineAuthSubmitting] = useState(false)
  const [isRequestSubmitting, setIsRequestSubmitting] = useState(false)
  const [launcherAuthData, setLauncherAuthData] = useState<AuthData>({ selectedId: null, accounts: [] })
  const [launcherInstances, setLauncherInstances] = useState<LauncherInstanceSummary[]>([])
  const [socialAuth, setSocialAuth] = useState<SocialAuthData>(DEFAULT_SOCIAL_AUTH_DATA)
  const [offlineAuthMode, setOfflineAuthMode] = useState<'login' | 'register'>('login')
  const [offlineUsername, setOfflineUsername] = useState('')
  const [offlinePassword, setOfflinePassword] = useState('')
  const [friendUsername, setFriendUsername] = useState('')
  const [friends, setFriends] = useState<FriendItem[]>([])
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestItem[]>([])
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestItem[]>([])
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserItem[]>([])
  const [showBlockedSection, setShowBlockedSection] = useState(false)
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [notice, setNotice] = useState<InlineNotice | null>(null)
  const [premiumConnectError, setPremiumConnectError] = useState<string | null>(null)
  const [pendingFriendRemoval, setPendingFriendRemoval] = useState<string | null>(null)
  const [pendingBlockTarget, setPendingBlockTarget] = useState<FriendItem | null>(null)
  const [profileFriendId, setProfileFriendId] = useState<number | null>(null)
  const [activityNow, setActivityNow] = useState(() => Date.now())
  const [activeChatFriendId, setActiveChatFriendId] = useState<number | null>(null)
  const [messagesByFriend, setMessagesByFriend] = useState<Record<number, DirectMessageItem[]>>({})
  const [unreadByUser, setUnreadByUser] = useState<Record<number, number>>({})
  const [typingByFriend, setTypingByFriend] = useState<Record<number, boolean>>({})
  const [isChatLoading, setIsChatLoading] = useState(false)
  const [isChatSending, setIsChatSending] = useState(false)
  const [incomingInvites, setIncomingInvites] = useState<FriendInviteItem[]>([])
  const [invitingFriendId, setInvitingFriendId] = useState<number | null>(null)
  const [presenceMode, setPresenceMode] = useState<PresenceMode>('online')
  const [customStatus, setCustomStatus] = useState<string>('')
  const [customStatusDraft, setCustomStatusDraft] = useState<string>('')
  const [readReceiptsEnabled, setReadReceiptsEnabled] = useState<boolean>(true)
  const [isSavingPreferences, setIsSavingPreferences] = useState(false)
  const [guestTunnel, setGuestTunnel] = useState<GuestTunnelState | null>(null)
  const [hostP2pPeersCount, setHostP2pPeersCount] = useState(0)
  const [isInstallingE4mc, setIsInstallingE4mc] = useState(false)
  const [localPlaytimeStats, setLocalPlaytimeStats] = useState<{
    totalSeconds: number
    currentStreakDays: number
    favoriteName: string | null
  } | null>(null)
  const [manualLanPort, setManualLanPort] = useState<number | null>(null)
  const [manualLanPortDraft, setManualLanPortDraft] = useState('')
  const effectiveLanPortRef = useRef<number | null>(null)
  const [parties, setParties] = useState<PartySummary[]>([])
  const [activePartyId, setActivePartyId] = useState<number | null>(null)
  const [partyMessagesById, setPartyMessagesById] = useState<Record<number, PartyMessageItem[]>>({})
  const [isPartyChatLoading, setIsPartyChatLoading] = useState(false)
  const [partyNameDraft, setPartyNameDraft] = useState('')
  const [isCreatingParty, setIsCreatingParty] = useState(false)
  const [pendingSharedScreenshot, setPendingSharedScreenshot] = useState<{ dataUrl: string; caption: string } | null>(null)

  if (!p2pManagerRef.current) {
    p2pManagerRef.current = new MangoP2pManager((count) => setHostP2pPeersCount(count))
  }

  const session = socialAuth.session
  const sessionToken = session?.token ?? null
  const sessionUserId = session?.user.id ?? null
  const sessionUserIdRef = useRef<number | null>(sessionUserId)
  const baseUrl = socialAuth.backendUrl.replace(/\/+$/, '')
  const activeAccount = useMemo(() => getSelectedAccount(launcherAuthData), [launcherAuthData])
  const isOfflineAccount = activeAccount?.type === 'offline'
  const isPremiumAccount = Boolean(activeAccount && activeAccount.type !== 'offline')
  const sessionMatchesAccount = sessionMatchesSelectedAccount(session, socialAuth.deviceId, activeAccount)
  const socialAccountLabel =
    session?.authType === 'premium' && activeAccount ? activeAccount.username : session?.user.username ?? ''
  const onlineCount = friends.filter((friend) => friend.presence.status !== 'offline').length
  const activeChatFriend = useMemo(
    () => (activeChatFriendId === null ? null : friends.find((friend) => friend.id === activeChatFriendId) ?? null),
    [activeChatFriendId, friends]
  )
  const activeParty = useMemo(
    () => (activePartyId === null ? null : parties.find((party) => party.id === activePartyId) ?? null),
    [activePartyId, parties]
  )
  const profileFriend = useMemo(
    () => (profileFriendId === null ? null : friends.find((friend) => friend.id === profileFriendId) ?? null),
    [profileFriendId, friends]
  )
  const effectiveLanPort = presenceContext.lanPort ?? manualLanPort
  const canInviteServer = Boolean(presenceContext.status === 'in_game' && presenceContext.serverAddress)
  const canInviteP2p = Boolean(
    presenceContext.status === 'in_game' && !presenceContext.serverAddress && effectiveLanPort
  )
  const canInviteToServer = canInviteServer || canInviteP2p
  const inviteButtonLabel = canInviteP2p
    ? tr('Invitar a mi mundo', 'Invite to my world')
    : tr('Invitar a servidor', 'Invite to server')
  const canOfferE4mcInstall = Boolean(
    presenceContext.status === 'in_game' &&
      effectiveLanPort &&
      !presenceContext.serverAddress &&
      presenceContext.instanceId &&
      presenceContext.mcVersion &&
      presenceContext.loader &&
      presenceContext.loader.toLowerCase() !== 'vanilla'
  )

  useEffect(() => {
    effectiveLanPortRef.current = effectiveLanPort
  }, [effectiveLanPort])

  useEffect(() => {
    if (presenceContext.status !== 'in_game' || presenceContext.serverAddress) {
      setManualLanPort(null)
      setManualLanPortDraft('')
    }
  }, [presenceContext.status, presenceContext.serverAddress])

  useEffect(() => {
    latestPresenceContextRef.current = presenceContext
  }, [presenceContext])

  useEffect(() => {
    onStatsChangeRef.current = onStatsChange
  }, [onStatsChange])

  useEffect(() => {
    onBadgeCountChangeRef.current = onBadgeCountChange
  }, [onBadgeCountChange])

  useEffect(() => {
    isOpenRef.current = isOpen
  }, [isOpen])

  useEffect(() => {
    activeChatFriendIdRef.current = activeChatFriendId
  }, [activeChatFriendId])

  useEffect(() => {
    sessionUserIdRef.current = sessionUserId
  }, [sessionUserId])

  useEffect(() => {
    presenceModeRef.current = presenceMode
  }, [presenceMode])

  useEffect(() => {
    if (!isOpen) return
    void window.api
      ?.getPlaytimeStats?.()
      .then((res) => {
        if (res) {
          setLocalPlaytimeStats({
            totalSeconds: res.totalSeconds,
            currentStreakDays: res.currentStreakDays,
            favoriteName: res.favoriteInstance?.name ?? null
          })
        }
      })
      .catch(() => undefined)
  }, [isOpen])

  useEffect(() => {
    customStatusRef.current = customStatus.trim() || null
  }, [customStatus])

  useEffect(() => {
    const unreadMessages = Object.values(unreadByUser).reduce((acc, count) => acc + (Number(count) || 0), 0)
    const totalBadge = unreadMessages + incomingRequests.length + incomingInvites.length
    onBadgeCountChangeRef.current?.(totalBadge)
  }, [unreadByUser, incomingRequests.length, incomingInvites.length])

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

  const trLive = (es: string, en: string) =>
    typeof document !== 'undefined' && document.documentElement.lang === 'en' ? en : es

  const removeFriendConnectionActivity = (username: string) => {
    const normalizedTarget = username.trim().toLowerCase()
    setActivity((previous) =>
      previous.filter((item) => {
        const lower = item.title.trim().toLowerCase()
        return (
          lower !== `${normalizedTarget} se conecto` &&
          lower !== `${normalizedTarget} se conectó` &&
          lower !== `${normalizedTarget} came online`
        )
      })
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
    setBlockedUsers([])
    setActiveChatFriendId(null)
    setProfileFriendId(null)
    setMessagesByFriend({})
    setUnreadByUser({})
    setTypingByFriend({})
    setIncomingInvites([])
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
      friends: Array<{
        id: number
        username: string
        account_type?: 'premium' | 'offline'
        friends_since?: string | null
        presence: Partial<FriendPresence> | null
      }>
    }>('/friends', { method: 'GET' }, explicitSession, explicitBaseUrl)

    setFriends(
      response.friends.map((friend) => ({
        id: friend.id,
        username: friend.username,
        account_type: friend.account_type,
        friends_since: friend.friends_since ?? null,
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

  const refreshUnreadCounts = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    try {
      const response = await fetchJson<{ unreadByUser: Record<number, number> }>(
        '/messages/unread',
        { method: 'GET' },
        explicitSession,
        explicitBaseUrl
      )
      setUnreadByUser(response.unreadByUser ?? {})
    } catch {
      // Ignore if backend has not been updated yet
    }
  }

  const refreshBlockedUsers = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    try {
      const response = await fetchJson<{ blocked: BlockedUserItem[] }>(
        '/blocks',
        { method: 'GET' },
        explicitSession,
        explicitBaseUrl
      )
      setBlockedUsers(response.blocked ?? [])
    } catch {
      // Ignore if backend has not been updated yet
    }
  }

  const refreshMyPreferences = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    try {
      const response = await fetchJson<{ user: SocialUser }>(
        '/me',
        { method: 'GET' },
        explicitSession,
        explicitBaseUrl
      )
      if (response.user) {
        const nextMode = normalizePresenceMode(response.user.presenceMode)
        const nextCustom = response.user.customStatus ?? ''
        setPresenceMode(nextMode)
        setCustomStatus(nextCustom)
        setCustomStatusDraft(nextCustom)
        if (typeof response.user.readReceiptsEnabled === 'boolean') {
          setReadReceiptsEnabled(response.user.readReceiptsEnabled)
        }
      }
    } catch {
      // Ignore transient errors
    }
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
      onStatsChangeRef.current?.(nextStats)
    } catch {
      onStatsChangeRef.current?.(null)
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
          serverAddress: latestPresence.serverAddress,
          presenceMode: presenceModeRef.current,
          customStatus: customStatusRef.current
        })
      },
      activeSession,
      explicitBaseUrl
    )

    onStatsChangeRef.current?.(normalizeSocialStats(response.stats))
  }

  const refreshSocialData = async (explicitSession?: SocialSession | null, explicitBaseUrl?: string) => {
    const activeSession = explicitSession ?? session
    if (!activeSession) return

    if (!socketRef.current?.connected) {
      await sendPresenceHeartbeat(activeSession, explicitBaseUrl)
    }

    await Promise.all([
      refreshFriends(activeSession, explicitBaseUrl),
      refreshRequests(activeSession, explicitBaseUrl),
      refreshUnreadCounts(activeSession, explicitBaseUrl),
      refreshBlockedUsers(activeSession, explicitBaseUrl),
      refreshMyPreferences(activeSession, explicitBaseUrl),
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
          message: trLive(
            `Conectado automáticamente como ${account.username}.`,
            `Automatically signed in as ${account.username}.`
          )
        })
      }

      return saved
    } catch (error) {
      clearLiveLists()
      const message =
        error instanceof Error
          ? error.message
          : trLive(
              'No se pudo vincular la cuenta premium al sistema social.',
              'Could not link your premium account to the social system.'
            )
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
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo sincronizar el contexto social.', 'Could not sync social context.')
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
      for (const timer of Object.values(typingTimeoutsRef.current)) {
        window.clearTimeout(timer)
      }
    }
  }, [])

  useEffect(() => {
    const loadInstances = async () => {
      try {
        const list = await window.api.getInstances()
        if (Array.isArray(list)) {
          setLauncherInstances(list)
        }
      } catch {
        // Ignore if unavailable
      }
    }

    void loadInstances()
  }, [isOpen])

  useEffect(() => {
    const handlePreferencesChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ readReceiptsEnabled?: boolean }>).detail
      if (typeof detail?.readReceiptsEnabled !== 'boolean') return

      setReadReceiptsEnabled(detail.readReceiptsEnabled)
      if (!sessionToken || !sessionMatchesAccount) return

      void fetchJson('/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ readReceiptsEnabled: detail.readReceiptsEnabled })
      }).catch(() => {})
    }

    window.addEventListener('mango-social-preferences-changed', handlePreferencesChanged as EventListener)
    return () =>
      window.removeEventListener('mango-social-preferences-changed', handlePreferencesChanged as EventListener)
  }, [sessionToken, sessionMatchesAccount])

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
    if (!sessionToken || !sessionMatchesAccount) return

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
  }, [sessionToken, sessionMatchesAccount])

  useEffect(() => {
    if (!sessionToken || !sessionMatchesAccount) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
      }
      onStatsChangeRef.current?.(null)
      return
    }

    const socket = io(baseUrl, {
      auth: {
        token: sessionToken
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
        serverAddress: latestPresence.serverAddress,
        presenceMode: presenceModeRef.current,
        customStatus: customStatusRef.current
      })
    })

    socket.on('friend:connected', (payload: FriendConnectedPayload) => {
      const connectedMsg = trLive(`${payload.username} se conectó`, `${payload.username} came online`)
      setTimedNotice({
        kind: 'success',
        message: connectedMsg
      })
      if (presenceModeRef.current !== 'dnd') {
        void playSocialSound('friendConnected')
        emitSocialToast({
          kind: 'friend-connected',
          message: connectedMsg,
          username: payload.username
        })
      }
      pushActivity(connectedMsg)
    })

    socket.on('friend:presence', (payload: FriendPresencePayload) => {
      const nextPresence = normalizePresence(payload.presence)
      setFriends((previous) =>
        previous.map((friend) =>
          friend.id === payload.userId
            ? {
                ...friend,
                username: payload.username || friend.username,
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
        message: trLive(
          `${payload.fromUsername} te envió una solicitud de amistad.`,
          `${payload.fromUsername} sent you a friend request.`
        )
      })
      if (presenceModeRef.current !== 'dnd') {
        void playSocialSound('friendRequestReceived')
        emitSocialToast({
          kind: 'friend-request',
          message: trLive(
            `${payload.fromUsername} te envió una solicitud`,
            `${payload.fromUsername} sent a friend request`
          ),
          username: payload.fromUsername
        })
      }
      void refreshRequests()
    })

    socket.on('friend:accepted', (payload: FriendAcceptedPayload) => {
      setTimedNotice({
        kind: 'success',
        message: trLive(
          `${payload.byUsername} aceptó tu solicitud.`,
          `${payload.byUsername} accepted your friend request.`
        )
      })
      if (presenceModeRef.current !== 'dnd') {
        void playSocialSound('friendRequestAccepted')
        emitSocialToast({
          kind: 'friend-accepted',
          message: trLive(
            `${payload.byUsername} aceptó tu solicitud`,
            `${payload.byUsername} accepted your request`
          ),
          username: payload.byUsername
        })
      }
      void refreshSocialData()
    })

    socket.on('friend:request-cancelled', (_payload: FriendRequestCancelledPayload) => {
      void refreshRequests()
    })

    socket.on('friend:removed', (payload: FriendRemovedPayload) => {
      setFriends((previous) => previous.filter((friend) => friend.id !== payload.byUserId))
      if (activeChatFriendIdRef.current === payload.byUserId) {
        setActiveChatFriendId(null)
      }
      if (profileFriendId === payload.byUserId) {
        setProfileFriendId(null)
      }
      removeFriendConnectionActivity(payload.byUsername)
      void refreshRequests()
    })

    socket.on('chat:message', (payload: ChatMessageEventPayload) => {
      const msg = payload.message
      const myUserId = sessionUserIdRef.current
      if (!msg || myUserId === null) return

      const peerId = msg.sender_id === myUserId ? msg.receiver_id : msg.sender_id
      setMessagesByFriend((previous) => {
        const existing = previous[peerId] ?? []
        if (existing.some((item) => item.id === msg.id)) {
          return previous
        }
        return {
          ...previous,
          [peerId]: [...existing, msg].slice(-120)
        }
      })

      if (msg.sender_id !== myUserId) {
        setTypingByFriend((previous) => ({ ...previous, [msg.sender_id]: false }))
        const isViewingThisChat = isOpenRef.current && activeChatFriendIdRef.current === msg.sender_id
        if (isViewingThisChat) {
          void fetchJson(`/messages/${msg.sender_id}/read`, { method: 'POST' }).catch(() => {})
        } else {
          setUnreadByUser((previous) => ({
            ...previous,
            [msg.sender_id]: (previous[msg.sender_id] ?? 0) + 1
          }))
          if (presenceModeRef.current !== 'dnd') {
            void playSocialSound('friendRequestReceived')
            emitSocialToast({
              kind: 'chat-message',
              message: `${payload.senderUsername}: ${msg.content.slice(0, 48)}`,
              username: payload.senderUsername
            })
          }
        }
      }
    })

    socket.on('chat:typing', (payload: ChatTypingEventPayload) => {
      const friendId = payload.fromUserId
      if (!friendId) return

      if (typingTimeoutsRef.current[friendId]) {
        window.clearTimeout(typingTimeoutsRef.current[friendId])
        delete typingTimeoutsRef.current[friendId]
      }

      setTypingByFriend((previous) => ({
        ...previous,
        [friendId]: Boolean(payload.isTyping)
      }))

      if (payload.isTyping) {
        typingTimeoutsRef.current[friendId] = window.setTimeout(() => {
          setTypingByFriend((previous) => ({ ...previous, [friendId]: false }))
          delete typingTimeoutsRef.current[friendId]
        }, 4000)
      }
    })

    socket.on('chat:read', (payload: ChatReadEventPayload) => {
      const readerId = payload.byUserId
      const myUserId = sessionUserIdRef.current
      if (!readerId || myUserId === null) return

      const readTimestamp = payload.readAt || new Date().toISOString()
      setMessagesByFriend((previous) => {
        const list = previous[readerId]
        if (!list) return previous
        return {
          ...previous,
          [readerId]: list.map((msg) =>
            msg.sender_id === myUserId && !msg.read_at ? { ...msg, read_at: readTimestamp } : msg
          )
        }
      })
    })

    socket.on('friend:invite', (payload: FriendInviteItem) => {
      setIncomingInvites((previous) => [payload, ...previous.filter((item) => item.id !== payload.id)].slice(0, 5))
      const inviteMsg = trLive(
        `${payload.fromUsername} te invitó a ${payload.serverAddress}`,
        `${payload.fromUsername} invited you to ${payload.serverAddress}`
      )
      if (presenceModeRef.current !== 'dnd') {
        void playSocialSound('friendRequestReceived')
        emitSocialToast({
          kind: 'friend-invite',
          message: inviteMsg,
          username: payload.fromUsername
        })
      }
      pushActivity(inviteMsg)
    })

    socket.on('p2p:signal', (payload: P2pSignalPayload) => {
      void p2pManagerRef.current?.handleIncomingSignal({
        signal: payload,
        getLanPort: () => effectiveLanPortRef.current,
        sendSignal: (signalOut) => {
          socket.emit('p2p:signal', signalOut)
        }
      })
    })

    socket.on('party:updated', (payload: { partyId: number; party: PartySummary | null }) => {
      setParties((previous) => {
        if (!payload.party) {
          return previous.filter((item) => item.id !== payload.partyId)
        }
        const exists = previous.some((item) => item.id === payload.party!.id)
        if (exists) {
          return previous.map((item) => (item.id === payload.party!.id ? payload.party! : item))
        }
        return [payload.party, ...previous]
      })
      if (!payload.party) {
        setActivePartyId((current) => (current === payload.partyId ? null : current))
      }
    })

    socket.on('party:message', (payload: { partyId: number; message: PartyMessageItem }) => {
      setPartyMessagesById((previous) => {
        const existing = previous[payload.partyId] ?? []
        if (existing.some((item) => item.id === payload.message.id)) return previous
        return {
          ...previous,
          [payload.partyId]: [...existing, payload.message].slice(-120)
        }
      })
      if (payload.message.sender_id !== sessionUserIdRef.current && presenceModeRef.current !== 'dnd') {
        void playSocialSound('friendRequestReceived')
      }
    })

    socket.on('stats:update', (payload: SocialStats) => {
      const nextStats = normalizeSocialStats(payload)
      onStatsChangeRef.current?.(nextStats)
    })

    return () => {
      p2pManagerRef.current?.closeAll()
      socket.disconnect()
      socketRef.current = null
    }
  }, [baseUrl, sessionToken, sessionMatchesAccount])

  useEffect(() => {
    if (!effectiveLanPort) {
      p2pManagerRef.current?.closeAllHostTunnels()
    }
  }, [effectiveLanPort])

  useEffect(() => {
    if (!sessionToken || !sessionMatchesAccount) return

    if (socketRef.current?.connected) {
      socketRef.current.emit('presence:update', {
        status: presenceContext.status,
        launcherState: presenceContext.launcherState,
        currentInstance: presenceContext.currentInstance,
        mcVersion: presenceContext.mcVersion,
        loader: presenceContext.loader,
        serverAddress: presenceContext.serverAddress,
        presenceMode: presenceModeRef.current,
        customStatus: customStatusRef.current
      })
      return
    }

    void sendPresenceHeartbeat()
  }, [presenceContext, sessionToken, sessionMatchesAccount])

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
        message: trLive(
          'Escribe username y contraseña para continuar.',
          'Enter a username and password to continue.'
        )
      })
      return
    }

    if (offlineAuthMode === 'register' && offlinePassword.length < MIN_OFFLINE_PASSWORD_LENGTH) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: trLive(
          `La contraseña debe tener al menos ${MIN_OFFLINE_PASSWORD_LENGTH} caracteres.`,
          `Password must be at least ${MIN_OFFLINE_PASSWORD_LENGTH} characters.`
        )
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
        backendUrl: socialAuth.backendUrl || DEFAULT_SOCIAL_AUTH_DATA.backendUrl,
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
            ? trLive(
                `Sesión iniciada como ${response.user.username}.`,
                `Signed in as ${response.user.username}.`
              )
            : trLive(
                `Perfil offline ${response.user.username} creado y conectado.`,
                `Offline profile ${response.user.username} created and connected.`
              )
      })

      await refreshSocialData(saved.session, saved.backendUrl)
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo autenticar el perfil offline.', 'Could not authenticate offline profile.')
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
      message: trLive('Sesión social offline cerrada.', 'Signed out of offline social profile.')
    })
  }

  const handleSendRequest = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!session) return
    if (!friendUsername.trim()) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: trLive(
          'Escribe el username del amigo que quieres agregar.',
          'Enter the username of the friend you want to add.'
        )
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
        message: trLive('Solicitud enviada correctamente.', 'Friend request sent.')
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo enviar la solicitud.', 'Could not send friend request.')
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
        message: trLive(
          `${pendingFriendRemoval} fue eliminado de tu lista de amigos.`,
          `${pendingFriendRemoval} was removed from your friends list.`
        )
      })
      setPendingFriendRemoval(null)
      await refreshSocialData()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo eliminar al amigo.', 'Could not remove friend.')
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
        message: trLive(`${username} ya es tu amigo en Mango.`, `${username} is now your friend on Mango.`)
      })
      await refreshSocialData()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo aceptar la solicitud.', 'Could not accept friend request.')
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
        message: trLive(`Se rechazó la solicitud de ${username}.`, `Declined friend request from ${username}.`)
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo rechazar la solicitud.', 'Could not decline friend request.')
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
        message: trLive(
          `Cancelaste la solicitud enviada a ${username}.`,
          `Canceled friend request sent to ${username}.`
        )
      })
      await refreshRequests()
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo cancelar la solicitud.', 'Could not cancel friend request.')
      })
    }
  }

  const handleCopyServerIp = (serverAddress: string) => {
    void navigator.clipboard?.writeText(serverAddress)
    void playSocialSound('confirmAction')
    setTimedNotice({
      kind: 'success',
      message: trLive(`IP copiada al portapapeles: ${serverAddress}`, `IP copied to clipboard: ${serverAddress}`)
    })
  }

  const handleApplyManualLanPort = () => {
    const parsed = Number.parseInt(manualLanPortDraft.trim(), 10)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: trLive(
          'Ingresa un puerto LAN válido entre 1 y 65535 (ej. 54321).',
          'Enter a valid LAN port between 1 and 65535 (e.g. 54321).'
        )
      })
      return
    }
    setManualLanPort(parsed)
    setManualLanPortDraft('')
    void playSocialSound('confirmAction')
    setTimedNotice({
      kind: 'success',
      message: trLive(
        `Puerto LAN ${parsed} activado para compartir por P2P.`,
        `LAN port ${parsed} enabled for P2P sharing.`
      )
    })
  }

  const handleInviteFriend = async (friend: FriendItem) => {
    const isP2pInvite = Boolean(!presenceContext.serverAddress && effectiveLanPort)

    if (!presenceContext.serverAddress && !isP2pInvite) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: trLive(
          'Entra a un servidor o abre tu mundo en LAN para poder invitar a un amigo.',
          'Join a server or open your world to LAN to invite a friend.'
        )
      })
      return
    }

    setInvitingFriendId(friend.id)
    try {
      await fetchJson<{ ok: boolean }>('/friends/invite', {
        method: 'POST',
        body: JSON.stringify({
          friendId: friend.id,
          inviteType: isP2pInvite ? 'p2p' : 'server',
          serverAddress: isP2pInvite
            ? trLive('Mundo Singleplayer (P2P)', 'Singleplayer World (P2P)')
            : presenceContext.serverAddress,
          instanceName: presenceContext.currentInstance,
          mcVersion: presenceContext.mcVersion,
          loader: presenceContext.loader
        })
      })

      void playSocialSound('friendRequestSent')
      setTimedNotice({
        kind: 'success',
        message: isP2pInvite
          ? trLive(`Invitación P2P enviada a ${friend.username}.`, `P2P invite sent to ${friend.username}.`)
          : trLive(`Invitación enviada a ${friend.username}.`, `Invite sent to ${friend.username}.`)
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo enviar la invitación.', 'Could not send invite.')
      })
    } finally {
      setInvitingFriendId(null)
    }
  }

  const handleConnectP2pInvite = async (invite: FriendInviteItem) => {
    const socket = socketRef.current
    if (!socket?.connected || !p2pManagerRef.current) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: trLive(
          'No hay conexión activa con el servicio social para iniciar el túnel P2P.',
          'No active social connection to start the P2P tunnel.'
        )
      })
      return
    }

    const tunnelId = `p2p-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    try {
      const localPort = await p2pManagerRef.current.connectAsGuest({
        tunnelId,
        hostUserId: invite.fromUserId,
        hostUsername: invite.fromUsername,
        mcVersion: invite.mcVersion,
        loader: invite.loader,
        sendSignal: (signalOut) => {
          socket.emit('p2p:signal', signalOut)
        },
        onStateChange: (nextState) => {
          setGuestTunnel(nextState)
          if (nextState?.status === 'connected') {
            const localAddress = `127.0.0.1:${nextState.localPort}`
            void navigator.clipboard?.writeText(localAddress)
            void playSocialSound('confirmAction')
            setTimedNotice({
              kind: 'success',
              message: trLive(
                `Túnel P2P conectado. IP copiada: ${localAddress}`,
                `P2P tunnel connected. IP copied: ${localAddress}`
              )
            })
          }
        }
      })

      dismissInvite(invite.id)
      setTimedNotice({
        kind: 'info',
        message: trLive(
          `Conectando P2P con ${invite.fromUsername} (puerto local ${localPort})...`,
          `Connecting P2P with ${invite.fromUsername} (local port ${localPort})...`
        )
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo iniciar el túnel P2P.', 'Could not start P2P tunnel.')
      })
    }
  }

  const handleDisconnectGuestTunnel = () => {
    if (!guestTunnel) return
    p2pManagerRef.current?.closeTunnel(guestTunnel.tunnelId, true)
    setGuestTunnel(null)
    void playSocialSound('denyAction')
    setTimedNotice({
      kind: 'info',
      message: trLive('Túnel P2P desconectado.', 'P2P tunnel disconnected.')
    })
  }

  const handleInstallE4mc = async () => {
    if (!presenceContext.instanceId || !presenceContext.mcVersion || !presenceContext.loader) return
    setIsInstallingE4mc(true)
    try {
      const result = await window.api.installMod(
        'qANg5Jrr',
        presenceContext.instanceId,
        presenceContext.mcVersion,
        presenceContext.loader
      )
      if (result.success) {
        void playSocialSound('confirmAction')
        setTimedNotice({
          kind: 'success',
          message: trLive(
            'e4mc instalado. Reinicia esta instancia y al abrir en LAN tendrás una IP pública automática.',
            'e4mc installed. Restart this instance and opening to LAN will generate an automatic public IP.'
          )
        })
      } else {
        void playSocialSound('friendActionError')
        setTimedNotice({
          kind: 'error',
          message:
            result.message ||
            trLive('No se encontró una versión de e4mc para esta instancia.', 'No e4mc version found for this instance.')
        })
      }
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message: error instanceof Error ? error.message : trLive('Error instalando e4mc.', 'Error installing e4mc.')
      })
    } finally {
      setIsInstallingE4mc(false)
    }
  }

  const dismissInvite = (inviteId: string) => {
    setIncomingInvites((previous) => previous.filter((item) => item.id !== inviteId))
  }

  const openFriendChat = async (friend: FriendItem) => {
    setActiveChatFriendId(friend.id)
    setUnreadByUser((previous) => {
      if (!previous[friend.id]) return previous
      const next = { ...previous }
      delete next[friend.id]
      return next
    })

    setIsChatLoading(true)
    try {
      const response = await fetchJson<{ messages: DirectMessageItem[] }>(`/messages/${friend.id}`, {
        method: 'GET'
      })
      setMessagesByFriend((previous) => ({
        ...previous,
        [friend.id]: response.messages
      }))
      void fetchJson(`/messages/${friend.id}/read`, { method: 'POST' }).catch(() => {})
    } catch (error) {
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudieron cargar los mensajes.', 'Could not load messages.')
      })
    } finally {
      setIsChatLoading(false)
    }
  }

  const handleSendChatMessage = async (content: string) => {
    if (!activeChatFriend) return

    setIsChatSending(true)
    try {
      const response = await fetchJson<{ message: DirectMessageItem }>(`/messages/${activeChatFriend.id}`, {
        method: 'POST',
        body: JSON.stringify({ content })
      })

      setMessagesByFriend((previous) => {
        const existing = previous[activeChatFriend.id] ?? []
        if (existing.some((item) => item.id === response.message.id)) {
          return previous
        }
        return {
          ...previous,
          [activeChatFriend.id]: [...existing, response.message].slice(-120)
        }
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo enviar el mensaje.', 'Could not send message.')
      })
    } finally {
      setIsChatSending(false)
    }
  }

  useEffect(() => {
    const handleIncomingScreenshot = (event: Event) => {
      const detail = (event as CustomEvent<{ dataUrl?: string; caption?: string }>).detail
      if (detail?.dataUrl) {
        setPendingSharedScreenshot({
          dataUrl: detail.dataUrl,
          caption: detail.caption || trLive('Captura de Minecraft', 'Minecraft Screenshot')
        })
        setActiveChatFriendId(null)
        setActivePartyId(null)
      }
    }
    window.addEventListener('mango-share-screenshot', handleIncomingScreenshot)
    return () => window.removeEventListener('mango-share-screenshot', handleIncomingScreenshot)
  }, [])

  useEffect(() => {
    if (!isReady || !socialAuth.deviceId) return
    void fetch(`${baseUrl}/telemetry/ping`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deviceId: socialAuth.deviceId,
        username: activeAccount?.username ?? null
      })
    }).catch(() => undefined)
  }, [isReady, socialAuth.deviceId, baseUrl, activeAccount?.username])

  useEffect(() => {
    if (!sessionToken || !sessionMatchesAccount) {
      onAdminDailyStatsChange?.(null)
      return
    }

    let cancelled = false
    const fetchAdminStats = async () => {
      try {
        const res = await fetch(`${baseUrl}/admin/stats?days=1`, {
          headers: { Authorization: `Bearer ${sessionToken}` }
        })
        if (!res.ok) {
          if (!cancelled) onAdminDailyStatsChange?.(null)
          return
        }
        const data = (await res.json()) as { today?: { uniqueUsers?: number; peakOnline?: number } }
        if (!cancelled && data?.today) {
          onAdminDailyStatsChange?.({
            uniqueUsers: Number(data.today.uniqueUsers ?? 0),
            peakOnline: Number(data.today.peakOnline ?? 0),
            adminUrl: `${baseUrl}/admin`
          })
        }
      } catch {
        if (!cancelled) onAdminDailyStatsChange?.(null)
      }
    }

    void fetchAdminStats()
    const timer = window.setInterval(() => void fetchAdminStats(), 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [sessionToken, sessionMatchesAccount, baseUrl, onAdminDailyStatsChange])

  useEffect(() => {
    if (!sessionToken || !sessionMatchesAccount) {
      setParties([])
      setActivePartyId(null)
      return
    }
    void fetchJson<{ parties: PartySummary[] }>('/parties')
      .then((res) => setParties(Array.isArray(res.parties) ? res.parties : []))
      .catch(() => undefined)
  }, [sessionToken, sessionMatchesAccount, baseUrl])

  const handleInstallSharedInstance = async (manifest: SharedInstanceManifest) => {
    try {
      setTimedNotice({
        kind: 'info',
        message: trLive(`Instalando instancia "${manifest.name}"...`, `Installing instance "${manifest.name}"...`)
      })
      const result = await window.api.installSharedInstance(manifest)
      if (result.success) {
        void playSocialSound('confirmAction')
        setTimedNotice({ kind: 'success', message: result.message })
        const updated = await window.api.getInstances()
        setLauncherInstances(Array.isArray(updated) ? updated : [])
      } else {
        void playSocialSound('friendActionError')
        setTimedNotice({ kind: 'error', message: result.message })
      }
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo instalar la instancia.', 'Could not install instance.')
      })
    }
  }

  const handleShareInstanceToFriend = async (instanceId: string) => {
    if (!activeChatFriend) return
    setIsChatSending(true)
    try {
      const manifest = await window.api.exportInstanceShareManifest(instanceId)
      const response = await fetchJson<{ message: DirectMessageItem }>(`/messages/${activeChatFriend.id}`, {
        method: 'POST',
        body: JSON.stringify({
          messageType: 'instance_share',
          content: trLive(`Compartió la instancia ${manifest.name}`, `Shared instance ${manifest.name}`),
          attachment: manifest
        })
      })
      setMessagesByFriend((previous) => {
        const existing = previous[activeChatFriend.id] ?? []
        if (existing.some((item) => item.id === response.message.id)) return previous
        return {
          ...previous,
          [activeChatFriend.id]: [...existing, response.message].slice(-120)
        }
      })
      void playSocialSound('confirmAction')
      setTimedNotice({
        kind: 'success',
        message: trLive(
          `Instancia "${manifest.name}" compartida con ${activeChatFriend.username}.`,
          `Instance "${manifest.name}" shared with ${activeChatFriend.username}.`
        )
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo compartir la instancia.', 'Could not share instance.')
      })
    } finally {
      setIsChatSending(false)
    }
  }

  const handleCreateParty = async (event: React.FormEvent) => {
    event.preventDefault()
    if (isCreatingParty) return
    setIsCreatingParty(true)
    try {
      const fallbackOwner = socialAccountLabel || 'Mango'
      const defaultPartyName = trLive(`Party de ${fallbackOwner}`, `${fallbackOwner}'s Party`)
      const response = await fetchJson<{ party: PartySummary }>('/parties', {
        method: 'POST',
        body: JSON.stringify({ name: partyNameDraft.trim() || defaultPartyName })
      })
      setPartyNameDraft('')
      if (response.party) {
        setParties((prev) => [response.party, ...prev.filter((p) => p.id !== response.party.id)])
        setActivePartyId(response.party.id)
        setActiveChatFriendId(null)
      }
      void playSocialSound('confirmAction')
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo crear la party.', 'Could not create party.')
      })
    } finally {
      setIsCreatingParty(false)
    }
  }

  const handleOpenParty = async (party: PartySummary) => {
    setActiveChatFriendId(null)
    setActivePartyId(party.id)
    setIsPartyChatLoading(true)
    try {
      const response = await fetchJson<{ messages: PartyMessageItem[] }>(`/parties/${party.id}/messages`)
      setPartyMessagesById((prev) => ({ ...prev, [party.id]: response.messages ?? [] }))
    } catch (error) {
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudieron cargar los mensajes de la party.', 'Could not load party messages.')
      })
    } finally {
      setIsPartyChatLoading(false)
    }
  }

  const handleSendPartyMessage = async (content: string) => {
    if (!activeParty) return
    setIsChatSending(true)
    try {
      const response = await fetchJson<{ message: PartyMessageItem }>(`/parties/${activeParty.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content })
      })
      setPartyMessagesById((prev) => {
        const existing = prev[activeParty.id] ?? []
        if (existing.some((m) => m.id === response.message.id)) return prev
        return { ...prev, [activeParty.id]: [...existing, response.message].slice(-120) }
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo enviar el mensaje a la party.', 'Could not send party message.')
      })
    } finally {
      setIsChatSending(false)
    }
  }

  const handleShareInstanceToParty = async (instanceId: string) => {
    if (!activeParty) return
    setIsChatSending(true)
    try {
      const manifest = await window.api.exportInstanceShareManifest(instanceId)
      const response = await fetchJson<{ message: PartyMessageItem }>(`/parties/${activeParty.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          messageType: 'instance_share',
          content: trLive(`Compartió la instancia ${manifest.name}`, `Shared instance ${manifest.name}`),
          attachment: manifest
        })
      })
      setPartyMessagesById((prev) => {
        const existing = prev[activeParty.id] ?? []
        if (existing.some((m) => m.id === response.message.id)) return prev
        return { ...prev, [activeParty.id]: [...existing, response.message].slice(-120) }
      })
      void playSocialSound('confirmAction')
      setTimedNotice({
        kind: 'success',
        message: trLive(
          `Instancia "${manifest.name}" compartida en la party.`,
          `Instance "${manifest.name}" shared in the party.`
        )
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo compartir la instancia.', 'Could not share instance.')
      })
    } finally {
      setIsChatSending(false)
    }
  }

  const handleAddPartyMember = async (friendId: number) => {
    if (!activeParty) return
    try {
      const response = await fetchJson<{ party: PartySummary }>(`/parties/${activeParty.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ friendId })
      })
      if (response.party) {
        setParties((prev) => prev.map((p) => (p.id === response.party.id ? response.party : p)))
      }
      void playSocialSound('confirmAction')
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo agregar al amigo a la party.', 'Could not add friend to party.')
      })
    }
  }

  const handleLeaveParty = async () => {
    if (!activeParty) return
    const partyId = activeParty.id
    try {
      await fetchJson(`/parties/${partyId}/leave`, { method: 'POST' })
      setParties((prev) => prev.filter((p) => p.id !== partyId))
      setActivePartyId(null)
      void playSocialSound('denyAction')
    } catch (error) {
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo salir de la party.', 'Could not leave party.')
      })
    }
  }

  const handleInviteAllParty = async () => {
    if (!activeParty) return
    const isP2pInvite = Boolean(!presenceContext.serverAddress && effectiveLanPort)
    try {
      const result = await fetchJson<{ ok: boolean; invitedCount: number }>(
        `/parties/${activeParty.id}/invite-game`,
        {
          method: 'POST',
          body: JSON.stringify({
            inviteType: isP2pInvite ? 'p2p' : 'server',
            serverAddress: isP2pInvite
              ? trLive('Mundo Singleplayer (P2P)', 'Singleplayer World (P2P)')
              : presenceContext.serverAddress,
            instanceName: presenceContext.currentInstance,
            mcVersion: presenceContext.mcVersion,
            loader: presenceContext.loader
          })
        }
      )
      void playSocialSound('friendRequestSent')
      setTimedNotice({
        kind: 'success',
        message:
          result.invitedCount > 0
            ? trLive(
                `Invitación enviada a ${result.invitedCount} ${result.invitedCount === 1 ? 'miembro conectado' : 'miembros conectados'} de la party.`,
                `Invite sent to ${result.invitedCount} online party ${result.invitedCount === 1 ? 'member' : 'members'}.`
              )
            : trLive(
                'No hay otros miembros conectados en la party en este momento.',
                'No other party members are online right now.'
              )
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo invitar a la party.', 'Could not invite party.')
      })
    }
  }

  const handleSendPendingScreenshot = async (target: { kind: 'friend'; friend: FriendItem } | { kind: 'party'; party: PartySummary }) => {
    if (!pendingSharedScreenshot) return
    const payload = pendingSharedScreenshot
    setPendingSharedScreenshot(null)
    setIsChatSending(true)
    try {
      if (target.kind === 'friend') {
        const res = await fetchJson<{ message: DirectMessageItem }>(`/messages/${target.friend.id}`, {
          method: 'POST',
          body: JSON.stringify({
            messageType: 'image',
            content: payload.caption,
            attachment: payload
          })
        })
        setMessagesByFriend((prev) => {
          const existing = prev[target.friend.id] ?? []
          return { ...prev, [target.friend.id]: [...existing, res.message].slice(-120) }
        })
        void playSocialSound('confirmAction')
        setTimedNotice({
          kind: 'success',
          message: trLive(
            `Captura enviada a ${target.friend.username}.`,
            `Screenshot sent to ${target.friend.username}.`
          )
        })
      } else {
        const res = await fetchJson<{ message: PartyMessageItem }>(`/parties/${target.party.id}/messages`, {
          method: 'POST',
          body: JSON.stringify({
            messageType: 'image',
            content: payload.caption,
            attachment: payload
          })
        })
        setPartyMessagesById((prev) => {
          const existing = prev[target.party.id] ?? []
          return { ...prev, [target.party.id]: [...existing, res.message].slice(-120) }
        })
        void playSocialSound('confirmAction')
        setTimedNotice({
          kind: 'success',
          message: trLive(
            `Captura enviada a la party "${target.party.name}".`,
            `Screenshot sent to party "${target.party.name}".`
          )
        })
      }
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo enviar la captura.', 'Could not send screenshot.')
      })
    } finally {
      setIsChatSending(false)
    }
  }

  const handlePresenceModeChange = async (nextMode: PresenceMode) => {
    setPresenceMode(nextMode)
    presenceModeRef.current = nextMode
    setIsSavingPreferences(true)
    try {
      await fetchJson('/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ presenceMode: nextMode })
      })
      void playSocialSound('confirmAction')
      const labels: Record<PresenceMode, string> = {
        online: trLive('Estado cambiado a Disponible.', 'Status changed to Online.'),
        dnd: trLive(
          'Modo No molestar activado (notificaciones silenciadas).',
          'Do Not Disturb enabled (notifications muted).'
        ),
        invisible: trLive(
          'Modo Invisible activado (apareces desconectado).',
          'Invisible mode enabled (you appear offline).'
        )
      }
      setTimedNotice({ kind: 'info', message: labels[nextMode] })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo cambiar tu estado.', 'Could not update your status.')
      })
    } finally {
      setIsSavingPreferences(false)
    }
  }

  const handleCustomStatusSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = customStatusDraft.trim().slice(0, 60)
    setIsSavingPreferences(true)
    try {
      await fetchJson('/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ customStatus: trimmed || null })
      })
      setCustomStatus(trimmed)
      customStatusRef.current = trimmed || null
      void playSocialSound('confirmAction')
      setTimedNotice({
        kind: 'success',
        message: trimmed
          ? trLive('Nota de estado actualizada.', 'Status note updated.')
          : trLive('Nota de estado eliminada.', 'Status note cleared.')
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo guardar la nota de estado.', 'Could not save status note.')
      })
    } finally {
      setIsSavingPreferences(false)
    }
  }

  const handleLaunchCompatibleInstance = (instance: LauncherInstanceSummary, serverAddress: string) => {
    void navigator.clipboard?.writeText(serverAddress)
    void playSocialSound('confirmAction')
    window.api.launchInstance({
      ...instance,
      quickPlayServer: serverAddress
    })
    setTimedNotice({
      kind: 'success',
      message: trLive(
        `Uniendo con ${instance.name} directo a ${serverAddress}...`,
        `Launching ${instance.name} directly into ${serverAddress}...`
      )
    })
  }

  const handleTypingChange = useCallback((isTyping: boolean) => {
    const friendId = activeChatFriendIdRef.current
    if (!friendId || !socketRef.current?.connected) return
    socketRef.current.emit('chat:typing', { friendId, isTyping })
  }, [])

  const confirmBlockUser = async () => {
    if (!pendingBlockTarget) return
    const target = pendingBlockTarget
    try {
      const response = await fetchJson<{ ok: boolean; blocked: BlockedUserItem[] }>('/blocks', {
        method: 'POST',
        body: JSON.stringify({ userId: target.id })
      })

      setBlockedUsers(response.blocked ?? [])
      setFriends((previous) => previous.filter((friend) => friend.id !== target.id))
      if (activeChatFriendId === target.id) setActiveChatFriendId(null)
      if (profileFriendId === target.id) setProfileFriendId(null)
      setPendingBlockTarget(null)
      void playSocialSound('friendRemoved')
      setTimedNotice({
        kind: 'info',
        message: trLive(`${target.username} fue bloqueado.`, `${target.username} was blocked.`)
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo bloquear al usuario.', 'Could not block user.')
      })
    }
  }

  const handleUnblockUser = async (blocked: BlockedUserItem) => {
    try {
      const response = await fetchJson<{ ok: boolean; blocked: BlockedUserItem[] }>(`/blocks/${blocked.id}`, {
        method: 'DELETE'
      })
      setBlockedUsers(response.blocked ?? [])
      void playSocialSound('confirmAction')
      setTimedNotice({
        kind: 'success',
        message: trLive(`${blocked.username} fue desbloqueado.`, `${blocked.username} was unblocked.`)
      })
    } catch (error) {
      void playSocialSound('friendActionError')
      setTimedNotice({
        kind: 'error',
        message:
          error instanceof Error
            ? error.message
            : trLive('No se pudo desbloquear al usuario.', 'Could not unblock user.')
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
          {items.map((friend) => (
            <FriendCard
              key={friend.id}
              friend={friend}
              unreadCount={unreadByUser[friend.id] ?? 0}
              canInvite={canInviteToServer}
              inviteLabel={inviteButtonLabel}
              isInviting={invitingFriendId === friend.id}
              compatibleInstance={
                friend.presence.status === 'in_game' && friend.presence.server_address
                  ? findCompatibleInstance(launcherInstances, friend.presence.mc_version, friend.presence.loader)
                  : null
              }
              onOpenProfile={(target) => setProfileFriendId(target.id)}
              onOpenChat={(target) => void openFriendChat(target)}
              onCopyServerIp={handleCopyServerIp}
              onLaunchCompatibleInstance={handleLaunchCompatibleInstance}
              onInviteFriend={(target) => void handleInviteFriend(target)}
              onRequestRemove={setPendingFriendRemoval}
            />
          ))}
        </div>
      </section>
    )
  }

  const renderOfflineAuthCard = () => (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4 text-sm leading-6 text-[var(--app-muted)]">
        {tr(
          'Tu cuenta actual en Mango es offline. Aquí puedes crear o recuperar un único perfil social para esta instalación del launcher.',
          'Your current Mango account is offline. Here you can create or recover a single social profile for this launcher installation.'
        )}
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
          {tr('Iniciar sesión', 'Sign in')}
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
          {tr('Crear perfil', 'Create profile')}
        </button>
      </div>

      <form
        className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4"
        onSubmit={(event) => void handleOfflineAuthSubmit(event)}
      >
        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] uppercase tracking-[0.22em] text-[var(--app-subtle)]">
              {tr('Username social', 'Social username')}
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
              {tr('Contraseña', 'Password')}
            </span>
            <input
              type="password"
              value={offlinePassword}
              onChange={(event) => setOfflinePassword(event.target.value)}
              placeholder={
                offlineAuthMode === 'register'
                  ? tr(
                      `Mínimo ${MIN_OFFLINE_PASSWORD_LENGTH} caracteres`,
                      `At least ${MIN_OFFLINE_PASSWORD_LENGTH} characters`
                    )
                  : tr('Tu contraseña', 'Your password')
              }
              className="mt-2 h-11 w-full rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
            />
          </label>

          <p className="text-xs leading-5 text-[var(--app-muted)]">
            {tr(
              'El modo offline solo permite un perfil social por instalación para evitar cuentas duplicadas.',
              'Offline mode only allows one social profile per installation to prevent duplicate accounts.'
            )}
          </p>

          <button
            type="submit"
            disabled={isOfflineAuthSubmitting}
            className="w-full rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-3 text-sm font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isOfflineAuthSubmitting
              ? tr('Conectando...', 'Connecting...')
              : offlineAuthMode === 'login'
                ? tr('Entrar con perfil offline', 'Sign in with offline profile')
                : tr('Crear perfil offline', 'Create offline profile')}
          </button>
        </div>
      </form>
    </div>
  )

  const renderPremiumBridgeCard = () => (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
          {tr('Cuenta premium detectada', 'Premium account detected')}
        </p>
        <h3 className="mt-2 text-xl font-semibold text-[var(--app-text)]">{activeAccount?.username}</h3>
        <p className="mt-2 text-sm leading-6 text-[var(--app-muted)]">
          {tr(
            'Mango usa automáticamente tu cuenta de Minecraft como identidad social. No hace falta crear otro usuario aparte.',
            'Mango automatically uses your Minecraft account as your social identity. No separate account needed.'
          )}
        </p>
      </div>

      <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4">
        {isPremiumConnecting ? (
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--app-text)]">
              {tr('Sincronizando perfil premium...', 'Syncing premium profile...')}
            </p>
            <p className="text-sm leading-6 text-[var(--app-muted)]">
              {tr(
                'Estamos validando la cuenta seleccionada del launcher y conectándola al sistema social.',
                'Validating your selected launcher account and connecting it to the social system.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[var(--app-text)]">
              {tr('Perfil premium listo para conectarse', 'Premium profile ready to connect')}
            </p>
            <p className="text-sm leading-6 text-[var(--app-muted)]">
              {tr(
                'Si no se vinculó solo o acabas de cambiar de cuenta en Mango, puedes volver a intentarlo aquí.',
                'If it did not link automatically or you just switched accounts in Mango, you can retry here.'
              )}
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
              {tr('Reintentar vinculación premium', 'Retry premium link')}
            </button>
          </div>
        )}
      </div>
    </div>
  )

  const renderNoAccountCard = () => (
    <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
      {tr(
        'Primero selecciona una cuenta dentro del launcher. Si es premium, Mango la usará automáticamente como perfil social. Si es offline, aquí podrás crear un único perfil social para esta instalación.',
        'First select an account in the launcher. If it is premium, Mango will automatically use it as your social profile. If it is offline, you can create a single social profile here for this installation.'
      )}
    </div>
  )

  const canUseSocialFeatures = Boolean(session && activeAccount && sessionMatchesAccount)

  return (
    <>
      <button
        type="button"
        aria-label={tr('Cerrar panel de amigos', 'Close friends panel')}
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
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-[var(--app-text)]">
                {tr('Amigos', 'Friends')}
              </h2>
              <p className="mt-1 text-sm text-[var(--app-muted)]">
                {canUseSocialFeatures
                  ? tr(
                      `${onlineCount} conectados de ${friends.length} amigos`,
                      `${onlineCount} online out of ${friends.length} friends`
                    )
                  : tr(
                      'Solicitudes, presencia y lista social integrada en Mango',
                      'Requests, live presence, and built-in Mango social list'
                    )}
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
            <div className="mt-4 space-y-2.5 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-3">
              <div className="flex items-center gap-3">
                <MinecraftHeadAvatar username={socialAccountLabel} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--app-text)]">{socialAccountLabel}</p>
                  <p className="text-xs text-[var(--app-muted)]">
                    {session.authType === 'premium'
                      ? tr(
                          'Perfil social vinculado a tu cuenta de Minecraft',
                          'Social profile linked to your Minecraft account'
                        )
                      : tr('Perfil social offline activo', 'Active offline social profile')}
                  </p>
                </div>
                {session.authType === 'offline' && (
                  <button
                    type="button"
                    onClick={() => void handleOfflineSignOut()}
                    className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-red-200 transition-all hover:brightness-110"
                  >
                    {tr('Salir', 'Sign out')}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'online', label: tr('Disponible', 'Online') },
                    { id: 'dnd', label: tr('No molestar', 'Do Not Disturb') },
                    { id: 'invisible', label: tr('Invisible', 'Invisible') }
                  ] as const
                ).map((modeOption) => (
                  <button
                    key={modeOption.id}
                    type="button"
                    disabled={isSavingPreferences}
                    onClick={() => void handlePresenceModeChange(modeOption.id)}
                    className={`rounded-xl border px-2 py-1.5 text-[10px] font-semibold transition-all ${
                      presenceMode === modeOption.id
                        ? modeOption.id === 'dnd'
                          ? 'border-rose-300/35 bg-rose-400/20 text-rose-100'
                          : modeOption.id === 'invisible'
                            ? 'border-slate-300/30 bg-slate-400/20 text-slate-100'
                            : 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)] text-[var(--app-accent)]'
                        : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] text-[var(--app-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {modeOption.label}
                  </button>
                ))}
              </div>

              <form className="flex gap-1.5" onSubmit={(event) => void handleCustomStatusSave(event)}>
                <input
                  value={customStatusDraft}
                  onChange={(event) => setCustomStatusDraft(event.target.value)}
                  maxLength={60}
                  placeholder={tr('Nota de estado (ej. Buscando party)...', 'Status note (e.g. Looking for party)...')}
                  className="h-8 flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2.5 text-xs text-[var(--app-text)] outline-none focus:border-[color:var(--app-accent)]"
                />
                <button
                  type="submit"
                  disabled={isSavingPreferences || customStatusDraft.trim() === customStatus.trim()}
                  className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2.5 text-[10px] font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {tr('Guardar', 'Save')}
                </button>
              </form>

              {localPlaytimeStats && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]/70 px-2.5 py-1.5 text-[10px]">
                  <span className="font-semibold text-[var(--app-text)]">
                    ⏱️{' '}
                    {localPlaytimeStats.totalSeconds >= 3600
                      ? `${Math.floor(localPlaytimeStats.totalSeconds / 3600)}h ${Math.floor((localPlaytimeStats.totalSeconds % 3600) / 60)}m`
                      : `${Math.floor(localPlaytimeStats.totalSeconds / 60)}m`}
                  </span>
                  <span className="font-semibold text-amber-400">
                    🔥 {localPlaytimeStats.currentStreakDays}d {tr('racha', 'streak')}
                  </span>
                  {localPlaytimeStats.favoriteName && (
                    <span
                      className="max-w-[120px] truncate text-[var(--app-muted)]"
                      title={localPlaytimeStats.favoriteName}
                    >
                      ⭐ {localPlaytimeStats.favoriteName}
                    </span>
                  )}
                </div>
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
              {tr('Preparando la lista de amigos...', 'Loading friends list...')}
            </div>
          ) : !activeAccount ? (
            renderNoAccountCard()
          ) : isPremiumAccount && !canUseSocialFeatures ? (
            renderPremiumBridgeCard()
          ) : isOfflineAccount && !canUseSocialFeatures ? (
            renderOfflineAuthCard()
          ) : activeParty && session ? (
            <PartyChatPanel
              party={activeParty}
              currentUserId={session.user.id}
              friends={friends}
              instances={launcherInstances}
              messages={partyMessagesById[activeParty.id] ?? []}
              isLoading={isPartyChatLoading}
              isSending={isChatSending}
              canInviteGame={canInviteToServer}
              inviteGameLabel={inviteButtonLabel}
              onBack={() => setActivePartyId(null)}
              onSendMessage={handleSendPartyMessage}
              onShareInstance={handleShareInstanceToParty}
              onInstallSharedInstance={handleInstallSharedInstance}
              onAddMember={handleAddPartyMember}
              onLeaveParty={handleLeaveParty}
              onInviteAllParty={handleInviteAllParty}
            />
          ) : activeChatFriend && session ? (
            <FriendChatPanel
              friend={activeChatFriend}
              currentUserId={session.user.id}
              messages={messagesByFriend[activeChatFriend.id] ?? []}
              instances={launcherInstances}
              isLoading={isChatLoading}
              isSending={isChatSending}
              isFriendTyping={Boolean(typingByFriend[activeChatFriend.id])}
              readReceiptsEnabled={readReceiptsEnabled}
              onBack={() => setActiveChatFriendId(null)}
              onSendMessage={handleSendChatMessage}
              onShareInstance={handleShareInstanceToFriend}
              onInstallSharedInstance={handleInstallSharedInstance}
              onTypingChange={handleTypingChange}
            />
          ) : (
            <div className="space-y-5">
              {pendingSharedScreenshot && (
                <section className="rounded-2xl border border-amber-300/35 bg-amber-400/10 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-amber-200">
                      {tr('Enviar captura al chat', 'Send screenshot to chat')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPendingSharedScreenshot(null)}
                      className="text-[10px] font-semibold text-amber-100/80 hover:text-amber-50"
                    >
                      {tr('Cancelar', 'Cancel')}
                    </button>
                  </div>
                  <img
                    src={pendingSharedScreenshot.dataUrl}
                    alt={pendingSharedScreenshot.caption}
                    className="mt-2 max-h-28 w-full rounded-xl border border-white/10 object-cover"
                  />
                  <p className="mt-2 text-[11px] text-[var(--app-muted)]">
                    {tr('Elige a quién enviársela:', 'Choose who to send it to:')}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parties.map((party) => (
                      <button
                        key={`p-${party.id}`}
                        type="button"
                        onClick={() => void handleSendPendingScreenshot({ kind: 'party', party })}
                        className="rounded-lg border border-violet-300/30 bg-violet-500/20 px-2.5 py-1 text-[11px] font-semibold text-violet-100 hover:brightness-110"
                      >
                        Party: {party.name}
                      </button>
                    ))}
                    {friends.map((friend) => (
                      <button
                        key={`f-${friend.id}`}
                        type="button"
                        onClick={() => void handleSendPendingScreenshot({ kind: 'friend', friend })}
                        className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-2.5 py-1 text-[11px] font-medium text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
                      >
                        {friend.username}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/70 p-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                    {tr('Parties / Grupos', 'Parties / Groups')}
                  </h3>
                  <span className="rounded-full border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-muted)]">
                    {parties.length}
                  </span>
                </div>

                <form onSubmit={(e) => void handleCreateParty(e)} className="mt-2.5 flex gap-2">
                  <input
                    value={partyNameDraft}
                    onChange={(e) => setPartyNameDraft(e.target.value)}
                    maxLength={40}
                    placeholder={tr('Nombre de nueva party...', 'New party name...')}
                    className="min-w-0 flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[color:var(--app-accent)]"
                  />
                  <button
                    type="submit"
                    disabled={isCreatingParty}
                    className="shrink-0 rounded-xl border border-[color:var(--app-accent)] bg-[var(--app-accent)]/20 px-3 py-1.5 text-xs font-semibold text-[var(--app-accent)] hover:brightness-110 disabled:opacity-50"
                  >
                    {isCreatingParty ? '...' : tr('+ Crear', '+ Create')}
                  </button>
                </form>

                {parties.length > 0 && (
                  <div className="mt-2.5 space-y-1.5">
                    {parties.map((party) => (
                      <button
                        key={party.id}
                        type="button"
                        onClick={() => void handleOpenParty(party)}
                        className="flex w-full items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-black/20 px-3 py-2 text-left transition-colors hover:border-[color:var(--app-accent)]"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--app-text)]">{party.name}</p>
                          <p className="text-[10px] text-[var(--app-muted)]">
                            {party.members.length} {tr('miembros', 'members')} ·{' '}
                            {party.members.filter((m) => m.isOnline).length} online
                          </p>
                        </div>
                        <span className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2 py-1 text-[10px] font-semibold text-[var(--app-text)]">
                          {tr('Abrir chat', 'Open chat')}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {guestTunnel && (
                <section className="rounded-2xl border border-emerald-300/30 bg-emerald-400/10 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-emerald-200">
                        {tr('Mundo Singleplayer P2P', 'Singleplayer P2P World')}
                      </p>
                      <h3 className="mt-1 text-sm font-semibold text-[var(--app-text)]">
                        {guestTunnel.status === 'connected'
                          ? tr(
                              `Conectado al mundo de ${guestTunnel.hostUsername}`,
                              `Connected to ${guestTunnel.hostUsername}'s world`
                            )
                          : guestTunnel.status === 'error'
                            ? tr(`Error con ${guestTunnel.hostUsername}`, `Error with ${guestTunnel.hostUsername}`)
                            : tr(`Conectando con ${guestTunnel.hostUsername}...`, `Connecting to ${guestTunnel.hostUsername}...`)}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleDisconnectGuestTunnel}
                      className="rounded-xl border border-red-300/25 bg-red-400/15 px-2.5 py-1 text-[10px] font-semibold text-red-100 hover:brightness-110"
                    >
                      {tr('Desconectar', 'Disconnect')}
                    </button>
                  </div>

                  {guestTunnel.status === 'error' ? (
                    <p className="mt-2 text-xs leading-5 text-red-200">
                      {guestTunnel.errorMessage || tr('No se pudo conectar al mundo.', 'Could not connect to the world.')}
                    </p>
                  ) : guestTunnel.status === 'connecting' ? (
                    <p className="mt-2 text-xs leading-5 text-emerald-100/80">
                      {tr(
                        `Estableciendo túnel P2P directo con ${guestTunnel.hostUsername}... Espera un momento antes de entrar en Minecraft.`,
                        `Establishing direct P2P tunnel with ${guestTunnel.hostUsername}... Wait a moment before joining in Minecraft.`
                      )}
                    </p>
                  ) : (
                    <>
                      <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200/25 bg-black/20 px-3 py-2">
                        <span className="font-mono text-xs font-semibold text-emerald-100">
                          127.0.0.1:{guestTunnel.localPort}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyServerIp(`127.0.0.1:${guestTunnel.localPort}`)}
                          className="rounded-lg border border-emerald-200/30 bg-emerald-400/20 px-2.5 py-1 text-[10px] font-semibold text-emerald-50 hover:brightness-110"
                        >
                          {tr('Copiar IP', 'Copy IP')}
                        </button>
                      </div>
                      <p className="mt-2 text-[11px] leading-4 text-emerald-100/80">
                        {tr(
                          'Pega esa IP de tu túnel local en Multijugador → Conexión directa dentro de Minecraft.',
                          'Paste this local tunnel IP in Multiplayer → Direct Connection inside Minecraft.'
                        )}
                      </p>
                      {(() => {
                        const compat = findCompatibleInstance(
                          launcherInstances,
                          guestTunnel.mcVersion,
                          guestTunnel.loader
                        )
                        if (!compat) return null
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              handleLaunchCompatibleInstance(compat, `127.0.0.1:${guestTunnel.localPort}`)
                            }
                            className="mt-2.5 w-full rounded-xl border border-emerald-200/35 bg-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-50 transition-all hover:brightness-110"
                          >
                            {tr(`Lanzar ${compat.name} y copiar IP`, `Launch ${compat.name} & copy IP`)}
                          </button>
                        )
                      })()}
                    </>
                  )}
                </section>
              )}

              {canInviteP2p && (
                <section className="rounded-2xl border border-violet-300/25 bg-violet-400/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-violet-200">
                      {tr('Mundo LAN detectado', 'LAN world detected')}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full border border-violet-300/30 bg-violet-400/15 px-2 py-0.5 text-[10px] font-semibold text-violet-100">
                        {tr('Puerto', 'Port')} {effectiveLanPort}
                      </span>
                      {manualLanPort && !presenceContext.lanPort && (
                        <button
                          type="button"
                          onClick={() => setManualLanPort(null)}
                          className="rounded-full border border-white/15 bg-black/20 px-2 py-0.5 text-[10px] font-semibold text-[var(--app-muted)] transition-colors hover:text-[var(--app-text)]"
                        >
                          {tr('Quitar', 'Remove')}
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-[var(--app-muted)]">
                    {tr(
                      'Ya puedes pulsar Invitar a mi mundo en cualquier amigo conectado para jugar por P2P directo (funciona incluso en Vanilla).',
                      'You can now click Invite to my world on any online friend to play via direct P2P (works even on Vanilla).'
                    )}
                  </p>
                  {hostP2pPeersCount > 0 && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-200">
                      {hostP2pPeersCount}{' '}
                      {hostP2pPeersCount === 1
                        ? tr('amigo conectado', 'friend connected')
                        : tr('amigos conectados', 'friends connected')}{' '}
                      {tr('por P2P', 'via P2P')}
                    </p>
                  )}
                  {canOfferE4mcInstall && (
                    <div className="mt-3 rounded-xl border border-[color:var(--app-border-soft)] bg-black/15 p-2.5">
                      <p className="text-[11px] leading-4 text-[var(--app-muted)]">
                        {tr(
                          '¿Algún amigo tiene NAT estricto? Instala e4mc en esta instancia para generar una IP pública automática.',
                          'Does a friend have strict NAT? Install e4mc on this instance to generate an automatic public IP.'
                        )}
                      </p>
                      <button
                        type="button"
                        disabled={isInstallingE4mc}
                        onClick={() => void handleInstallE4mc()}
                        className="mt-2 w-full rounded-xl border border-violet-300/30 bg-violet-500/20 px-3 py-1.5 text-[11px] font-semibold text-violet-100 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {isInstallingE4mc
                          ? tr('Instalando e4mc...', 'Installing e4mc...')
                          : tr('Instalar e4mc en esta instancia (1 clic)', 'Install e4mc on this instance (1-click)')}
                      </button>
                    </div>
                  )}
                </section>
              )}

              {presenceContext.status === 'in_game' && !presenceContext.serverAddress && !effectiveLanPort && (
                <section className="rounded-2xl border border-[color:var(--app-border-soft)] bg-black/15 p-3.5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-violet-200">
                    {tr('¿Abriste tu mundo en LAN?', 'Opened your world to LAN?')}
                  </p>
                  <p className="mt-1 text-[11px] leading-4 text-[var(--app-muted)]">
                    {tr(
                      'Normalmente se detecta solo. Si Minecraft mostró el puerto en el chat pero no apareció arriba, escríbelo aquí:',
                      'Normally detected automatically. If Minecraft showed the port in chat but it did not appear above, enter it here:'
                    )}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      value={manualLanPortDraft}
                      onChange={(event) => setManualLanPortDraft(event.target.value.replace(/\D/g, '').slice(0, 5))}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault()
                          handleApplyManualLanPort()
                        }
                      }}
                      placeholder={tr('Ej. 54321', 'e.g. 54321')}
                      className="min-w-0 flex-1 rounded-xl border border-[color:var(--app-border-soft)] bg-black/25 px-3 py-1.5 text-xs text-[var(--app-text)] placeholder:text-[var(--app-muted)] focus:border-violet-300/50 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleApplyManualLanPort}
                      className="shrink-0 rounded-xl border border-violet-300/30 bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-100 transition-all hover:brightness-110"
                    >
                      {tr('Activar P2P', 'Enable P2P')}
                    </button>
                  </div>
                </section>
              )}

              {incomingInvites.length > 0 && (
                <section className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-sky-300">
                      {tr('Invitaciones de partida', 'Game invites')}
                    </h3>
                    <span className="rounded-full border border-sky-300/25 bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                      {incomingInvites.length}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {incomingInvites.map((invite) => {
                      const isP2p = invite.inviteType === 'p2p'
                      const versionLine = [invite.mcVersion, invite.loader].filter(Boolean).join(' ')
                      const compatibleInstance = findCompatibleInstance(
                        launcherInstances,
                        invite.mcVersion,
                        invite.loader
                      )
                      return (
                        <div
                          key={invite.id}
                          className="rounded-2xl border border-sky-300/25 bg-sky-400/10 px-3 py-3"
                        >
                          <div className="flex items-start gap-3">
                            <MinecraftHeadAvatar username={invite.fromUsername} size="h-10 w-10" textSize="text-xs" />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                                {tr(`${invite.fromUsername} te invitó`, `${invite.fromUsername} invited you`)}
                              </p>
                              <p className="mt-0.5 truncate text-xs font-medium text-sky-100">
                                {isP2p
                                  ? tr('Mundo Singleplayer (P2P directo)', 'Singleplayer World (direct P2P)')
                                  : invite.serverAddress}
                              </p>
                              {(versionLine || invite.instanceName) && (
                                <p className="mt-0.5 truncate text-[11px] text-[var(--app-muted)]">
                                  {[versionLine, invite.instanceName].filter(Boolean).join(' · ')}
                                </p>
                              )}
                              <div className="mt-2.5 flex flex-wrap gap-2">
                                {isP2p ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleConnectP2pInvite(invite)}
                                    className="rounded-xl border border-emerald-200/35 bg-emerald-500/25 px-3 py-1.5 text-[11px] font-semibold text-emerald-50 transition-all hover:brightness-110"
                                  >
                                    {tr('Conectar P2P', 'Connect P2P')}
                                  </button>
                                ) : (
                                  <>
                                    {compatibleInstance && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          handleLaunchCompatibleInstance(compatibleInstance, invite.serverAddress)
                                          dismissInvite(invite.id)
                                        }}
                                        className="rounded-xl border border-emerald-200/35 bg-emerald-500/25 px-3 py-1.5 text-[11px] font-semibold text-emerald-50 transition-all hover:brightness-110"
                                      >
                                        {tr(`Lanzar ${compatibleInstance.name}`, `Launch ${compatibleInstance.name}`)}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleCopyServerIp(invite.serverAddress)}
                                      className="rounded-xl border border-emerald-300/25 bg-emerald-400/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-100 transition-all hover:brightness-110"
                                    >
                                      {tr('Copiar IP', 'Copy IP')}
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => dismissInvite(invite.id)}
                                  className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-1.5 text-[11px] font-semibold text-[var(--app-muted)] transition-all hover:text-[var(--app-text)]"
                                >
                                  {tr('Descartar', 'Dismiss')}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                  {tr('Agregar amigo', 'Add friend')}
                </h3>
                <form className="mt-3 flex gap-2" onSubmit={(event) => void handleSendRequest(event)}>
                  <input
                    value={friendUsername}
                    onChange={(event) => setFriendUsername(event.target.value)}
                    placeholder={tr('Username social', 'Social username')}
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
                    {tr(
                      'Aún no tienes amigos agregados. Pídele a un amigo su username social y mándale una solicitud.',
                      'You have no friends added yet. Ask a friend for their social username and send them a request.'
                    )}
                  </div>
                ) : (
                  <>
                    {renderFriendList(groupedFriends.inGame, tr('En juego', 'In game'))}
                    {renderFriendList(groupedFriends.online, tr('En línea', 'Online'))}
                    {renderFriendList(groupedFriends.offline, tr('Desconectados', 'Offline'))}
                  </>
                )}
              </section>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                    {tr('Solicitudes', 'Requests')}
                  </h3>
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-subtle)]">
                    {incomingRequests.length + outgoingRequests.length}
                  </span>
                </div>

                {incomingRequests.length === 0 && outgoingRequests.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
                    {tr('Aún no hay solicitudes pendientes.', 'No pending requests yet.')}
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
                                {tr('Entrante', 'Incoming')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                              {tr('Solicitud recibida', 'Request received')} {formatRelativeTime(request.created_at)}.
                            </p>
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleAcceptRequest(request.id, request.username)}
                                className="rounded-xl border border-emerald-300/20 bg-emerald-400/10 px-3 py-2 text-[11px] font-semibold text-emerald-200"
                              >
                                {tr('Aceptar', 'Accept')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleRejectRequest(request.id, request.username)}
                                className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold text-red-200"
                              >
                                {tr('Denegar', 'Decline')}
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
                                {tr('Enviada', 'Sent')}
                              </span>
                            </div>
                            <p className="mt-1 text-xs leading-5 text-[var(--app-muted)]">
                              {tr('Esperando respuesta desde', 'Waiting for response since')}{' '}
                              {formatRelativeTime(request.created_at)}.
                            </p>
                            <div className="mt-3 flex gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCancelOutgoingRequest(request.id, request.username)}
                                className="rounded-xl border border-red-300/20 bg-red-400/10 px-3 py-2 text-[11px] font-semibold text-red-200"
                              >
                                {tr('Cancelar', 'Cancel')}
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
                    {tr('Feed social', 'Social feed')}
                  </h3>
                  <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold text-[var(--app-subtle)]">
                    {activity.length}
                  </span>
                </div>

                {activity.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-sm leading-6 text-[var(--app-muted)]">
                    {tr(
                      'Aquí empezarán a salir las conexiones de tus amigos.',
                      'Your friends activity and connections will appear here.'
                    )}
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

              <section className="space-y-2">
                <button
                  type="button"
                  onClick={() => setShowBlockedSection((prev) => !prev)}
                  className="flex w-full items-center justify-between rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2.5 text-left transition-colors hover:border-[color:var(--app-accent)]"
                >
                  <span className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                    {tr('Bloqueados', 'Blocked')} ({blockedUsers.length})
                  </span>
                  <span className="text-xs text-[var(--app-subtle)]">{showBlockedSection ? '▲' : '▼'}</span>
                </button>

                {showBlockedSection && (
                  <div className="space-y-2">
                    {blockedUsers.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-4 text-xs text-[var(--app-muted)]">
                        {tr('No tienes usuarios bloqueados.', 'You have no blocked users.')}
                      </div>
                    ) : (
                      blockedUsers.map((blocked) => (
                        <div
                          key={blocked.id}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <MinecraftHeadAvatar username={blocked.username} size="h-8 w-8" textSize="text-[10px]" />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--app-text)]">
                                {blocked.username}
                              </p>
                              <p className="text-[10px] text-[var(--app-muted)]">
                                {tr('Bloqueado', 'Blocked')} {formatRelativeTime(blocked.created_at)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleUnblockUser(blocked)}
                            className="shrink-0 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2.5 py-1.5 text-[10px] font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)]"
                          >
                            {tr('Desbloquear', 'Unblock')}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {profileFriend && (
          <FriendProfileModal
            friend={profileFriend}
            canInvite={canInviteToServer}
            onClose={() => setProfileFriendId(null)}
            onOpenChat={(target) => void openFriendChat(target)}
            onInvite={(target) => void handleInviteFriend(target)}
            onBlock={(target) => setPendingBlockTarget(target)}
            onRemove={(username) => setPendingFriendRemoval(username)}
          />
        )}

        {pendingBlockTarget && (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/50 px-5 backdrop-blur-sm">
            <div className="w-full max-w-[320px] rounded-[26px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] p-5 shadow-[0_28px_70px_rgba(0,0,0,0.4)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-amber-300">
                {tr('Bloquear usuario', 'Block user')}
              </p>
              <h3 className="mt-3 text-xl font-semibold text-[var(--app-text)]">
                {tr(`¿Bloquear a ${pendingBlockTarget.username}?`, `Block ${pendingBlockTarget.username}?`)}
              </h3>
              <p className="mt-3 text-sm leading-6 text-[var(--app-muted)]">
                {tr(
                  'Se eliminará de tus amigos y no podrá enviarte solicitudes, mensajes ni invitaciones hasta que lo desbloquees.',
                  'They will be removed from your friends and will not be able to send you requests, messages, or invites until unblocked.'
                )}
              </p>

              <div className="mt-5 flex gap-3">
                <button
                  type="button"
                  onClick={() => {
                    void playSocialSound('denyAction')
                    setPendingBlockTarget(null)
                  }}
                  className="flex-1 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-4 py-3 text-sm font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)]"
                >
                  {tr('Cancelar', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => void confirmBlockUser()}
                  className="flex-1 rounded-2xl border border-amber-300/25 bg-amber-400/15 px-4 py-3 text-sm font-semibold text-amber-100 transition-all hover:brightness-110"
                >
                  {tr('Bloquear', 'Block')}
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingFriendRemoval && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 px-5 backdrop-blur-sm">
            <div className="w-full max-w-[320px] rounded-[26px] border border-[color:var(--app-border)] bg-[linear-gradient(180deg,var(--app-surface)_0%,var(--app-surface-2)_100%)] p-5 shadow-[0_28px_70px_rgba(0,0,0,0.4)]">
              <p className="text-[11px] font-semibold uppercase tracking-[0.24em] text-[var(--app-subtle)]">
                {tr('Eliminar amigo', 'Remove friend')}
              </p>
              <h3 className="mt-3 text-xl font-semibold text-[var(--app-text)]">
                {tr(`¿Quitar a ${pendingFriendRemoval}?`, `Remove ${pendingFriendRemoval}?`)}
              </h3>
              <p className="mt-3 text-sm leading-6 text-[var(--app-muted)]">
                {tr(
                  'Se eliminará de ambos lados y también se limpiarán las solicitudes pendientes entre ustedes.',
                  'They will be removed from both sides and any pending requests between you will be cleared.'
                )}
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
                  {tr('Cancelar', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => void confirmRemoveFriend()}
                  className="flex-1 rounded-2xl border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm font-semibold text-red-100 transition-all hover:brightness-110"
                >
                  {tr('Eliminar', 'Remove')}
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
