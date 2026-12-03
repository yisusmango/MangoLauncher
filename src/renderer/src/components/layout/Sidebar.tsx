import { useState, useEffect } from 'react'

interface SidebarItem {
  id: string
  label: string
  icon: string
  tooltip: string
}

interface SidebarProps {
  activeView: string
  onNavigate: (route: string) => void
  onToggleConsole: () => void 
  isConsoleOpen: boolean
  isFriendsOpen: boolean
  socialBadgeCount?: number
}

interface UserAccount {
  type: 'microsoft' | 'offline' | 'premium' 
  username: string
  uuid: string
  access_token?: string
  client_token?: string
  profile?: any
}

interface AuthData {
  selectedId: string | null
  accounts: UserAccount[]
}

function emitLauncherAuthChanged(): void {
  window.dispatchEvent(new CustomEvent('mango-auth-changed'))
}

// NUEVO: Interfaz para leer el playtime de las instancias
interface MinecraftInstance {
  id: string
  playtime: number
}

const sidebarItems: SidebarItem[] = [
  { id: 'friends', label: 'Amigos', icon: '🤝', tooltip: 'Presencia social y solicitudes' },
  { id: 'instances', label: 'Instancias', icon: '📦', tooltip: 'Gestionar instancias de juego' },
  { id: 'servers', label: 'Servidores', icon: '🌐', tooltip: 'Servidores favoritos (Quick Join)' },
  { id: 'skins', label: 'Skins 3D', icon: '👕', tooltip: 'Gestor de Skins 3D y Capas' },
  { id: 'gallery', label: 'Galería', icon: '📸', tooltip: 'Ver capturas de pantalla' },
  { id: 'settings', label: 'Ajustes', icon: '⚙️', tooltip: 'Ajustes de la aplicación' }
]

// HELPER: Formato ultra corto para el cuadrito (ej: 45m, 12h, +99h)
function formatPlaytimeMini(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds === 0) return '0m'
  const hours = Math.floor(totalSeconds / 3600)
  if (hours > 99) return '+99h'
  if (hours > 0) return `${hours}h`
  const minutes = Math.floor(totalSeconds / 60)
  return `${minutes}m`
}

// HELPER: Formato detallado para el Tooltip (ej: 12d 5h 30m)
function formatPlaytimeDetailed(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds === 0) return '0 minutos'
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)

  // SOLUCIÓN: Agregamos ": string[]" para definir el tipo explícitamente
  const parts: string[] = []
  
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`)
  
  return parts.join(' ')
}

function Sidebar({ activeView, onNavigate, onToggleConsole, isConsoleOpen, isFriendsOpen, socialBadgeCount = 0 }: SidebarProps): React.JSX.Element {
  const [authData, setAuthData] = useState<AuthData>({ selectedId: null, accounts: [] })
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [offlineName, setOfflineName] = useState('')
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  
  // NUEVO: Estado para almacenar la suma total de segundos jugados
  const [totalPlaytime, setTotalPlaytime] = useState<number>(0)

  const activeAccount = authData.accounts.find(a => a.uuid === authData.selectedId)

  // Efecto para Autenticación
  useEffect(() => {
    const fetchAuth = async () => {
      // @ts-ignore
      const data = await window.api.getAuthData()
      if (data) setAuthData(data)
    }
    fetchAuth()
  }, [])

  // NUEVO: Efecto para calcular el Playtime Total con actualización automática
  useEffect(() => {
    const fetchPlaytime = async () => {
      try {
        // @ts-ignore
        const instances: MinecraftInstance[] = await window.api.getInstances()
        const total = instances.reduce((acc, curr) => acc + (curr.playtime || 0), 0)
        setTotalPlaytime(total)
      } catch (error) {
        console.error('Error fetching playtime:', error)
      }
    }
    
    // Cargar al inicio
    fetchPlaytime()
    
    // Revisar cada 10 segundos para actualizar si acabas de cerrar un juego
    const interval = setInterval(fetchPlaytime, 10000)
    return () => clearInterval(interval)
  }, [])

  const handleCloseModal = () => {
    setIsModalOpen(false)
    setShowAddForm(false)
    setOfflineName('')
  }

  const handleMicrosoftLogin = async () => {
    setIsLoggingIn(true)
    try {
      // @ts-ignore
      const newData = await window.api.loginMicrosoft()
      if (newData) {
        setAuthData(newData)
        emitLauncherAuthChanged()
        setShowAddForm(false)
      } else {
        alert('Fallo al iniciar sesión. Inténtalo de nuevo.')
      }
    } catch (error) {
      console.error(error)
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleOfflineLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!offlineName.trim()) return
    
    setIsLoggingIn(true)
    try {
      // @ts-ignore
      const newData = await window.api.loginOffline(offlineName)
      setAuthData(newData)
      emitLauncherAuthChanged()
      setShowAddForm(false)
      setOfflineName('')
    } catch (error) {
      console.error(error)
    } finally {
      setIsLoggingIn(false)
    }
  }

  const handleSwitchAccount = async (uuid: string) => {
    // @ts-ignore
    const newData = await window.api.switchAccount(uuid)
    setAuthData(newData)
    emitLauncherAuthChanged()
  }

  const handleRemoveAccount = async (uuid: string) => {
    // @ts-ignore
    const newData = await window.api.removeAccount(uuid)
    setAuthData(newData)
    emitLauncherAuthChanged()
    if (newData.accounts.length === 0) setShowAddForm(true)
  }

  const getAvatarUrl = (account: UserAccount, size: number) => {
    const identifier = account.type === 'microsoft' ? account.uuid : account.username
    return `https://mc-heads.net/avatar/${identifier}/${size}`
  }

  return (
    <aside className="relative z-40 flex w-16 flex-col items-center gap-2 border-r border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] py-4">
      <button
        onClick={() => onNavigate('updates')}
        className={`group relative mb-2 flex h-12 w-12 items-center justify-center rounded-lg text-lg font-bold transition-all duration-200 ${
          activeView === 'updates'
            ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_16px_34px_var(--app-glow)]'
            : 'bg-[var(--app-surface-3)] text-[var(--app-accent)] hover:bg-[var(--app-surface)]'
        }`}
      >
        🥭
        <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-text)] opacity-0 transition-opacity group-hover:opacity-100">
          Notas de Versión
        </span>
      </button>

      <div className="my-2 h-px w-8 bg-[color:var(--app-border-soft)]"></div>

      {sidebarItems.map((item) => (
        (() => {
          const isActive = item.id === 'friends' ? isFriendsOpen : activeView === item.id

          return (
        <button
          key={item.id}
          onClick={() => onNavigate(item.id)}
          className={`group relative flex h-12 w-12 items-center justify-center rounded-lg transition-all duration-200 ${
            isActive
              ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_16px_34px_var(--app-glow)]'
              : 'bg-[var(--app-surface-3)] text-[var(--app-subtle)] hover:bg-[var(--app-surface)] hover:text-[var(--app-text)]'
          }`}
        >
          <span className="text-xl">{item.icon}</span>
          {item.id === 'friends' && socialBadgeCount > 0 && (
            <span className="absolute -right-1 -top-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white shadow-[0_0_12px_rgba(244,63,94,0.65)]">
              {socialBadgeCount > 99 ? '99+' : socialBadgeCount}
            </span>
          )}
          <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-text)] opacity-0 transition-opacity group-hover:opacity-100">
            {item.label}
          </span>
        </button>
          )
        })()
      ))}

      <div className="flex-1"></div>

      <button
        onClick={onToggleConsole}
        className={`group relative flex h-12 w-12 items-center justify-center rounded-lg transition-all duration-200 ${
          isConsoleOpen
            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/50'
            : 'bg-[var(--app-surface-3)] text-[var(--app-subtle)] hover:bg-[var(--app-surface)] hover:text-[var(--app-text)]'
        }`}
      >
        <span className="text-xl font-mono">{'>_'}</span>
        <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-text)] opacity-0 transition-opacity group-hover:opacity-100">
          Consola de Logs
        </span>
      </button>

      <div className="my-2 h-px w-8 bg-[color:var(--app-border-soft)]"></div>

      {/* --- NUEVO: WIDGET DE TIEMPO TOTAL --- */}
      <div className="group relative flex h-12 w-12 cursor-default flex-col items-center justify-center rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] text-[var(--app-subtle)] shadow-sm transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-accent)]">
        <span className="text-xs mb-0.5">⏱️</span>
        <span className="text-[10px] font-bold leading-none tracking-wider">
          {formatPlaytimeMini(totalPlaytime)}
        </span>
        
        {/* Tooltip detallado del Playtime */}
        <span className="pointer-events-none absolute left-full z-50 ml-2 flex flex-col gap-1 whitespace-nowrap rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] p-2 opacity-0 shadow-xl transition-opacity group-hover:opacity-100">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--app-accent)]">Tiempo de Juego Total</span>
          <span className="text-sm font-medium text-[var(--app-text)]">{formatPlaytimeDetailed(totalPlaytime)}</span>
        </span>
      </div>

      <div className="my-2 h-px w-8 bg-[color:var(--app-border-soft)]"></div>

      {/* WIDGET DE AVATAR */}
      <button
        onClick={() => setIsModalOpen(true)}
        className={`group relative flex h-12 w-12 items-center justify-center rounded-lg transition-all duration-200 ${
          activeAccount 
            ? 'ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface-2)]' 
            : 'bg-[var(--app-surface-3)] text-[var(--app-subtle)] hover:bg-[var(--app-surface)] hover:text-[var(--app-text)]'
        }`}
      >
        {activeAccount ? (
          <img 
            src={getAvatarUrl(activeAccount, 48)} 
            alt={activeAccount.username}
            className="h-full w-full rounded-lg bg-[var(--app-surface-3)] object-cover"
            onError={(e) => {
              (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="%2327272a"/></svg>'
            }}
          />
        ) : (
          <span className="text-xl">🔒</span>
        )}
        <span className="pointer-events-none absolute left-full z-50 ml-2 whitespace-nowrap rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface)] px-2 py-1 text-xs text-[var(--app-text)] opacity-0 transition-opacity group-hover:opacity-100">
          {activeAccount ? activeAccount.username : 'Iniciar Sesión'}
        </span>
      </button>

      {/* MODAL DE AUTENTICACIÓN */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50" onClick={handleCloseModal}>
          <div className="w-full max-w-sm rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            {authData.accounts.length > 0 && !showAddForm ? (
              <div>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-xl font-bold text-zinc-50">Tus Cuentas</h3>
                </div>
                <div className="space-y-3 mb-6 max-h-64 overflow-y-auto pr-1">
                  {authData.accounts.map((acc) => (
                    <div 
                      key={acc.uuid} 
                      className={`flex items-center justify-between p-3 rounded-lg border transition-colors ${
                        acc.uuid === authData.selectedId 
                          ? 'border-indigo-500 bg-indigo-500/10' 
                          : 'border-zinc-700 bg-zinc-800 hover:border-zinc-600'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <img src={getAvatarUrl(acc, 40)} className="w-10 h-10 rounded bg-zinc-900" alt="avatar" />
                        <div>
                          <p className="font-bold text-zinc-50 leading-tight">{acc.username}</p>
                          <p className="text-[10px] text-zinc-400 uppercase tracking-wider">{acc.type}</p>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        {acc.uuid !== authData.selectedId && (
                          <button onClick={() => handleSwitchAccount(acc.uuid)} className="px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-50 rounded text-xs font-medium transition-colors">Usar</button>
                        )}
                        <button onClick={() => handleRemoveAccount(acc.uuid)} className="px-2.5 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded text-xs transition-colors">✕</button>
                      </div>
                    </div>
                  ))}
                </div>
                <button onClick={() => setShowAddForm(true)} className="w-full py-2.5 border-2 border-dashed border-zinc-700 hover:border-indigo-500 text-zinc-400 hover:text-indigo-400 rounded-lg font-medium transition-colors text-sm">+ Añadir otra cuenta</button>
              </div>
            ) : (
              <div>
                <div className="flex items-center mb-6">
                  {authData.accounts.length > 0 && (
                    <button onClick={() => setShowAddForm(false)} className="text-zinc-400 hover:text-zinc-50 mr-3">←</button>
                  )}
                  <h3 className="text-xl font-bold text-zinc-50">Añadir Cuenta</h3>
                </div>
                <button onClick={handleMicrosoftLogin} disabled={isLoggingIn} className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-[#00a4ef] hover:bg-[#008bc8] text-white font-medium rounded transition-colors mb-6 disabled:opacity-50">
                  <span className="text-xl">🎮</span>
                  {isLoggingIn ? 'Abriendo Xbox...' : 'Login con Microsoft'}
                </button>
                <div className="relative flex items-center py-2 mb-6">
                  <div className="flex-grow border-t border-zinc-800"></div>
                  <span className="flex-shrink-0 mx-4 text-zinc-500 text-xs uppercase tracking-wider">O juega offline</span>
                  <div className="flex-grow border-t border-zinc-800"></div>
                </div>
                <form onSubmit={handleOfflineLogin}>
                  <input
                    type="text"
                    value={offlineName}
                    onChange={(e) => setOfflineName(e.target.value)}
                    placeholder="Nombre de Usuario (Offline)"
                    disabled={isLoggingIn}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded px-3 py-2.5 text-sm text-zinc-50 placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-colors mb-4"
                  />
                  <button type="submit" disabled={isLoggingIn || !offlineName.trim()} className="w-full px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-50 text-sm font-medium rounded transition-colors">Entrar Offline</button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}

export default Sidebar
