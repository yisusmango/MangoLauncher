const HEX_COLOR_RE = /^#([0-9a-fA-F]{6})$/

export function normalizeHexColor(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null
  const trimmed = value.trim()
  return HEX_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : null
}

export function applyCustomAccentColor(hexColor?: string | null): void {
  const root = document.documentElement
  const normalized = normalizeHexColor(hexColor)

  if (!normalized) {
    root.style.removeProperty('--app-accent')
    root.style.removeProperty('--app-accent-soft')
    root.style.removeProperty('--app-accent-haze')
    root.style.removeProperty('--app-glow')
    root.style.removeProperty('--app-accent-contrast')
    return
  }

  const r = parseInt(normalized.slice(1, 3), 16)
  const g = parseInt(normalized.slice(3, 5), 16)
  const b = parseInt(normalized.slice(5, 7), 16)

  // Perceived luminance (WCAG relative luminance approximation)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  const contrastColor = luminance > 0.58 ? '#14110f' : '#ffffff'

  root.style.setProperty('--app-accent', normalized)
  root.style.setProperty('--app-accent-soft', `rgba(${r}, ${g}, ${b}, 0.16)`)
  root.style.setProperty('--app-accent-haze', `rgba(${r}, ${g}, ${b}, 0.22)`)
  root.style.setProperty('--app-glow', `rgba(${r}, ${g}, ${b}, 0.28)`)
  root.style.setProperty('--app-accent-contrast', contrastColor)
}
