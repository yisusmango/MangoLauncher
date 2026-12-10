import { useEffect, useMemo, useState } from 'react'
import {
  BarChart3,
  Check,
  Clock,
  Copy,
  Flame,
  Gamepad2,
  Play,
  RefreshCw,
  Trophy
} from 'lucide-react'
import { getInstanceIconText, resolveInstanceIconSource } from '../../utils/instanceIcons'
import { useI18n } from '../../i18n'

interface PlaytimeStatsData {
  totalSeconds: number
  sessionsCount: number
  lastPlayedAt: number | null
  currentStreakDays: number
  longestStreakDays: number
  last7Days: Array<{ date: string; label: string; seconds: number }>
  favoriteInstance: {
    id: string
    name: string
    icon: string
    version: string
    loader: string
    playtime: number
  } | null
  topInstances: Array<{
    id: string
    name: string
    icon: string
    version: string
    loader: string
    playtime: number
  }>
}

interface ActiveAccountSummary {
  type: 'microsoft' | 'offline' | 'premium'
  username: string
  uuid: string
}

function formatDuration(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0m'
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${Math.max(1, minutes)}m`
}

function formatHoursShort(totalSeconds: number): string {
  if (!totalSeconds || totalSeconds <= 0) return '0m'
  if (totalSeconds < 3600) return `${Math.max(1, Math.round(totalSeconds / 60))}m`
  return `${(totalSeconds / 3600).toFixed(1)}h`
}

export default function StatsView(): React.JSX.Element {
  const { tr } = useI18n()
  const [stats, setStats] = useState<PlaytimeStatsData | null>(null)
  const [account, setAccount] = useState<ActiveAccountSummary | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [copiedCard, setCopiedCard] = useState(false)

  const loadStats = async () => {
    setIsLoading(true)
    try {
      const [statsData, authData] = await Promise.all([
        window.api.getPlaytimeStats(),
        window.api.getAuthData().catch(() => null)
      ])
      setStats(statsData)
      if (authData?.selectedId && Array.isArray(authData.accounts)) {
        const active = authData.accounts.find((a: any) => a.uuid === authData.selectedId) || null
        setAccount(active)
      }
    } catch (err) {
      console.error('[StatsView] Error cargando estadísticas:', err)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadStats()
  }, [])

  const maxDaySeconds = useMemo(() => {
    if (!stats?.last7Days?.length) return 3600
    return Math.max(600, ...stats.last7Days.map((d) => d.seconds))
  }, [stats])

  const maxInstancePlaytime = useMemo(() => {
    if (!stats?.topInstances?.length) return 1
    return Math.max(1, ...stats.topInstances.map((i) => i.playtime))
  }, [stats])

  const avatarUrl = account
    ? `https://mc-heads.net/avatar/${account.type === 'microsoft' ? account.uuid : account.username}/64`
    : null

  const handleCopySummary = async () => {
    if (!stats) return
    const lines = [
      `🥭 ${tr('Perfil Mango Launcher', 'Mango Launcher Profile')} — ${account?.username || tr('Jugador', 'Player')}`,
      `⏱️ ${tr('Tiempo total', 'Total playtime')}: ${formatDuration(stats.totalSeconds)}`,
      `🔥 ${tr('Racha actual', 'Current streak')}: ${stats.currentStreakDays}d (${tr('récord', 'best')}: ${stats.longestStreakDays}d)`,
      `🎮 ${tr('Sesiones registradas', 'Sessions played')}: ${stats.sessionsCount}`,
      stats.favoriteInstance
        ? `⭐ ${tr('Instancia favorita', 'Favorite instance')}: ${stats.favoriteInstance.name} (${formatDuration(stats.favoriteInstance.playtime)})`
        : null
    ].filter(Boolean)

    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopiedCard(true)
      window.setTimeout(() => setCopiedCard(false), 2200)
    } catch {
      // Ignore clipboard failure
    }
  }

  if (isLoading && !stats) {
    return (
      <div className="flex flex-col gap-5 pb-8">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
            {tr('Estadísticas', 'Stats')}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr('Cargando tu historial de juego...', 'Loading your play history...')}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface)]"
            />
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[var(--app-text)]">
            {tr('Estadísticas', 'Stats')}
          </h2>
          <p className="mt-0.5 text-xs text-[var(--app-muted)]">
            {tr('Tu historial de juego, racha diaria y ranking de instancias', 'Your playtime history, daily streak, and instance ranking')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopySummary()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              copiedCard
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-[color:var(--app-border)] bg-[var(--app-surface)] text-[var(--app-text)] hover:border-[color:var(--app-accent)]'
            }`}
          >
            {copiedCard ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5 text-[var(--app-accent)]" />}
            {copiedCard ? tr('Resumen copiado', 'Summary copied') : tr('Copiar tarjeta', 'Copy card')}
          </button>

          <button
            type="button"
            onClick={() => void loadStats()}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-[color:var(--app-border)] bg-[var(--app-surface)] text-[var(--app-muted)] transition-colors hover:border-[color:var(--app-accent)] hover:text-[var(--app-text)]"
            title={tr('Actualizar estadísticas', 'Refresh stats')}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <section className="relative overflow-hidden rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
        <div
          className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full opacity-35 blur-3xl"
          style={{ background: 'var(--app-accent)' }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={account?.username || tr('Jugador', 'Player')}
                className="h-14 w-14 rounded-2xl border border-[color:var(--app-accent)]/40 bg-[var(--app-surface-3)] shadow-md [image-rendering:pixelated]"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--app-accent-soft)] text-2xl">
                🥭
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-[var(--app-text)]">
                  {account?.username || tr('Jugador de Mango', 'Mango Player')}
                </h3>
                {account && (
                  <span className="rounded-md border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--app-muted)]">
                    {account.type === 'microsoft' ? 'Premium' : 'Offline'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--app-muted)]">
                {stats?.favoriteInstance
                  ? `${tr('Instancia favorita:', 'Favorite instance:')} ${stats.favoriteInstance.name} (${stats.favoriteInstance.version} · ${stats.favoriteInstance.loader})`
                  : tr('Abre una instancia para empezar a registrar tus estadísticas', 'Launch an instance to start tracking your stats')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2 text-center">
              <div className="flex items-center justify-center gap-1 text-amber-400">
                <Flame className="h-4 w-4" />
                <span className="text-base font-bold tabular-nums">{stats?.currentStreakDays ?? 0}</span>
              </div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300/80">
                {tr('Racha (días)', 'Streak (days)')}
              </p>
            </div>

            <div className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)] px-3.5 py-2 text-center">
              <div className="text-base font-bold tabular-nums text-[var(--app-text)]">
                {formatDuration(stats?.totalSeconds ?? 0)}
              </div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--app-subtle)]">
                {tr('Total jugado', 'Total played')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--app-muted)]">
            <Clock className="h-4 w-4 text-[var(--app-accent)]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              {tr('Tiempo total', 'Total time')}
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-[var(--app-text)]">
            {formatDuration(stats?.totalSeconds ?? 0)}
          </p>
        </div>

        <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--app-muted)]">
            <Flame className="h-4 w-4 text-amber-400" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              {tr('Mejor racha', 'Best streak')}
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-[var(--app-text)]">
            {stats?.longestStreakDays ?? 0}{' '}
            <span className="text-xs font-medium text-[var(--app-muted)]">{tr('días', 'days')}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--app-muted)]">
            <Gamepad2 className="h-4 w-4 text-sky-400" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              {tr('Sesiones', 'Sessions')}
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-[var(--app-text)]">
            {stats?.sessionsCount ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-4">
          <div className="flex items-center gap-2 text-[var(--app-muted)]">
            <Trophy className="h-4 w-4 text-emerald-400" />
            <span className="text-[11px] font-semibold uppercase tracking-wider">
              {tr('Favorita', 'Favorite')}
            </span>
          </div>
          <p className="mt-2 truncate text-base font-bold text-[var(--app-text)]">
            {stats?.favoriteInstance?.name || '—'}
          </p>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-[var(--app-accent)]" />
              <h3 className="text-sm font-bold text-[var(--app-text)]">
                {tr('Últimos 7 días', 'Last 7 days')}
              </h3>
            </div>
            <span className="text-[11px] text-[var(--app-subtle)]">
              {tr('Semana:', 'Week:')}{' '}
              <strong className="tabular-nums text-[var(--app-text)]">
                {formatDuration((stats?.last7Days ?? []).reduce((sum, d) => sum + d.seconds, 0))}
              </strong>
            </span>
          </div>

          <div className="flex h-44 items-end justify-between gap-2.5 pt-4">
            {(stats?.last7Days ?? []).map((day, idx) => {
              const heightPct = day.seconds > 0 ? Math.max(10, Math.round((day.seconds / maxDaySeconds) * 100)) : 4
              const isToday = idx === (stats?.last7Days.length ?? 0) - 1
              return (
                <div key={day.date} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] font-semibold tabular-nums text-[var(--app-subtle)] opacity-0 transition-opacity group-hover:opacity-100">
                    {formatHoursShort(day.seconds)}
                  </span>
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className={`w-full rounded-t-xl transition-all duration-300 ${
                        day.seconds > 0
                          ? isToday
                            ? 'bg-[var(--app-accent)] shadow-[0_0_16px_var(--app-glow)]'
                            : 'bg-[var(--app-accent)]/60 group-hover:bg-[var(--app-accent)]'
                          : 'bg-[var(--app-surface-3)]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                      title={`${day.label} (${day.date}): ${formatDuration(day.seconds)}`}
                    />
                  </div>
                  <span
                    className={`text-[11px] font-semibold ${
                      isToday ? 'text-[var(--app-accent)]' : 'text-[var(--app-muted)]'
                    }`}
                  >
                    {isToday ? tr('Hoy', 'Today') : day.label}
                  </span>
                </div>
              )
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-[color:var(--app-border)] bg-[var(--app-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-bold text-[var(--app-text)]">
              {tr('Ranking de Instancias', 'Instance Ranking')}
            </h3>
            <span className="text-[11px] text-[var(--app-subtle)]">
              {stats?.topInstances.length ?? 0} {tr('perfiles', 'profiles')}
            </span>
          </div>

          {!stats?.topInstances.length ? (
            <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--app-border-soft)] text-center">
              <p className="text-xs text-[var(--app-muted)]">
                {tr('Aún no tienes instancias creadas.', 'No instances created yet.')}
              </p>
            </div>
          ) : (
            <div className="custom-scrollbar max-h-52 space-y-3 overflow-y-auto pr-1">
              {stats.topInstances.map((inst) => {
                const pct =
                  inst.playtime > 0
                    ? Math.max(6, Math.round((inst.playtime / maxInstancePlaytime) * 100))
                    : 0
                const iconSrc = resolveInstanceIconSource(inst.icon)
                const iconEmoji = getInstanceIconText(inst.icon)
                return (
                  <div
                    key={inst.id}
                    className="rounded-xl border border-[color:var(--app-border-soft)] bg-[var(--app-surface-2)]/60 p-3"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[color:var(--app-border-soft)] bg-[var(--app-surface-3)] p-1">
                          {iconSrc ? (
                            <img src={iconSrc} alt={inst.name} className="h-full w-full object-contain" />
                          ) : (
                            <span className="text-base leading-none">{iconEmoji || '📦'}</span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-[var(--app-text)]">{inst.name}</p>
                          <p className="text-[10px] text-[var(--app-subtle)]">
                            {inst.version} · {inst.loader}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-bold tabular-nums text-[var(--app-text)]">
                          {formatDuration(inst.playtime)}
                        </span>
                        <button
                          type="button"
                          onClick={() => window.api.launchInstance(inst)}
                          className="flex h-6 w-6 items-center justify-center rounded-lg bg-[var(--app-accent-soft)] text-[var(--app-accent)] transition-colors hover:bg-[var(--app-accent)] hover:text-[var(--app-accent-contrast)]"
                          title={`${tr('Jugar', 'Play')} ${inst.name}`}
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--app-surface-3)]">
                      <div
                        className="h-full rounded-full bg-[var(--app-accent)] transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
