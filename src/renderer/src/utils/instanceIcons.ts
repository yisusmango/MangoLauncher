export interface PresetInstanceIcon {
  id: string
  label: string
  keywords: string[]
  src: string
}

export const DEFAULT_INSTANCE_ICON = 'preset:grass_block'

function svgToDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function makeSvg(content: string): string {
  return svgToDataUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">${content}</svg>`
  )
}

export const PRESET_INSTANCE_ICONS: PresetInstanceIcon[] = [
  {
    id: 'grass_block',
    label: 'Bloque de cesped',
    keywords: ['bloque', 'cesped', 'grass', 'tierra', 'minecraft'],
    src: makeSvg(`
      <rect x="20" y="26" width="88" height="76" rx="16" fill="#6b4a27"/>
      <rect x="20" y="26" width="88" height="30" rx="16" fill="#4ade80"/>
      <rect x="20" y="44" width="88" height="12" fill="#3bbf68"/>
      <rect x="34" y="58" width="12" height="12" fill="#8a6136"/>
      <rect x="52" y="66" width="14" height="16" fill="#7a542e"/>
      <rect x="74" y="58" width="18" height="14" fill="#8a6136"/>
      <rect x="28" y="28" width="18" height="8" rx="4" fill="#86efac" opacity="0.85"/>
    `)
  },
  {
    id: 'diamond_sword',
    label: 'Espada de diamante',
    keywords: ['espada', 'sword', 'diamante', 'weapon', 'arma'],
    src: makeSvg(`
      <g transform="rotate(-45 64 64)">
        <rect x="56" y="16" width="16" height="58" rx="6" fill="#34d399"/>
        <polygon points="64,8 78,24 50,24" fill="#6ee7b7"/>
        <rect x="44" y="70" width="40" height="10" rx="5" fill="#f59e0b"/>
        <rect x="58" y="80" width="12" height="28" rx="6" fill="#92400e"/>
        <rect x="54" y="92" width="20" height="10" rx="5" fill="#fcd34d"/>
      </g>
    `)
  },
  {
    id: 'pickaxe',
    label: 'Pico',
    keywords: ['pico', 'pickaxe', 'herramienta', 'minar', 'minecraft'],
    src: makeSvg(`
      <g transform="rotate(-32 64 64)">
        <rect x="58" y="36" width="12" height="62" rx="6" fill="#92400e"/>
        <path d="M28 42c10-12 28-18 54-18 6 0 10 1 16 3v16c-6-2-10-3-16-3-18 0-30 4-44 14L28 42Z" fill="#60a5fa"/>
        <rect x="50" y="90" width="28" height="10" rx="5" fill="#fde68a"/>
      </g>
    `)
  },
  {
    id: 'chest',
    label: 'Cofre',
    keywords: ['cofre', 'chest', 'almacen', 'storage', 'caja'],
    src: makeSvg(`
      <rect x="20" y="34" width="88" height="62" rx="16" fill="#8b5a2b"/>
      <rect x="20" y="34" width="88" height="20" rx="16" fill="#c08457"/>
      <rect x="58" y="52" width="12" height="24" rx="4" fill="#fcd34d"/>
      <rect x="48" y="56" width="32" height="12" rx="6" fill="#6b3f1f" opacity="0.55"/>
      <rect x="28" y="42" width="18" height="6" rx="3" fill="#fef3c7" opacity="0.7"/>
    `)
  },
  {
    id: 'creeper',
    label: 'Creeper',
    keywords: ['creeper', 'mob', 'explosion', 'verde', 'minecraft'],
    src: makeSvg(`
      <rect x="24" y="16" width="80" height="96" rx="18" fill="#4ade80"/>
      <rect x="40" y="34" width="14" height="14" rx="4" fill="#1f2937"/>
      <rect x="74" y="34" width="14" height="14" rx="4" fill="#1f2937"/>
      <rect x="54" y="50" width="20" height="18" rx="4" fill="#1f2937"/>
      <rect x="42" y="68" width="14" height="24" rx="4" fill="#1f2937"/>
      <rect x="72" y="68" width="14" height="24" rx="4" fill="#1f2937"/>
      <rect x="56" y="68" width="16" height="14" rx="4" fill="#1f2937"/>
    `)
  },
  {
    id: 'torch',
    label: 'Antorcha',
    keywords: ['antorcha', 'torch', 'luz', 'fuego'],
    src: makeSvg(`
      <g transform="rotate(18 64 64)">
        <rect x="56" y="34" width="16" height="56" rx="8" fill="#92400e"/>
        <rect x="52" y="22" width="24" height="18" rx="9" fill="#fbbf24"/>
        <circle cx="64" cy="18" r="12" fill="#fb923c" opacity="0.95"/>
        <circle cx="64" cy="12" r="6" fill="#fde68a"/>
      </g>
    `)
  },
  {
    id: 'diamond',
    label: 'Diamante',
    keywords: ['diamante', 'diamond', 'gema', 'azul'],
    src: makeSvg(`
      <polygon points="64,16 100,44 80,96 48,96 28,44" fill="#38bdf8"/>
      <polygon points="64,16 80,44 64,96 48,44" fill="#7dd3fc"/>
      <polygon points="28,44 48,44 64,96" fill="#0ea5e9"/>
      <polygon points="100,44 80,44 64,96" fill="#0284c7"/>
    `)
  },
  {
    id: 'redstone',
    label: 'Redstone',
    keywords: ['redstone', 'polvo', 'rojo', 'circuito'],
    src: makeSvg(`
      <circle cx="64" cy="64" r="34" fill="#ef4444"/>
      <circle cx="52" cy="50" r="9" fill="#fca5a5"/>
      <circle cx="78" cy="58" r="7" fill="#fecaca"/>
      <circle cx="60" cy="82" r="8" fill="#f87171"/>
      <circle cx="42" cy="68" r="6" fill="#fca5a5"/>
    `)
  }
]

export function resolvePresetInstanceIcon(icon: string | undefined): PresetInstanceIcon | null {
  if (!icon?.startsWith('preset:')) return null
  const presetId = icon.slice('preset:'.length)
  return PRESET_INSTANCE_ICONS.find((entry) => entry.id === presetId) ?? null
}

export function resolveInstanceIconSource(icon: string | undefined): string | null {
  if (!icon) {
    return PRESET_INSTANCE_ICONS[0]?.src ?? null
  }

  const preset = resolvePresetInstanceIcon(icon)
  if (preset) return preset.src

  if (
    icon.startsWith('data:image/') ||
    icon.startsWith('mango-file:///') ||
    icon.startsWith('http://') ||
    icon.startsWith('https://')
  ) {
    return icon
  }

  if (/^[a-zA-Z]:\\/.test(icon)) {
    return `mango-file:///${icon.replace(/\\/g, '/')}`
  }

  return null
}

export function getInstanceIconText(icon: string | undefined): string {
  if (!icon) return '📦'
  if (resolveInstanceIconSource(icon)) return ''
  return icon
}
