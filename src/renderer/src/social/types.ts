export type PresenceMode = 'online' | 'dnd' | 'invisible'

export interface UserAccount {
  type: 'microsoft' | 'offline' | 'premium'
  username: string
  uuid: string
  access_token?: string
}

export interface AuthData {
  selectedId: string | null
  accounts: UserAccount[]
}

export interface SocialUser {
  id: number
  username: string
  accountType?: 'premium' | 'offline'
  readReceiptsEnabled?: boolean
  presenceMode?: PresenceMode
  customStatus?: string | null
}

export interface SocialSession {
  token: string
  user: SocialUser
  authType: 'premium' | 'offline'
  linkedUuid: string | null
  linkedDeviceId: string | null
}

export interface SocialAuthData {
  backendUrl: string
  deviceId: string
  session: SocialSession | null
}

export interface FriendPresence {
  status: 'online' | 'in_game' | 'offline'
  launcher_state: string | null
  current_instance: string | null
  mc_version: string | null
  loader: string | null
  server_address: string | null
  presence_mode: PresenceMode
  custom_status: string | null
  last_seen: string | null
}

export interface FriendItem {
  id: number
  username: string
  account_type?: 'premium' | 'offline'
  friends_since?: string | null
  presence: FriendPresence
}

export interface FriendRequestItem {
  id: number
  user_id: number
  username: string
  created_at: string
}

export interface BlockedUserItem {
  id: number
  username: string
  created_at: string
}

export interface SocialStats {
  onlineUsers: number
  launcherUsers?: number
  playingUsers?: number
}

export interface FriendAcceptedPayload {
  byUserId: number
  byUsername: string
}

export interface FriendConnectedPayload {
  userId: number
  username: string
  message: string
}

export interface FriendPresencePayload {
  userId: number
  username: string
  presence: Partial<FriendPresence> | null
}

export interface FriendRequestPayload {
  fromUserId: number
  fromUsername: string
}

export interface FriendRequestCancelledPayload {
  byUserId: number
  byUsername: string
  requestId: number
}

export interface FriendRemovedPayload {
  byUserId: number
  byUsername: string
}

export interface ActivityItem {
  id: string
  title: string
  createdAt: number
}

export interface InlineNotice {
  kind: 'success' | 'error' | 'info'
  message: string
}

export interface SocialPresenceContext {
  status: 'online' | 'in_game'
  launcherState: string
  instanceId?: string | null
  currentInstance: string | null
  mcVersion: string | null
  loader: string | null
  serverAddress: string | null
  lanPort?: number | null
}

export interface DirectMessageItem {
  id: number
  sender_id: number
  receiver_id: number
  content: string
  message_type?: 'text' | 'instance_share' | 'image'
  attachment_json?: string | null
  created_at: string
  read_at: string | null
}

export interface SharedInstanceManifest {
  name: string
  version: string
  loader: string
  loaderVersion?: string
  mods: Array<{ projectId: string; versionId?: string; fileName?: string }>
  unresolvedCount?: number
}

export interface ChatImageAttachment {
  dataUrl: string
  caption?: string
}

export interface PartyMemberItem {
  id: number
  username: string
  isLeader: boolean
  isOnline: boolean
  presence: FriendPresence
}

export interface PartySummary {
  id: number
  name: string
  leaderId: number
  createdAt: string
  members: PartyMemberItem[]
}

export interface PartyMessageItem {
  id: number
  party_id: number
  sender_id: number
  sender_username: string
  content: string
  message_type?: 'text' | 'instance_share' | 'image'
  attachment_json?: string | null
  created_at: string
}

export interface ChatMessageEventPayload {
  message: DirectMessageItem
  senderUsername: string
}

export interface ChatTypingEventPayload {
  fromUserId: number
  fromUsername: string
  isTyping: boolean
}

export interface ChatReadEventPayload {
  byUserId: number
  readAt?: string
}

export interface FriendInviteItem {
  id: string
  inviteType?: 'server' | 'p2p'
  fromUserId: number
  fromUsername: string
  serverAddress: string
  instanceName: string | null
  mcVersion: string | null
  loader: string | null
  createdAt: string
}

export interface LauncherInstanceSummary {
  id: string
  name: string
  version: string
  loader: string
  loaderVersion?: string
  playtime: number
  icon: string
}
