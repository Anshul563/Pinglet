export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const m = hex.replace("#", "")
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(m)) return null
  const r = parseInt(m.slice(0, 2), 16)
  const g = parseInt(m.slice(2, 4), 16)
  const b = parseInt(m.slice(4, 6), 16)
  return { r, g, b }
}

function channel(c: number) {
  const s = c / 255
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
}

export function contrastRatio(fg: string, bg: string): number {
  const a = hexToRgb(fg)
  const b = hexToRgb(bg)
  if (!a || !b) return 0
  const la = 0.2126 * channel(a.r) + 0.7152 * channel(a.g) + 0.0722 * channel(a.b)
  const lb = 0.2126 * channel(b.r) + 0.7152 * channel(b.g) + 0.0722 * channel(b.b)
  const lighter = Math.max(la, lb)
  const darker = Math.min(la, lb)
  return (lighter + 0.05) / (darker + 0.05)
}

export function isLowContrast(fg: string, bg: string): boolean {
  return contrastRatio(fg, bg) < 4.5
}
void hexToRgb