import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  LayoutGrid,
  Globe,
  Shirt,
  Image as ImageIcon,
  Settings,
  Users,
  Terminal,
  Clock,
  Lock,
  Plus,
  X,
  ArrowLeft,
  Gamepad2,
  Check,
  BarChart3
} from 'lucide-react'
import { useI18n } from '../../i18n'

interface SidebarItem {
  id: string
  label: string
  icon: React.ComponentType<{ className?: string }>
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

interface MinecraftInstance {
  id: string
  playtime: number
}

function formatPlaytimeMini(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds === 0) return '0m'
  const hours = Math.floor(totalSeconds / 3600)
  if (hours > 99) return '+99h'
  if (hours > 0) return `${hours}h`
  const minutes = Math.floor(totalSeconds / 60)
  return `${minutes}m`
}

function formatPlaytimeDetailed(totalSeconds: number, isEn: boolean): string {
  if (!totalSeconds || totalSeconds === 0) return isEn ? '0 minutes' : '0 minutos'
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)

  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 || parts.length === 0) parts.push(`${minutes}m`)
  return parts.join(' ')
}

function Sidebar({
  activeView,
  onNavigate,
  onToggleConsole,
  isConsoleOpen,
  isFriendsOpen,
  socialBadgeCount = 0
}: SidebarProps): React.JSX.Element {
  const { tr, isEn } = useI18n()
  const sidebarItems: SidebarItem[] = [
    { id: 'instances', label: tr('Instancias', 'Instances'), icon: LayoutGrid, tooltip: tr('Tus instancias de Minecraft', 'Your Minecraft instances') },
    { id: 'servers', label: tr('Servidores', 'Servers'), icon: Globe, tooltip: tr('Servidores favoritos (Quick Join)', 'Favorite servers (Quick Join)') },
    { id: 'skins', label: tr('Skins 3D', '3D Skins'), icon: Shirt, tooltip: tr('Gestor de Skins 3D y Capas', '3D Skins & Capes Manager') },
    { id: 'gallery', label: tr('Galería', 'Gallery'), icon: ImageIcon, tooltip: tr('Capturas de pantalla', 'Screenshots') },
    { id: 'stats', label: tr('Estadísticas', 'Stats'), icon: BarChart3, tooltip: tr('Tiempo jugado, racha y ranking', 'Playtime, streak & ranking') },
    { id: 'friends', label: tr('Amigos', 'Friends'), icon: Users, tooltip: tr('Mango Social y Parties', 'Mango Social & Parties') },
    { id: 'settings', label: tr('Ajustes', 'Settings'), icon: Settings, tooltip: tr('Configuración del launcher', 'Launcher settings') }
  ]
  const [authData, setAuthData] = useState<AuthData>({ selectedId: null, accounts: [] })
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [offlineName, setOfflineName] = useState('')
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [totalPlaytime, setTotalPlaytime] = useState<number>(0)

  const activeAccount = authData.accounts.find((a) => a.uuid === authData.selectedId)

  useEffect(() => {
    const fetchAuth = async () => {
      const data = await window.api.getAuthData()
      if (data) setAuthData(data)
    }
    void fetchAuth()
    const handleAuthChanged = () => void fetchAuth()
    window.addEventListener('mango-auth-changed', handleAuthChanged)
    return () => window.removeEventListener('mango-auth-changed', handleAuthChanged)
  }, [])

  useEffect(() => {
    const fetchPlaytime = async () => {
      try {
        const instances: MinecraftInstance[] = await window.api.getInstances()
        const total = instances.reduce((acc, curr) => acc + (curr.playtime || 0), 0)
        setTotalPlaytime(total)
      } catch (error) {
        console.error('Error fetching playtime:', error)
      }
    }

    void fetchPlaytime()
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
    const newData = await window.api.switchAccount(uuid)
    setAuthData(newData)
    emitLauncherAuthChanged()
  }

  const handleRemoveAccount = async (uuid: string) => {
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
    <aside className="relative z-40 flex w-[72px] shrink-0 flex-col items-center border-r border-[color:var(--app-border-soft)] bg-[var(--app-surface)] py-4">
      {/* Brand / Notas de version */}
      <button
        type="button"
        onClick={() => onNavigate('updates')}
        className={`group relative mb-3 flex h-11 w-11 items-center justify-center rounded-2xl text-xl transition-all duration-200 ${
          activeView === 'updates'
            ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_10px_28px_var(--app-glow)]'
            : 'border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] hover:border-[color:var(--app-accent)]/50 hover:bg-[var(--app-surface-3)]'
        }`}
      >
        <span>🥭</span>
        <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
          {tr('Notas de Versión', 'Release Notes')}
        </span>
      </button>

      <div className="mb-3 h-px w-8 bg-[var(--app-border-soft)]" />

      {/* Navegacion principal */}
      <nav className="flex flex-col items-center gap-1.5" aria-label={tr('Navegación principal', 'Main navigation')}>
        {sidebarItems.map((item) => {
          const Icon = item.icon
          const isActive = item.id === 'friends' ? isFriendsOpen : activeView === item.id

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-200 ${
                isActive
                  ? 'bg-[var(--app-accent)] text-[var(--app-accent-contrast)] shadow-[0_10px_24px_var(--app-glow)]'
                  : 'text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]'
              }`}
            >
              {isActive && (
                <span className="absolute -left-[14px] h-5 w-1 rounded-r-full bg-[var(--app-accent)]" />
              )}
              <Icon className="h-[19px] w-[19px]" />
              {item.id === 'friends' && socialBadgeCount > 0 && (
                <span className="absolute -right-1 -top-1 flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white shadow-[0_0_12px_rgba(244,63,94,0.65)]">
                  {socialBadgeCount > 99 ? '99+' : socialBadgeCount}
                </span>
              )}
              <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
                {item.label}
              </span>
            </button>
          )
        })}
      </nav>

      <div className="flex-1" />

      {/* Consola */}
      <button
        type="button"
        onClick={onToggleConsole}
        className={`group relative mb-2 flex h-10 w-10 items-center justify-center rounded-xl transition-all duration-200 ${
          isConsoleOpen
            ? 'border border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
            : 'text-[var(--app-subtle)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]'
        }`}
      >
        <Terminal className="h-[18px] w-[18px]" />
        <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
          {tr('Consola de Minecraft', 'Minecraft Console')}
        </span>
      </button>

      {/* Widget Playtime */}
      <div className="group relative mb-3 flex h-11 w-11 cursor-default flex-col items-center justify-center rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-subtle)] transition-colors hover:border-[color:var(--app-border)] hover:text-[var(--app-accent)]">
        <Clock className="mb-0.5 h-3.5 w-3.5" />
        <span className="text-[10px] font-bold leading-none tracking-tight">
          {formatPlaytimeMini(totalPlaytime)}
        </span>
        <span className="pointer-events-none absolute left-full z-50 ml-3 flex flex-col gap-0.5 whitespace-nowrap rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-3 py-2 opacity-0 shadow-xl backdrop-blur-md transition-opacity group-hover:opacity-100">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--app-accent)]">
            {tr('Tiempo total jugado', 'Total playtime')}
          </span>
          <span className="text-xs font-semibold text-[var(--app-text)]">
            {formatPlaytimeDetailed(totalPlaytime, isEn)}
          </span>
        </span>
      </div>

      {/* Avatar / Cuentas */}
      <button
        type="button"
        onClick={() => setIsModalOpen(true)}
        className={`group relative flex h-11 w-11 items-center justify-center rounded-2xl transition-all duration-200 ${
          activeAccount
            ? 'ring-2 ring-[var(--app-accent)] ring-offset-2 ring-offset-[var(--app-surface)]'
            : 'border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] text-[var(--app-muted)] hover:border-[var(--app-accent)] hover:text-[var(--app-text)]'
        }`}
      >
        {activeAccount ? (
          <img
            src={getAvatarUrl(activeAccount, 48)}
            alt={activeAccount.username}
            className="h-full w-full rounded-2xl bg-[var(--app-surface-3)] object-cover [image-rendering:pixelated]"
            onError={(e) => {
              ;(e.target as HTMLImageElement).src =
                'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" fill="%2327272a"/></svg>'
            }}
          />
        ) : (
          <Lock className="h-[18px] w-[18px]" />
        )}
        <span className="pointer-events-none absolute left-full z-50 ml-3 whitespace-nowrap rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface-overlay)] px-2.5 py-1.5 text-xs font-medium text-[var(--app-text)] opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100">
          {activeAccount ? activeAccount.username : tr('Iniciar sesión', 'Sign in')}
        </span>
      </button>

      {/* Modal de Cuentas 100% temático */}
      {isModalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
            onClick={handleCloseModal}
          >
            <div
              className="w-full max-w-sm rounded-3xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {authData.accounts.length > 0 && !showAddForm ? (
                <div>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[var(--app-subtle)]">
                        {tr('Perfiles', 'Profiles')}
                      </p>
                      <h3 className="mt-0.5 text-lg font-bold text-[var(--app-text)]">
                        {tr('Tus Cuentas', 'Your Accounts')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="rounded-xl p-1.5 text-[var(--app-muted)] transition-colors hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="custom-scrollbar mb-5 max-h-64 space-y-2.5 overflow-y-auto pr-1">
                    {authData.accounts.map((acc) => {
                      const isSelected = acc.uuid === authData.selectedId
                      return (
                        <div
                          key={acc.uuid}
                          className={`flex items-center justify-between rounded-2xl border p-3 transition-all ${
                            isSelected
                              ? 'border-[color:var(--app-accent)] bg-[var(--app-accent-soft)]'
                              : 'border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] hover:border-[color:var(--app-border)]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <img
                              src={getAvatarUrl(acc, 40)}
                              className="h-10 w-10 shrink-0 rounded-xl bg-[var(--app-surface-3)] [image-rendering:pixelated]"
                              alt={acc.username}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-[var(--app-text)]">
                                {acc.username}
                              </p>
                              <p className="text-[10px] font-medium uppercase tracking-wider text-[var(--app-subtle)]">
                                {acc.type === 'microsoft' ? 'Microsoft · Premium' : 'Offline'}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
                            {isSelected ? (
                              <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--app-accent)] px-2.5 py-1 text-[11px] font-semibold text-[var(--app-accent-contrast)]">
                                <Check className="h-3 w-3" /> {tr('Activa', 'Active')}
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleSwitchAccount(acc.uuid)}
                                className="rounded-lg border border-[color:var(--app-border)] bg-[var(--app-surface-3)] px-2.5 py-1 text-xs font-medium text-[var(--app-text)] transition-colors hover:border-[var(--app-accent)]"
                              >
                                {tr('Usar', 'Use')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleRemoveAccount(acc.uuid)}
                              className="rounded-lg border border-red-400/20 bg-red-500/10 p-1.5 text-red-300 transition-colors hover:bg-red-500/20"
                              title={tr('Eliminar cuenta', 'Remove account')}
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowAddForm(true)}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[color:var(--app-border)] bg-[var(--app-surface-2)] py-2.5 text-xs font-semibold text-[var(--app-muted)] transition-all hover:border-[var(--app-accent)] hover:text-[var(--app-accent)]"
                  >
                    <Plus className="h-4 w-4" />
                    {tr('Añadir otra cuenta', 'Add another account')}
                  </button>
                </div>
              ) : (
                <div>
                  <div className="mb-5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {authData.accounts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowAddForm(false)}
                          className="rounded-xl p-1.5 text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
                        >
                          <ArrowLeft className="h-4 w-4" />
                        </button>
                      )}
                      <h3 className="text-lg font-bold text-[var(--app-text)]">
                        {tr('Añadir Cuenta', 'Add Account')}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleCloseModal}
                      className="rounded-xl p-1.5 text-[var(--app-muted)] hover:bg-[var(--app-surface-2)] hover:text-[var(--app-text)]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleMicrosoftLogin()}
                    disabled={isLoggingIn}
                    className="mb-5 flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#00a4ef] px-4 py-3 text-sm font-semibold text-white shadow-lg transition-all hover:brightness-110 disabled:opacity-50"
                  >
                    <Gamepad2 className="h-4 w-4" />
                    {isLoggingIn
                      ? tr('Abriendo Xbox Live...', 'Opening Xbox Live...')
                      : tr('Iniciar sesión con Microsoft', 'Sign in with Microsoft')}
                  </button>

                  <div className="relative mb-5 flex items-center">
                    <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                    <span className="mx-3 shrink-0 text-[10px] font-semibold uppercase tracking-[0.2em] text-[var(--app-subtle)]">
                      {tr('O juega offline', 'Or play offline')}
                    </span>
                    <div className="flex-grow border-t border-[color:var(--app-border-soft)]" />
                  </div>

                  <form onSubmit={(e) => void handleOfflineLogin(e)} className="space-y-3">
                    <input
                      type="text"
                      value={offlineName}
                      onChange={(e) => setOfflineName(e.target.value)}
                      placeholder={tr('Nombre de usuario (Offline)', 'Username (Offline)')}
                      disabled={isLoggingIn}
                      className="mango-input w-full rounded-xl px-3.5 py-2.5 text-sm placeholder:text-[var(--app-subtle)]"
                    />
                    <button
                      type="submit"
                      disabled={isLoggingIn || !offlineName.trim()}
                      className="w-full rounded-xl bg-[var(--app-accent)] px-4 py-2.5 text-sm font-semibold text-[var(--app-accent-contrast)] shadow-[0_10px_24px_var(--app-glow)] transition-all hover:brightness-105 disabled:opacity-50"
                    >
                      {tr('Entrar Offline', 'Play Offline')}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </aside>
  )
}

export default Sidebar
