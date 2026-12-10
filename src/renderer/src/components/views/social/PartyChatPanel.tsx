import { useEffect, useRef, useState } from 'react'
import type {
  FriendItem,
  LauncherInstanceSummary,
  PartyMessageItem,
  PartySummary,
  SharedInstanceManifest
} from '../../../social/types'
import { formatRelativeTime } from '../../../social/utils'
import { MinecraftHeadAvatar } from './MinecraftHeadAvatar'
import { RichMessageBody } from './RichMessageBody'
import { useI18n } from '../../../i18n'

interface PartyChatPanelProps {
  party: PartySummary
  currentUserId: number
  friends: FriendItem[]
  instances: LauncherInstanceSummary[]
  messages: PartyMessageItem[]
  isLoading: boolean
  isSending: boolean
  canInviteGame: boolean
  inviteGameLabel: string
  onBack: () => void
  onSendMessage: (content: string) => Promise<void>
  onShareInstance: (instanceId: string) => Promise<void>
  onInstallSharedInstance: (manifest: SharedInstanceManifest) => Promise<void>
  onAddMember: (friendId: number) => Promise<void>
  onLeaveParty: () => Promise<void>
  onInviteAllParty: () => Promise<void>
}

export function PartyChatPanel({
  party,
  currentUserId,
  friends,
  instances,
  messages,
  isLoading,
  isSending,
  canInviteGame,
  inviteGameLabel,
  onBack,
  onSendMessage,
  onShareInstance,
  onInstallSharedInstance,
  onAddMember,
  onLeaveParty,
  onInviteAllParty
}: PartyChatPanelProps): React.JSX.Element {
  const { tr } = useI18n()
  const [draft, setDraft] = useState('')
  const [showAddFriend, setShowAddFriend] = useState(false)
  const [showShareInstance, setShowShareInstance] = useState(false)
  const [isInvitingAll, setIsInvitingAll] = useState(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  const memberIds = new Set(party.members.map((m) => m.id))
  const addableFriends = friends.filter((f) => !memberIds.has(f.id))

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, party.id])

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || isSending) return
    setDraft('')
    await onSendMessage(trimmed)
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-3 space-y-2.5 rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] p-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-xs font-semibold text-[var(--app-text)] transition-colors hover:border-[color:var(--app-accent)]"
          >
            ←
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[var(--app-text)]">{party.name}</p>
            <p className="text-[11px] text-[var(--app-muted)]">
              {party.members.length}{' '}
              {party.members.length === 1 ? tr('miembro', 'member') : tr('miembros', 'members')} ·{' '}
              {party.members.filter((m) => m.isOnline).length} {tr('conectados', 'online')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void onLeaveParty()}
            className="rounded-xl border border-red-400/25 bg-red-500/10 px-2.5 py-1 text-[10px] font-semibold text-red-200 hover:bg-red-500/20"
          >
            {tr('Salir', 'Leave')}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {party.members.map((member) => (
            <span
              key={member.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-text)]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${member.isOnline ? 'bg-emerald-400' : 'bg-zinc-500'}`}
              />
              {member.username}
              {member.isLeader && <span className="text-amber-300">★</span>}
            </span>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {canInviteGame && (
            <button
              type="button"
              disabled={isInvitingAll}
              onClick={async () => {
                setIsInvitingAll(true)
                try {
                  await onInviteAllParty()
                } finally {
                  setIsInvitingAll(false)
                }
              }}
              className="flex-1 rounded-xl border border-violet-300/30 bg-violet-500/20 px-3 py-1.5 text-[11px] font-semibold text-violet-100 transition-all hover:brightness-110 disabled:opacity-60"
            >
              {isInvitingAll
                ? tr('Invitando...', 'Inviting...')
                : `${inviteGameLabel} (${tr('toda la party', 'entire party')})`}
            </button>
          )}
          {addableFriends.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAddFriend((prev) => !prev)}
              className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3 py-1.5 text-[11px] font-semibold text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
            >
              {tr('+ Agregar amigo', '+ Add friend')}
            </button>
          )}
        </div>

        {showAddFriend && addableFriends.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-t border-[color:var(--app-border-soft)] pt-2">
            {addableFriends.map((friend) => (
              <button
                key={friend.id}
                type="button"
                onClick={async () => {
                  await onAddMember(friend.id)
                  setShowAddFriend(false)
                }}
                className="rounded-lg border border-[color:var(--app-border-soft)] bg-black/20 px-2.5 py-1 text-[11px] text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
              >
                + {friend.username}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="custom-scrollbar flex-1 space-y-2 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-4 py-4 text-xs text-[var(--app-muted)]">
            {tr('Cargando mensajes de la party...', 'Loading party messages...')}
          </div>
        ) : messages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-4 py-5 text-xs leading-5 text-[var(--app-muted)]">
            {tr(
              'Aún no hay mensajes en esta party. ¡Saluda al grupo abajo!',
              'No messages in this party yet. Say hi to the group below!'
            )}
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.sender_id === currentUserId
            return (
              <div key={msg.id} className={`flex gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                {!isMine && <MinecraftHeadAvatar username={msg.sender_username} size="h-7 w-7" textSize="text-[10px]" />}
                <div
                  className={`max-w-[82%] rounded-2xl px-3 py-2 text-xs leading-5 ${
                    isMine
                      ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)]'
                      : 'border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-text)]'
                  }`}
                >
                  {!isMine && (
                    <p className="mb-0.5 text-[10px] font-bold text-[var(--app-accent)]">{msg.sender_username}</p>
                  )}
                  <RichMessageBody
                    content={msg.content}
                    messageType={msg.message_type}
                    attachmentJson={msg.attachment_json}
                    isMine={isMine}
                    onInstallSharedInstance={onInstallSharedInstance}
                  />
                  <div
                    className={`mt-1 flex items-center justify-end text-[9px] ${
                      isMine ? 'text-[var(--app-accent-contrast)]/75' : 'text-[var(--app-subtle)]'
                    }`}
                  >
                    <span>{formatRelativeTime(msg.created_at)}</span>
                  </div>
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      {showShareInstance && (
        <div className="mt-2 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] p-2.5">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-muted)]">
              {tr('Compartir instancia en la party', 'Share instance in party')}
            </span>
            <button
              type="button"
              onClick={() => setShowShareInstance(false)}
              className="text-[10px] text-[var(--app-muted)] hover:text-[var(--app-text)]"
            >
              {tr('Cerrar', 'Close')}
            </button>
          </div>
          <div className="max-h-32 space-y-1 overflow-y-auto">
            {instances.map((inst) => (
              <button
                key={inst.id}
                type="button"
                disabled={isSending}
                onClick={async () => {
                  setShowShareInstance(false)
                  await onShareInstance(inst.id)
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[color:var(--app-border-soft)] bg-black/20 px-2.5 py-1.5 text-left text-xs text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
              >
                <span className="truncate font-medium">{inst.name}</span>
                <span className="ml-2 shrink-0 text-[10px] text-[var(--app-muted)]">
                  {inst.loader} {inst.version}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <form className="mt-3 flex gap-2" onSubmit={(event) => void handleSubmit(event)}>
        {instances.length > 0 && (
          <button
            type="button"
            title={tr('Compartir instancia / modpack', 'Share instance / modpack')}
            onClick={() => setShowShareInstance((prev) => !prev)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] text-sm text-[var(--app-text)] hover:border-[color:var(--app-accent)]"
          >
            📦
          </button>
        )}
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          maxLength={500}
          placeholder={tr(`Mensaje en ${party.name}...`, `Message in ${party.name}...`)}
          className="h-11 flex-1 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-3.5 text-sm text-[var(--app-text)] outline-none transition-all focus:border-[color:var(--app-accent)]"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          className="rounded-2xl border border-[color:var(--app-accent)] bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSending ? '...' : tr('Enviar', 'Send')}
        </button>
      </form>
    </div>
  )
}
