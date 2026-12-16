import { useEffect, useRef, useState, type CSSProperties, type EffectCallback, type ReactNode } from 'react'
import { end, mark } from 'retake-studio'
import '@fontsource-variable/geist'

export const W = 1280
export const H = 720
export const FONT = "'Geist Variable', sans-serif"
export const INK = '#000'
export const PAPER = '#fdfdfd'
/** Flash colours. Paper uses only blue; black uses the whole set. */
export const FLASH = { blue: '#1f62f5', yellow: '#fbe100', green: '#32c832', orange: '#f0743f', indigo: '#2c3ce0', pink: '#f4b0f4' }
/** Full-bleed grounds, and the solid colours for pixel numerals. */
export const GROUND = { yellow: '#fff475', peach: '#fedabe', sky: '#cfe6ff' }
export const SOLID = { orange: '#fd5c06', blue: '#33bafb', green: '#06cf51' }

export const lerp = (a: number, b: number, p: number) => a + (b - a) * p
export const clamp = (p: number) => Math.min(1, Math.max(0, p))

/** CSS cubic-bezier(x1, y1, x2, y2) as a function. */
export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const at = (a: number, b: number, s: number) => 3 * (1 - s) ** 2 * s * a + 3 * (1 - s) * s * s * b + s ** 3
  return (p: number) => {
    if (p <= 0) return 0
    if (p >= 1) return 1
    let low = 0
    let high = 1
    for (let i = 0; i < 26; i++) {
      const mid = (low + high) / 2
      if (at(x1, x2, mid) < p) low = mid
      else high = mid
    }
    return at(y1, y2, (low + high) / 2)
  }
}

/** A number over time: [at, value, duration, ease]. */
export type Key = [at: number, value: number, duration?: number, ease?: (p: number) => number]

/**
 * The value of some keys at a time. A new move starts from the old one while the old one is still running,
 * so the tail of one move blends into the creep of the next.
 */
export function track(t: number, keys: Key[]): number {
  let i = keys.length - 1
  while (i > 0 && t < keys[i][0]) i--
  const [at, value, duration = 0, ease = HOP] = keys[i]
  if (i === 0 || t >= at + duration) return value
  return lerp(track(t, keys.slice(0, i)), value, ease((t - at) / duration))
}

// The moves, fitted to the reference videos frame by frame. Most creep first, so `at` is when the creep
// starts: the part you notice comes 40 to 50% of the way through.
const HOP = bezier(1, 0, 0, 1)
const THROW = bezier(0.05, 0.3, 0.25, 0.97)
const TURN = bezier(0.78, 0.04, 0.26, 0.94)
const SWING = bezier(0.74, 0.1, 0.19, 0.95)
const TICK = bezier(0.8, 0.2, 0, 0.97)
const BURST = bezier(1, 0, 0.17, 0.88)
const LEAVE = bezier(0.8, 0.05, 0.9, 0.6)
const key = (ease: (p: number) => number, usual: number) => (at: number, value: number, duration = usual): Key => [at, value, duration, ease]
/** One word, one axis, a short distance. 80% of it happens in about 120ms. */
export const hop = key(HOP, 500)
/** Flung from rest: fastest on the first frame, then a very long tail. Give x and y different durations and the path curves. */
export const thrown = key(THROW, 1100)
/** Something heavy rotating. */
export const turn = key(TURN, 1800)
/** Something heavy changing shape. */
export const swing = key(SWING, 1600)
/** A small step on a beat. */
export const tick = key(TICK, 600)
/** A long wind-up, then nearly the whole distance in a few frames. */
export const burst = key(BURST, 1050)
/** Gathers speed and never lands: cut while it is still moving. */
export const leave = key(LEAVE, 900)

/** Full colour for 200ms, then back to ink within 70ms. Never a slow fade. */
export function flash(t: number, hits: [at: number, color: string][], ink: string, hold = 200) {
  for (const [at, color] of hits) {
    if (t >= at && t < at + hold) return color
    if (t >= at + hold && t < at + hold + 70) return `color-mix(in srgb, ${ink} ${((t - at - hold) / 70) * 100}%, ${color})`
  }
  return ink
}

const useMountEffect = (effect: EffectCallback) => useEffect(effect, [])

/** Milliseconds since the scene mounted, on Retake's clock. Names the steps and ends the scene. */
export function useTime(length: number, steps: [at: number, name: string][]) {
  const [t, setT] = useState(0)
  useMountEffect(() => {
    const start = performance.now()
    const timers = steps.map(([at, name]) => setTimeout(() => mark(name), at))
    timers.push(setTimeout(end, length))
    let id = requestAnimationFrame(function tick() {
      setT(Math.min(length, performance.now() - start))
      id = requestAnimationFrame(tick)
    })
    return () => {
      timers.forEach(clearTimeout)
      cancelAnimationFrame(id)
    }
  })
  return t
}

/** Widths of words as set, for justifying lines. Measured again once the font is in. */
export function useWidths(words: string[], size: number, weight = 600) {
  const canvas = useRef<CanvasRenderingContext2D | null>(null)
  const measure = () => {
    canvas.current ??= document.createElement('canvas').getContext('2d')!
    canvas.current.font = `${weight} ${size}px ${FONT}`
    return words.map((word) => canvas.current!.measureText(word).width - word.length * size * 0.02)
  }
  const [widths, setWidths] = useState(measure)
  useMountEffect(() => {
    document.fonts.load(`${weight} ${size}px ${FONT}`).then(() => setWidths(measure()))
  })
  return widths
}

/** Centres of words spread over a measure: first word flush left, last flush right, equal gaps. */
export function justify(widths: number[], measure: number, center = W / 2) {
  const gap = (measure - widths.reduce((a, b) => a + b, 0)) / (widths.length - 1)
  let x = center - measure / 2
  return widths.map((width) => {
    const at = x + width / 2
    x += width + gap
    return at
  })
}

export function Stage({ ground, children }: { ground: string; children: ReactNode }) {
  return <div style={{ position: 'relative', width: W, height: H, overflow: 'hidden', background: ground, fontFamily: FONT }}>{children}</div>
}

/** One rigid word, placed by its centre. It never scales and never fades. */
export function Word({ x, y, r = 0, size = 30, color, weight = 600, style, children }: {
  x: number; y: number; r?: number; size?: number; color: string; weight?: number; style?: CSSProperties; children: ReactNode
}) {
  return (
    <span style={{
      position: 'absolute', left: 0, top: 0, color, fontSize: size, fontWeight: weight, lineHeight: 1, letterSpacing: '-.02em', whiteSpace: 'pre',
      transform: `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${r}deg)`, ...style,
    }}>{children}</span>
  )
}
