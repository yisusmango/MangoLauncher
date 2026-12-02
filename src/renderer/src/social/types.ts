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
  last_seen: string | null
}

export interface FriendItem {
  id: number
  username: string
  presence: FriendPresence
}

export interface FriendRequestItem {
  id: number
  user_id: number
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
  currentInstance: string | null
  mcVersion: string | null
  loader: string | null
  serverAddress: string | null
}

export interface DirectMessageItem {
  id: number
  sender_id: number
  receiver_id: number
  content: string
  created_at: string
  read_at: string | null
}

export interface ChatMessageEventPayload {
  message: DirectMessageItem
  senderUsername: string
}

export interface FriendInviteItem {
  id: string
  fromUserId: number
  fromUsername: string
  serverAddress: string
  instanceName: string | null
  mcVersion: string | null
  loader: string | null
  createdAt: string
}
