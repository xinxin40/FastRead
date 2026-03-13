const GOLDEN_ANGLE = 137.508

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h = h % 360
  s /= 100
  l /= 100
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0, g = 0, b = 0
  if (h < 60) { r = c; g = x }
  else if (h < 120) { r = x; g = c }
  else if (h < 180) { g = c; b = x }
  else if (h < 240) { g = x; b = c }
  else if (h < 300) { r = x; b = c }
  else { r = c; b = x }
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ]
}

export interface AnnotationColor {
  fill: string
  border: string
  bgClass: string
  borderClass: string
  hue: number
}

const cache = new Map<string, AnnotationColor>()

export function getAnnotationColor(colorToken: string): AnnotationColor {
  const cached = cache.get(colorToken)
  if (cached) return cached

  const match = colorToken.match(/color_(\d+)/)
  const index = match ? parseInt(match[1], 10) : 1

  const hue = (index * GOLDEN_ANGLE) % 360
  const [r, g, b] = hslToRgb(hue, 65, 55)

  const color: AnnotationColor = {
    fill: `rgba(${r},${g},${b},0.18)`,
    border: `rgba(${r},${g},${b},0.65)`,
    bgClass: `bg-[rgba(${r},${g},${b},0.12)]`,
    borderClass: `border-[rgba(${r},${g},${b},0.5)]`,
    hue,
  }

  cache.set(colorToken, color)
  return color
}
