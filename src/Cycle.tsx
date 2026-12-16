import { useState } from 'react'
import '@fontsource-variable/geist-mono'
import { bezier, FLASH, H, lerp, Stage, swing, track, turn, useTime, W, type Key } from './kit'

const PHRASE = 'break the cycle or it’s bound to repeat '
const ONE = PHRASE.length
const COUNT = ONE * 112
const FONT = "'Geist Mono Variable', monospace"
// The spiral, in ems: every letter has the same cell, and every turn is the same distance from the last.
const ADVANCE = 0.6
const PITCH = 1.22
const START = 1.25

const TYPED = 3100 // the sentence is written once, large
const FULL = 6700 // the spiral fills the frame
const SHRINK = 10700
const UNROLL = 12900
const REWIND = 16100
const LENGTH = 17300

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

const SIZE: Key[] = [[0, Math.log(86)], swing(TYPED - 300, Math.log(22), FULL - TYPED + 500), swing(SHRINK - 100, Math.log(46), UNROLL - SHRINK + 200), swing(REWIND, Math.log(86), 1000)]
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

// The camera: how far the sheet leans back, how far it swings round, how deep its middle sinks, how high it ripples.
const PITCHED: Key[] = [[0, 0], turn(5900, 1.02, 2100), turn(8000, -0.5, 2200), turn(10000, 0, 2100)]
const YAWED: Key[] = [[0, 0], turn(6100, -0.3, 2000), turn(8100, 0.62, 2200), turn(10000, 0, 2000)]
const SUNK: Key[] = [[0, 0], turn(6000, 170, 2100), turn(8000, 620, 2100), turn(9900, 0, 2200)]
const RIPPLE: Key[] = [[0, 0], turn(6000, 34, 1900), turn(8300, 16, 1900), turn(9900, 0, 1900)]
const EYE = 950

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
  const pitch = track(t, PITCHED), yaw = track(t, YAWED), sunk = track(t, SUNK), ripple = track(t, RIPPLE)
  const [cp, sp, cy, sy] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw)]
  const wave = (r: number) => Math.sin(r / 48 - t / 260)
  const flat = !pitch && !yaw && !sunk && !ripple
  const project = (x: number, y: number): [number, number, number] => {
    if (flat) return [x, y, 1]
    const r = Math.hypot(x, y)
    const z = sunk * Math.exp(-r / 210) - ripple * wave(r)
    const x1 = x * cy + z * sy, z1 = z * cy - x * sy
    const y2 = y * cp + z1 * sp, z2 = z1 * cp - y * sp
    const k = EYE / Math.max(120, EYE + z2)
    return [x1 * k, y2 * k, k]
  }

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
    const [px, py, depth] = project(x, y)
    if (Math.abs(px) > W / 2 + 60 || Math.abs(py) > H / 2 + 60) return
    const [c, s] = [Math.cos(p.h), Math.sin(p.h)]
    const [ax, ay] = project(x + c, y + s)
    const [bx, by] = project(x - s, y + c)
    const e = (size / 100) * scale
    ctx.setTransform((ax - px) * e, (ay - py) * e, (bx - px) * e, (by - py) * e, (W / 2 + px) * scale, (H / 2 + py) * scale)
    const crest = ripple ? wave(Math.hypot(x, y)) * Math.min(1, ripple / 30) : 0
    ctx.globalAlpha = clamp((0.72 + 0.28 * crest) * Math.min(1, depth ** 1.6)) * (1 - 0.28 * Math.min(1, ripple / 30)) + 0.28 * Math.min(1, ripple / 30) * Math.max(0, crest)
    if (!ripple && flat) ctx.globalAlpha = 1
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
  ctx.globalAlpha = 1
}

export default function Cycle() {
  const t = useTime(LENGTH, [[0, 'type'], [TYPED, 'grow'], [5900, 'lean'], [8000, 'vortex'], [SHRINK, 'shrink'], [UNROLL, 'unroll'], [UNROLL + 1500, 'line'], [REWIND, 'rewind']])
  const [ready, setReady] = useState(false)
  const scale = Math.max(2, window.devicePixelRatio || 1)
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
