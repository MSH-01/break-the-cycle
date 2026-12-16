import { bezier, H, lerp, Stage, swing, track, turn, useTime, W, type Key } from './kit'
import { Banners } from './Banners'
import { FONT, IOS } from './ios'

const PHRASE = 'break the cycle or it’s bound to repeat '
const ONE = PHRASE.length
const COUNT = ONE * 32 // every letter is drawn on every frame, so this is what the scene costs
// The spiral, in ems
const PITCH = 1.22
const START = 1.25

const TYPED = 3100 // the sentence is written once, large
const FULL = 6000 // the spiral fills the frame
const OVERLOAD = 5200
const TEARING = 7500
const BREAK = 8200
const HANG = 320 // the screen freezes for this long before it breaks
const CLEAR = BREAK + 950
const UNROLL = 9300
const REWIND = 13000
const LENGTH = 14200

const TAU = Math.PI * 2
const clamp = (p: number) => Math.min(1, Math.max(0, p))
const smooth = (p: number) => clamp(p) ** 2 * (3 - 2 * clamp(p))
const noise = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}

/** Width of each letter of the sentence, in ems. */
const WIDTHS = (() => {
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = `600 100px ${FONT}`
  return [...PHRASE].map((letter) => ctx.measureText(letter).width / 100 + 0.012)
})()
const advance = (i: number) => (WIDTHS[i % ONE] + WIDTHS[(i + 1) % ONE]) / 2

/** Every letter's angle around the centre, distance from it, and heading, stepped along the spiral. */
const SPIRAL = (() => {
  const points: { theta: number; r: number; heading: number }[] = []
  const slope = PITCH / TAU
  let theta = 0
  for (let i = 0; i <= COUNT + 1; i++) {
    const r = START + slope * theta
    points.push({ theta, r, heading: theta + Math.atan2(slope, r) })
    for (let k = 0; k < 4; k++) theta += advance(i) / 4 / Math.hypot(START + slope * theta, slope)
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
  if (t < CLEAR) {
    const p = clamp((t - TYPED) / (FULL - TYPED))
    return ONE * Math.exp(GROWTH * (0.25 * p + 0.75 * smooth(p)))
  }
  return ONE * (1 - smooth((t - REWIND) / 950))
}

const SIZE: Key[] = [[0, Math.log(90)], swing(TYPED - 300, Math.log(30), FULL - TYPED + 300), swing(BREAK, Math.log(54), 1700), swing(REWIND, Math.log(90), 1000)]
const EASE = bezier(0.65, 0, 0.35, 1)
const COIL: Key[] = [[0, 1], [UNROLL, 0, 1500, EASE], [REWIND, 1, 1000, EASE]]
// The tunnel: how strongly letters shrink and crowd together towards the middle.
const TUNNEL: Key[] = [[0, 0], turn(3500, 1, 2200), turn(BREAK, 0, 1050)]
const MOUTH = 340 // at this distance from the middle, letters keep their size
const DEEP = 0.95

// While typing, the spiral turns so the newest letter is always upright at the top. After that it coasts,
// with one extra turn as things get out of hand, and has made whole turns by the time it unrolls.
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
    + TAU * smooth((t - OVERLOAD) / (UNROLL - OVERLOAD))
}

const DUST = '.:-=+*#%@'

function draw(ctx: CanvasRenderingContext2D, t: number, scale: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, W * scale, H * scale)
  const size = Math.exp(track(t, SIZE))
  const coil = track(t, COIL)
  const n = written(t)
  const rho = turned(t)
  const tunnel = track(t, TUNNEL)
  const panic = t < BREAK ? clamp((t - OVERLOAD) / (BREAK - OVERLOAD)) ** 2 : 0
  const torn = t < BREAK ? clamp((t - TEARING) / (BREAK - TEARING)) : 0
  const beat = Math.floor(t / 80)

  // Uncoiling straightens the heading of every letter; positions follow from walking along them.
  let walked: { x: number; y: number; h: number }[] | null = null
  const last = Math.min(COUNT, Math.ceil(n))
  if (coil < 1) {
    walked = []
    const a = -Math.PI / 2 - rho
    let x = Math.cos(a) * START * coil, y = Math.sin(a) * START * coil
    for (let i = 0; i <= ONE + 1; i++) {
      walked.push({ x, y, h: coil * (SPIRAL[i].heading - rho) })
      for (let k = 0; k < 6; k++) {
        const h = coil * (headingAt(i + (k + 0.5) / 6) - rho)
        x += (Math.cos(h) * advance(i)) / 6
        y += (Math.sin(h) * advance(i)) / 6
      }
    }
    const mx = ((walked[0].x + walked[ONE - 2].x) / 2) * (1 - coil)
    const my = ((walked[0].y + walked[ONE - 2].y) / 2) * (1 - coil)
    walked.forEach((p) => { p.x -= mx; p.y -= my })
  }

  const stamp = (i: number, paint: () => void) => {
    let x: number, y: number, h: number
    let near = 1
    if (walked) {
      x = walked[i].x * size
      y = walked[i].y * size
      h = walked[i].h
    } else {
      const { theta, r: ems, heading } = SPIRAL[i]
      const r = ems * size
      near = (r / MOUTH) ** (DEEP * tunnel)
      if (near * size < 3) return
      // Everything but the first sentence is thrown out past the edges.
      const p = t > BREAK && i >= ONE ? clamp((t - BREAK - noise(i, 5) * 150) / 780) : 0
      const out = r * near + 950 * p * p
      const a = theta - Math.PI / 2 - rho
      x = Math.cos(a) * out
      y = Math.sin(a) * out
      h = heading - rho + (noise(i, 6) - 0.5) * 5 * p
      // Strips of the picture slip sideways.
      if (torn) {
        const strip = noise(Math.floor(y / 44), beat)
        if (strip < 0.5 * torn) x += (strip / torn - 0.25) * 280 * torn
      }
    }
    if (Math.abs(x) > W / 2 + 40 || Math.abs(y) > H / 2 + 40) return
    const e = (size / 100) * near * scale
    const c = Math.cos(h) * e, s = Math.sin(h) * e
    ctx.setTransform(c, s, -s, c, (W / 2 + x) * scale, (H / 2 + y) * scale)
    ctx.globalAlpha = Math.min(1, near ** 0.8)
    paint()
  }

  ctx.font = `600 100px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  // Letters arrive at the edge as marks and resolve into words. Under pressure, they come apart again.
  const band = n <= ONE ? 2.5 : 2.5 + (n - ONE) * 0.09
  const arriving = t > 200 && t < FULL + 600
  const edge = n + Math.max(0, t - FULL) * 0.2
  for (let i = 0; i < last && i < n; i++) {
    const letter = PHRASE[i % ONE]
    const age = (edge - i) / band
    const raw = arriving && age < 1 && noise(i, 1) > age * 0.8
    const broken = panic > 0 && noise(i, beat) < panic * 0.45
    if (letter === ' ' && !raw && !broken) continue
    const glyph = raw || broken ? DUST[Math.floor(noise(i, beat + 9) * DUST.length)] : letter
    ctx.fillStyle = broken && noise(i, 3) < 0.35 ? IOS.red : '#fff'
    stamp(i, () => ctx.fillText(glyph, 0, 35))
  }

  // The text cursor it all comes out of, and goes back into.
  const resting = t < 200 || (t > UNROLL + 1700 && t < REWIND)
  const shown = t < FULL || t >= CLEAR
  if (shown && (!resting || t < 200 || Math.floor((t - UNROLL - 1700) / 500) % 2 === 0)) {
    const at = t >= CLEAR && n >= ONE ? ONE - 1 : Math.min(COUNT, Math.floor(n))
    ctx.fillStyle = IOS.blue
    stamp(at, () => {
      ctx.beginPath()
      ctx.roundRect(-WIDTHS[at % ONE] * 50 - 4, -52, 9, 104, 4.5)
      ctx.fill()
    })
  }
  ctx.globalAlpha = 1
}

export default function Cycle() {
  const now = useTime(LENGTH + HANG, [[0, 'type'], [TYPED, 'grow'], [OVERLOAD, 'overload'], [BREAK, 'hang'], [BREAK + HANG, 'break'], [UNROLL + HANG, 'unroll'], [UNROLL + HANG + 1500, 'line'], [REWIND + HANG, 'rewind']])
  // Everything runs on a clock that stops during the hang.
  const t = now < BREAK ? now : Math.max(BREAK - 1, now - HANG)
  const scale = Math.min(3, window.devicePixelRatio || 1)
  return (
    <Stage ground="#000">
      <canvas
        width={W * scale}
        height={H * scale}
        style={{ position: 'absolute', inset: 0, width: W, height: H }}
        aria-label="break the cycle or it’s bound to repeat"
        ref={(canvas) => { if (canvas) draw(canvas.getContext('2d')!, t, scale) }}
      />
      <Banners t={t} from={OVERLOAD} to={BREAK} />
    </Stage>
  )
}
