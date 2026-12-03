import { useEffect, useState } from 'react'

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

export default function ServersView(): React.JSX.Element {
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
        icon: prev[server.id]?.icon ?? null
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
          icon: null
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
    <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-y-auto pb-8 pr-1">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="mb-1 text-2xl font-bold text-[var(--app-text)]">Servidores Favoritos</h2>
          <p className="text-sm text-[var(--app-muted)]">
            Consulta el estado en vivo y entra directo a tus servidores en 1 clic (Quick Join)
          </p>
        </div>

        <button
          type="button"
          disabled={isRefreshingAll || servers.length === 0}
          onClick={() => void pingAllServers(servers)}
          className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] px-4 py-2 text-xs font-semibold text-[var(--app-text)] transition-all hover:border-[var(--app-accent)] hover:bg-[var(--app-surface-2)] disabled:opacity-50"
        >
          {isRefreshingAll ? 'Consultando estado...' : 'Actualizar estado'}
        </button>
      </div>

      {notice && (
        <div
          className={`mb-4 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            notice.kind === 'success'
              ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-100'
              : 'border-red-400/30 bg-red-500/15 text-red-100'
          }`}
        >
          {notice.message}
        </div>
      )}

      {/* Formulario agregar servidor */}
      <form
        onSubmit={(e) => void handleAddServer(e)}
        className="mb-6 grid gap-3 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4 sm:grid-cols-[1fr_1.2fr_1fr_auto]"
      >
        <input
          type="text"
          value={newName}
          maxLength={50}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nombre (ej. Hypixel)"
          className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none focus:border-[var(--app-accent)]"
        />
        <input
          type="text"
          value={newAddress}
          maxLength={120}
          onChange={(e) => setNewAddress(e.target.value)}
          placeholder="IP / Dominio (ej. mc.hypixel.net)"
          className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3.5 py-2 font-mono text-xs text-[var(--app-text)] placeholder:text-[var(--app-subtle)] outline-none focus:border-[var(--app-accent)]"
        />
        <select
          value={selectedInstanceId}
          onChange={(e) => setSelectedInstanceId(e.target.value)}
          className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
        >
          {instances.length === 0 ? (
            <option value="">Sin instancias</option>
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
          className="rounded-xl bg-[var(--app-accent)] px-4 py-2 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_10px_24px_var(--app-glow)] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
        >
          + Agregar
        </button>
      </form>

      {servers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface)]/60 py-16 text-center">
          <span className="mb-3 text-5xl">🌐</span>
          <h3 className="text-base font-semibold text-[var(--app-text)]">Aún no tienes servidores favoritos</h3>
          <p className="mt-1 max-w-md text-xs text-[var(--app-muted)]">
            Agrega tus servidores de Minecraft favoritos arriba para ver cuántos jugadores hay conectados y entrar directo en 1 clic.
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
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4 transition-all hover:border-[color:var(--app-accent)]"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault()
                      void handleSaveEdit(server.id)
                    }}
                    className="space-y-3"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--app-subtle)]">
                      Editar servidor
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editServerName}
                        maxLength={50}
                        onChange={(e) => setEditServerName(e.target.value)}
                        placeholder="Nombre del servidor"
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      />
                      <input
                        type="text"
                        value={editServerAddress}
                        maxLength={120}
                        onChange={(e) => setEditServerAddress(e.target.value)}
                        placeholder="IP / Dominio"
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-2 font-mono text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingServerId(null)}
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-3 py-1.5 text-xs font-medium text-[var(--app-muted)] hover:text-[var(--app-text)]"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={!editServerName.trim() || !editServerAddress.trim()}
                        className="rounded-xl bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] disabled:opacity-50"
                      >
                        Guardar
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]">
                        {ping?.icon ? (
                          <img src={ping.icon} alt={server.name} className="h-full w-full object-cover" />
                        ) : (
                          <span className="text-xl">🌐</span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-[var(--app-text)]">{server.name}</h3>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                              ping?.loading
                                ? 'border-[color:var(--app-border)] bg-[var(--app-surface-2)] text-[var(--app-muted)]'
                                : ping?.online
                                  ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                                  : 'border-red-400/25 bg-red-500/10 text-red-200'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                ping?.loading ? 'bg-amber-400 animate-pulse' : ping?.online ? 'bg-emerald-400' : 'bg-red-400'
                              }`}
                            />
                            {ping?.loading
                              ? 'Ping...'
                              : ping?.online
                                ? `${ping.playersOnline}/${ping.playersMax}${typeof ping.latencyMs === 'number' ? ` · ${ping.latencyMs} ms` : ''}`
                                : 'Offline'}
                          </span>
                        </div>

                        <p className="mt-0.5 truncate font-mono text-xs text-[var(--app-subtle)]">{server.address}</p>
                        {ping?.motd && (
                          <p className="mt-1.5 line-clamp-2 text-[11px] leading-4 text-[var(--app-muted)]">{ping.motd}</p>
                        )}
                        {ping?.version && (
                          <p className="mt-1 text-[10px] text-[var(--app-subtle)]">Versión: {ping.version}</p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--app-border-soft)] pt-3">
                      <select
                        value={currentInstId}
                        onChange={(e) => void handleUpdatePreferredInstance(server.id, e.target.value)}
                        className="min-w-0 flex-1 rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-2.5 py-1.5 text-xs text-[var(--app-text)] outline-none focus:border-[var(--app-accent)]"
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
                        className="rounded-xl bg-[var(--app-accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--app-accent-contrast)] shadow-[0_8px_20px_var(--app-glow)] transition-transform hover:-translate-y-0.5 disabled:opacity-50"
                      >
                        Entrar directo
                      </button>

                      <button
                        type="button"
                        onClick={() => handleStartEdit(server)}
                        className="rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-2)] px-2.5 py-1.5 text-xs text-[var(--app-muted)] transition-colors hover:border-[var(--app-accent)] hover:text-[var(--app-text)]"
                        title="Editar nombre o IP"
                      >
                        ✎
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDeleteServer(server.id)}
                        className="rounded-xl border border-red-400/20 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-200 hover:bg-red-500/20"
                        title="Eliminar servidor"
                      >
                        ✕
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
