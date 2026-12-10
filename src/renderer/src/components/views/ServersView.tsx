import { useEffect, useState } from 'react'
import { Globe, Pencil, Play, Plus, RefreshCw, Trash2, Users, Wifi, X } from 'lucide-react'
import { useI18n } from '../../i18n'

interface FavoriteServer {
  id: string
  name: string
  address: string
  preferredInstanceId?: string
}

interface ServerPingState {
  loading: boolean
  online: boolean
  playersOnline: number
  playersMax: number
  motd: string
  version: string
  icon?: string | null
  latencyMs?: number | null
}

interface MinecraftInstanceSummary {
  id: string
  name: string
  version: string
  loader: string
  loaderVersion?: string
  playtime: number
  icon: string
  pinned?: boolean
  javaMinMemory?: string | null
  javaMaxMemory?: string | null
}

function getLatencyBadgeClasses(latencyMs?: number | null): string {
  if (typeof latencyMs !== 'number') {
    return 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)]'
  }
  if (latencyMs < 80) {
    return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
  }
  if (latencyMs < 160) {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-400'
  }
  return 'border-red-500/30 bg-red-500/10 text-red-400'
}

export default function ServersView(): React.JSX.Element {
  const { tr } = useI18n()
  const [servers, setServers] = useState<FavoriteServer[]>([])
  const [instances, setInstances] = useState<MinecraftInstanceSummary[]>([])
  const [pings, setPings] = useState<Record<string, ServerPingState>>({})
  const [selectedInstanceId, setSelectedInstanceId] = useState<string>('')
  const [newName, setNewName] = useState<string>('')
  const [newAddress, setNewAddress] = useState<string>('')
  const [editingServerId, setEditingServerId] = useState<string | null>(null)
  const [editServerName, setEditServerName] = useState<string>('')
  const [editServerAddress, setEditServerAddress] = useState<string>('')
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; message: string } | null>(null)
  const [isRefreshingAll, setIsRefreshingAll] = useState<boolean>(false)

  const showNotice = (kind: 'success' | 'error', message: string) => {
    setNotice({ kind, message })
    window.setTimeout(() => {
      setNotice((current) => (current?.message === message ? null : current))
    }, 4500)
  }

  const pingServer = async (server: FavoriteServer) => {
    setPings((prev) => ({
      ...prev,
      [server.id]: {
        loading: true,
        online: prev[server.id]?.online ?? false,
        playersOnline: prev[server.id]?.playersOnline ?? 0,
        playersMax: prev[server.id]?.playersMax ?? 0,
        motd: prev[server.id]?.motd ?? '',
        version: prev[server.id]?.version ?? '',
        icon: prev[server.id]?.icon ?? null,
        latencyMs: prev[server.id]?.latencyMs ?? null
      }
    }))

    try {
      const res = await window.api.pingMinecraftServer(server.address)
      setPings((prev) => ({
        ...prev,
        [server.id]: {
          loading: false,
          online: res.online,
          playersOnline: res.playersOnline,
          playersMax: res.playersMax,
          motd: res.motd,
          version: res.version,
          icon: res.icon ?? null,
          latencyMs: res.latencyMs ?? null
        }
      }))
    } catch {
      setPings((prev) => ({
        ...prev,
        [server.id]: {
          loading: false,
          online: false,
          playersOnline: 0,
          playersMax: 0,
          motd: '',
          version: '',
          icon: null,
          latencyMs: null
        }
      }))
    }
  }

  const pingAllServers = async (list: FavoriteServer[]) => {
    setIsRefreshingAll(true)
    await Promise.all(list.map((srv) => pingServer(srv)))
    setIsRefreshingAll(false)
  }

  useEffect(() => {
    const init = async () => {
      const [loadedServers, loadedInstances] = await Promise.all([
        window.api.getFavoriteServers().catch(() => []),
        window.api.getInstances().catch(() => [])
      ])
      setServers(loadedServers)
      setInstances(loadedInstances)
      if (loadedInstances.length > 0) {
        const preferred = loadedInstances.find((i) => i.pinned) || loadedInstances[0]
        setSelectedInstanceId(preferred.id)
      }
      if (loadedServers.length > 0) {
        void pingAllServers(loadedServers)
      }
    }
    void init()
  }, [])

  const handleAddServer = async (event: React.FormEvent) => {
    event.preventDefault()
    const name = newName.trim()
    const address = newAddress.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    if (!name || !address) return

    const newItem: FavoriteServer = {
      id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      address,
      preferredInstanceId: selectedInstanceId || undefined
    }
    const updated = await window.api.saveFavoriteServers([newItem, ...servers])
    setServers(updated)
    setNewName('')
    setNewAddress('')
    showNotice('success', `Servidor "${name}" agregado a tus favoritos.`)
    void pingServer(newItem)
  }

  const handleDeleteServer = async (id: string) => {
    if (editingServerId === id) {
      setEditingServerId(null)
    }
    const updated = await window.api.saveFavoriteServers(servers.filter((s) => s.id !== id))
    setServers(updated)
  }

  const handleStartEdit = (server: FavoriteServer) => {
    setEditingServerId(server.id)
    setEditServerName(server.name)
    setEditServerAddress(server.address)
  }

  const handleSaveEdit = async (serverId: string) => {
    const cleanName = editServerName.trim()
    const cleanAddr = editServerAddress.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
    if (!cleanName || !cleanAddr) return

    const nextList = servers.map((s) =>
      s.id === serverId ? { ...s, name: cleanName, address: cleanAddr } : s
    )
    const updated = await window.api.saveFavoriteServers(nextList)
    setServers(updated)
    setEditingServerId(null)
    const edited = updated.find((s) => s.id === serverId)
    if (edited) {
      showNotice('success', `Servidor "${edited.name}" actualizado.`)
      void pingServer(edited)
    }
  }

  const handleUpdatePreferredInstance = async (serverId: string, instanceId: string) => {
    const updated = await window.api.saveFavoriteServers(
      servers.map((s) => (s.id === serverId ? { ...s, preferredInstanceId: instanceId || undefined } : s))
    )
    setServers(updated)
  }

  const handleQuickJoin = (server: FavoriteServer) => {
    const targetId = server.preferredInstanceId || selectedInstanceId
    const targetInstance = instances.find((i) => i.id === targetId) || instances[0]
    if (!targetInstance) {
      showNotice('error', 'Primero crea una instancia en la pestaña Instancias para poder entrar.')
      return
    }
    window.api.launchInstance({
      ...targetInstance,
      quickPlayServer: server.address
    })
    showNotice('success', `Lanzando "${targetInstance.name}" directo a ${server.name} (${server.address})...`)
  }

  return (
    <div className="flex h-full w-full flex-col pb-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
              {tr('Servidores', 'Servers')}
            </h2>
            <span className="rounded-full border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--app-muted)]">
              {servers.length}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr(
              'Ping en tiempo real y entrada directa en 1 clic (Quick Join)',
              'Real-time ping and 1-click direct server join (Quick Join)'
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshingAll || servers.length === 0}
          onClick={() => void pingAllServers(servers)}
          className="inline-flex items-center gap-2 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--app-text)] transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-2)] disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 text-[var(--app-accent)] ${isRefreshingAll ? 'animate-spin' : ''}`} />
          {isRefreshingAll ? tr('Actualizando...', 'Refreshing...') : tr('Actualizar estado', 'Refresh status')}
        </button>
      </div>

      {notice && (
        <div
          className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'success'
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : 'border-red-500/30 bg-red-500/15 text-red-300'
          }`}
        >
          <span>{notice.message}</span>
          <button type="button" onClick={() => setNotice(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => void handleAddServer(e)}
        className="mb-6 grid gap-2.5 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-3.5 sm:grid-cols-[1fr_1.3fr_1fr_auto]"
      >
        <input
          type="text"
          value={newName}
          maxLength={50}
          onChange={(e) => setNewName(e.target.value)}
          placeholder={tr('Nombre (ej. Hypixel)', 'Name (e.g. Hypixel)')}
          className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
        />
        <input
          type="text"
          value={newAddress}
          maxLength={120}
          onChange={(e) => setNewAddress(e.target.value)}
          placeholder={tr('IP o Dominio (ej. mc.hypixel.net)', 'IP or Domain (e.g. mc.hypixel.net)')}
          className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2 font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none transition-colors focus:border-[var(--app-accent)]"
        />
        <select
          value={selectedInstanceId}
          onChange={(e) => setSelectedInstanceId(e.target.value)}
          className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3 py-2 text-xs text-[var(--app-text)] outline-none transition-colors focus:border-[var(--app-accent)]"
        >
          {instances.length === 0 ? (
            <option value="">{tr('Sin instancias', 'No instances')}</option>
          ) : (
            instances.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.name} ({inst.version})
              </option>
            ))
          )}
        </select>
        <button
          type="submit"
          disabled={!newName.trim() || !newAddress.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_20px_var(--app-glow)] transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          {tr('Agregar', 'Add')}
        </button>
      </form>

      {servers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/70 px-6 py-20 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-[var(--app-accent)]">
            <Globe className="h-7 w-7" />
          </div>
          <h3 className="text-base font-semibold text-[var(--app-text)]">
            {tr('Aún no tienes servidores guardados', 'No saved servers yet')}
          </h3>
          <p className="mt-1 max-w-md text-xs text-[var(--app-muted)]">
            {tr(
              'Agrega tus servidores de Minecraft favoritos arriba para consultar jugadores en vivo, latencia y entrar directo en 1 clic.',
              'Add your favorite Minecraft servers above to check live players, ping, and join in 1 click.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {servers.map((server) => {
            const ping = pings[server.id]
            const currentInstId = server.preferredInstanceId || selectedInstanceId
            const isEditing = editingServerId === server.id

            return (
              <div
                key={server.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4 transition-all hover:border-[color:var(--app-accent)] hover:bg-[var(--app-surface-2)]/60"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void handleSaveEdit(server.id)
                    }}
                    className="space-y-3"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--app-accent)]">
                      {tr('Editar servidor', 'Edit server')}
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editServerName}
                        maxLength={50}
                        onChange={(e) => setEditServerName(e.target.value)}
                        placeholder={tr('Nombre del servidor', 'Server name')}
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      />
                      <input
                        type="text"
                        value={editServerAddress}
                        maxLength={120}
                        onChange={(e) => setEditServerAddress(e.target.value)}
                        placeholder={tr('IP / Dominio', 'IP / Domain')}
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 font-mono text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingServerId(null)}
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] hover:text-[var(--app-text)]"
                      >
                        {tr('Cancelar', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={!editServerName.trim() || !editServerAddress.trim()}
                        className="rounded-xl bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] disabled:opacity-50"
                      >
                        {tr('Guardar', 'Save')}
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)]">
                        {ping?.icon ? (
                          <img src={ping.icon} alt={server.name} className="h-full w-full object-cover" />
                        ) : (
                          <Globe className="h-5 w-5 text-[var(--app-subtle)]" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full ${
                                ping?.loading
                                  ? 'animate-pulse bg-amber-400'
                                  : ping?.online
                                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                                    : 'bg-red-400/80'
                              }`}
                            />
                            <h3 className="truncate text-sm font-bold text-[var(--app-text)]">{server.name}</h3>
                          </div>

                          <div className="flex items-center gap-1.5">
                            {ping?.online && (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--app-text)]">
                                <Users className="h-3 w-3 text-emerald-400" />
                                {ping.playersOnline.toLocaleString()}/{ping.playersMax.toLocaleString()}
                              </span>
                            )}

                            {ping?.loading ? (
                              <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-medium text-[var(--app-muted)]">
                                Ping...
                              </span>
                            ) : ping?.online && typeof ping.latencyMs === 'number' ? (
                              <span
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold tabular-nums ${getLatencyBadgeClasses(
                                  ping.latencyMs
                                )}`}
                              >
                                <Wifi className="h-3 w-3" />
                                {ping.latencyMs} ms
                              </span>
                            ) : !ping?.online ? (
                              <span className="rounded-md border border-red-500/25 bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-400">
                                Offline
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--app-subtle)]">
                          {server.address}
                        </p>

                        {ping?.motd && (
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-[var(--app-muted)]">
                            {ping.motd}
                          </p>
                        )}
                        {ping?.version && (
                          <p className="mt-1 text-[10px] text-[var(--app-subtle)]">
                            {tr('Versión:', 'Version:')} {ping.version}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--app-border-soft)] pt-3">
                      <select
                        value={currentInstId}
                        onChange={(e) => void handleUpdatePreferredInstance(server.id, e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2.5 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      >
                        {instances.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.name} ({inst.version})
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => handleQuickJoin(server)}
                        disabled={instances.length === 0}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-sm transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        {tr('Entrar', 'Join')}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(server)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
                        title={tr('Editar nombre o IP', 'Edit name or IP')}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteServer(server.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-xl border border-red-500/20 bg-red-500/10 text-red-400 transition-colors hover:bg-red-500/20"
                        title={tr('Eliminar servidor', 'Delete server')}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
