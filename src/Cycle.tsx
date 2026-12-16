import { useState } from 'react'
import '@fontsource-variable/geist-mono'
import { bezier, FLASH, H, lerp, Stage, swing, track, useTime, W, type Key } from './kit'

const PHRASE = 'break the cycle or it’s bound to repeat '
const ONE = PHRASE.length
const COUNT = ONE * 26 // every letter is drawn on every frame, so this is what the scene costs
const FONT = "'Geist Mono Variable', monospace"
// The spiral, in ems: every letter has the same cell, and every turn is the same distance from the last.
const ADVANCE = 0.6
const PITCH = 1.22
const START = 1.25

const TYPED = 3100 // the sentence is written once, large
const FULL = 6300 // the spiral fills the frame
const SHRINK = 8000
const UNROLL = 10000
const REWIND = 13000
const LENGTH = 14200

const TAU = Math.PI * 2
const clamp = (p: number) => Math.min(1, Math.max(0, p))
const smooth = (p: number) => clamp(p) ** 2 * (3 - 2 * clamp(p))

/** Every letter's angle around the centre, distance from it, and heading, stepped along the spiral at equal spacing. */
const SPIRAL = (() => {
  const points: { theta: number; r: number; heading: number }[] = []
  const slope = PITCH / TAU
  let theta = 0
  for (let i = 0; i <= COUNT + 1; i++) {
    const r = START + slope * theta
    points.push({ theta, r, heading: theta + Math.atan2(slope, r) })
    for (let k = 0; k < 4; k++) theta += ADVANCE / 4 / Math.hypot(START + slope * theta, slope)
  }
  return points
})()
const headingAt = (s: number) => {
  const i = Math.min(COUNT, Math.floor(s))
  return lerp(SPIRAL[i].heading, SPIRAL[i + 1].heading, s - i)
}

// How much is written. Growth multiplies rather than adds, so the edge moves outwards at a steady pace.
const GROWTH = Math.log(COUNT / ONE)
const written = (t: number) => {
  if (t < TYPED) return ONE * clamp((t - 200) / (TYPED - 200))
  if (t < FULL) {
    const p = (t - TYPED) / (FULL - TYPED)
    return ONE * Math.exp(GROWTH * (0.25 * p + 0.75 * smooth(p)))
  }
  if (t < REWIND) return ONE * Math.exp(GROWTH * (1 - smooth((t - SHRINK) / (UNROLL + 150 - SHRINK))))
  return ONE * (1 - smooth((t - REWIND) / 950))
}

const SIZE: Key[] = [[0, Math.log(86)], swing(TYPED - 300, Math.log(30), FULL - TYPED + 500), swing(SHRINK - 100, Math.log(46), UNROLL - SHRINK + 200), swing(REWIND, Math.log(86), 1000)]
const EASE = bezier(0.65, 0, 0.35, 1)
const COIL: Key[] = [[0, 1], [UNROLL, 0, 1500, EASE], [REWIND, 1, 1000, EASE]]

// While typing, the spiral turns so the newest letter is always upright at the top. After that it coasts,
// and has made whole turns by the time it unrolls.
const SLOWING = 800
const COAST = UNROLL - TYPED
const V0 = (headingAt(ONE) - headingAt(ONE - 1)) / ((TYPED - 200) / ONE)
const settle = SLOWING * (1 - Math.exp(-COAST / SLOWING))
const CRUISE = (TAU - V0 * settle) / (COAST - 500 - settle)
const turned = (t: number) => {
  if (t < TYPED || t >= UNROLL) return headingAt(Math.min(ONE, written(t)))
  const d = t - TYPED
  const p = clamp((d - COAST + 1000) / 1000)
  return headingAt(ONE) + (V0 - CRUISE) * SLOWING * (1 - Math.exp(-d / SLOWING)) + CRUISE * (d - 1000 * (p ** 3 - p ** 4 / 2))
}

const DUST = '.:-=+*#%@'
const noise = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

function draw(ctx: CanvasRenderingContext2D, t: number, scale: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W * scale, H * scale)
  const size = Math.exp(track(t, SIZE))
  const coil = track(t, COIL)
  const n = written(t)
  const rho = turned(t)
  // Uncoiling straightens the heading of every letter; positions follow from walking along them.
  let walked: { x: number; y: number; h: number }[] | null = null
  const last = Math.min(COUNT, Math.ceil(n))
  if (coil < 1) {
    walked = []
    const a = -Math.PI / 2 - rho
    let x = Math.cos(a) * START * coil, y = Math.sin(a) * START * coil
    for (let i = 0; i <= Math.max(ONE, last) + 1; i++) {
      walked.push({ x, y, h: coil * (SPIRAL[i].heading - rho) })
      for (let k = 0; k < 6; k++) {
        const h = coil * (headingAt(i + (k + 0.5) / 6) - rho)
        x += (Math.cos(h) * ADVANCE) / 6
        y += (Math.sin(h) * ADVANCE) / 6
      }
    }
    const middle = walked[(ONE - 2) / 2]
    const [mx, my] = [middle.x * (1 - coil), middle.y * (1 - coil)]
    walked.forEach((p) => { p.x -= mx; p.y -= my })
  }
  const place = (i: number) => {
    if (walked) return walked[i]
    const { theta, r, heading } = SPIRAL[i]
    const a = theta - Math.PI / 2 - rho
    return { x: Math.cos(a) * r, y: Math.sin(a) * r, h: heading - rho }
  }

  ctx.font = `500 100px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  // Letters arrive at the edge as marks and resolve into words.
  const band = n <= ONE ? 2.5 : 2.5 + (n - ONE) * 0.09
  const beat = Math.floor(t / 70)
  const stamp = (i: number, paint: () => void) => {
    const p = place(i)
    const x = p.x * size, y = p.y * size
    if (Math.abs(x) > W / 2 + 40 || Math.abs(y) > H / 2 + 40) return
    const e = (size / 100) * scale
    const c = Math.cos(p.h) * e, s = Math.sin(p.h) * e
    ctx.setTransform(c, s, -s, c, (W / 2 + x) * scale, (H / 2 + y) * scale)
    paint()
  }
  ctx.fillStyle = '#fff'
  for (let i = 0; i < last && i < n; i++) {
    const letter = PHRASE[i % ONE]
    const age = (n - i) / band
    const raw = age < 1 && t > 200 && !(t >= UNROLL + 150)
    if (letter === ' ' && !raw) continue
    const glyph = raw && noise(i, 1) > age * 0.8 ? DUST[Math.floor(clamp(age + noise(i, beat) * 0.5) * (DUST.length - 1))] : letter
    if (glyph === ' ') continue
    stamp(i, () => ctx.fillText(glyph, 0, 35))
  }
  // The cursor it all comes out of, and goes back into.
  const at = Math.min(COUNT, n >= ONE && t > UNROLL + 150 ? ONE - 1 : Math.floor(n))
  const resting = t > UNROLL + 1700 && t < REWIND
  if (!resting || Math.floor((t - UNROLL - 1700) / 400) % 2) {
    ctx.fillStyle = FLASH.yellow
    stamp(at, () => ctx.fillRect(-27, -45, 54, 92))
  }
}

export default function Cycle() {
  const t = useTime(LENGTH, [[0, 'type'], [TYPED, 'grow'], [FULL, 'full'], [SHRINK, 'shrink'], [UNROLL, 'unroll'], [UNROLL + 1500, 'line'], [REWIND, 'rewind']])
  const [ready, setReady] = useState(false)
  const scale = Math.min(3, window.devicePixelRatio || 1)
  return (
    <Stage ground="#000">
      <canvas
        width={W * scale}
        height={H * scale}
        style={{ position: 'absolute', inset: 0, width: W, height: H }}
        aria-label="break the cycle or it’s bound to repeat"
        ref={(canvas) => {
          if (!canvas) return
          if (!ready) document.fonts.load(`500 100px ${FONT}`).then(() => setReady(true))
          draw(canvas.getContext('2d')!, t, scale)
        }}
      />
    </Stage>
  )
}
