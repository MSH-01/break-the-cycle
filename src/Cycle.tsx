import { bezier, clamp, H, lerp, Stage, track, turn, useTime, W, type Key } from './kit'

// iOS: San Francisco where the machine has it, and the dark mode message colours.
const FONT = "system-ui, -apple-system, 'Helvetica Neue', sans-serif"
const BLUE = '#0a84ff'
const GREY = '#3a3a3c'
const RED = '#ff453a'
const SENT = 'break the cycle'
const REPLY = 'or it’s bound to repeat'

const DOTS = 350 // someone is typing
const ANSWER = 1250
const RECEDE = 2700 // the conversation falls away down the tunnel it starts
const RUSH = 5200
const BREAK = 8200
const HANG = 320 // the screen freezes for this long before everything flies past
const GONE = BREAK + 700
const UNSEND = 11300
const LENGTH = 11800

const TAU = Math.PI * 2
const noise = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return n - Math.floor(n)
}
const POP = bezier(0.2, 1.3, 0.4, 1)
const SOFT = bezier(0.3, 0, 0.1, 1)
const SOFT_OUT = bezier(0.35, 0.1, 0.5, 1)
const FLY = bezier(0.5, 0, 0.1, 1)
const during = (t: number, at: number, duration: number) => clamp((t - at) / duration)

// ---- The tunnel: one endless spiral of messages. Size follows distance from the middle, which is what
// a real tunnel does, so it can zoom for ever. Lengths along it are in ems.
const PAD = 0.62
const GAP = 0.3
const THICK = 1.72
const letters = (text: string) => {
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = `500 100px ${FONT}`
  let at = PAD
  const placed = [...text].map((letter) => {
    const width = ctx.measureText(letter).width / 100
    at += width
    return { letter, at: at - width / 2 }
  })
  return { placed, length: at + PAD }
}
const MESSAGES = [letters(SENT), letters(REPLY)]
const PERIOD = MESSAGES[0].length + MESSAGES[1].length + GAP * 2
// Just over two and a half conversations per turn, so the rows are staggered and the seams swirl.
const EM = TAU / (PERIOD * 2.56) // one em, as an angle
const RISE = ((THICK + 0.2) * EM) / TAU // how fast the spiral opens
const HOLE = 38

type Layer = { zoom: number; spin: number; head: number; hole: number; colors: [string, string] }

function tunnel(ctx: CanvasRenderingContext2D, scale: number, { zoom, spin, head, hole, colors }: Layer) {
  // ex runs along the spiral and ey across it. Mapping both through the angle keeps shapes true at any depth.
  const radius = (ex: number, ey = 0) => Math.exp(RISE * EM * ex + EM * ey + zoom)
  const along = (r: number) => (Math.log(r) - zoom) / (RISE * EM)
  const end = along(Math.min(head, 900))
  const half = THICK / 2
  for (let m = Math.floor(along(hole) / PERIOD); m * PERIOD < end; m++) {
    let from = m * PERIOD
    MESSAGES.forEach(({ placed, length }, which) => {
      const start = from
      from += length + GAP
      const stop = Math.min(start + length, end)
      const r = radius(start + length / 2)
      if (stop - start < THICK || r < hole) return
      // Further in is darker.
      ctx.globalAlpha = Math.min(1, (r - hole) / hole) * Math.min(1, (r / 400) ** 0.9)
      ctx.setTransform(scale, 0, 0, scale, (W / 2) * scale, (H / 2) * scale)
      ctx.beginPath()
      const point = (ex: number, ey: number) => {
        const a = ex * EM + spin
        const d = radius(ex, ey)
        ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d)
      }
      const a0 = start + half, a1 = stop - half
      const steps = Math.max(1, Math.ceil((a1 - a0) * 1.2))
      for (let k = 0; k <= steps; k++) point(lerp(a0, a1, k / steps), half)
      for (let k = 1; k < 8; k++) point(a1 + Math.sin((k / 8) * Math.PI) * half, Math.cos((k / 8) * Math.PI) * half)
      for (let k = steps; k >= 0; k--) point(lerp(a0, a1, k / steps), -half)
      for (let k = 1; k < 8; k++) point(a0 - Math.sin((k / 8) * Math.PI) * half, -Math.cos((k / 8) * Math.PI) * half)
      ctx.fillStyle = colors[which]
      ctx.fill()
      ctx.fillStyle = '#fff'
      for (const { letter, at } of placed) {
        const ex = start + at
        if (letter === ' ' || ex > stop - PAD) continue
        const a = ex * EM + spin
        const d = radius(ex)
        const size = d * EM
        const x = Math.cos(a) * d, y = Math.sin(a) * d
        if (size < 3.5 || Math.abs(x) > W / 2 + size || Math.abs(y) > H / 2 + size) continue
        const turnBy = a + Math.PI / 2 - Math.atan(RISE)
        const c = (Math.cos(turnBy) * size * scale) / 100, s = (Math.sin(turnBy) * size * scale) / 100
        ctx.setTransform(c, s, -s, c, (W / 2 + x) * scale, (H / 2 + y) * scale)
        ctx.fillText(letter, 0, 35)
      }
    })
  }
  ctx.globalAlpha = 1
}

// ---- The conversation, large and straight.
const TYPE = 64
const TALL = 112
const EDGE = 430
const wide = (which: number) => MESSAGES[which].length * TYPE
function bubble(ctx: CanvasRenderingContext2D, side: 1 | -1, y: number, width: number, pop: number, color: string, inside: () => void) {
  if (pop <= 0) return
  ctx.save()
  // Grows out of its tail.
  ctx.translate(side * EDGE, y + TALL / 2)
  ctx.scale(pop, pop)
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.roundRect(side > 0 ? -width : 0, -TALL, width, TALL, 50)
  ctx.fill()
  ctx.scale(side, 1)
  ctx.beginPath()
  ctx.moveTo(0, -52)
  ctx.bezierCurveTo(0, -20, 6, -6, 20, 0)
  ctx.bezierCurveTo(0, 4, -20, -3, -34, -16)
  ctx.fill()
  ctx.scale(side, 1)
  ctx.beginPath()
  ctx.rect(side > 0 ? -width : 0, -TALL, width, TALL)
  ctx.clip()
  ctx.translate(side > 0 ? -width : 0, -TALL / 2)
  ctx.fillStyle = '#fff'
  inside()
  ctx.restore()
}
function conversation(ctx: CanvasRenderingContext2D, t: number, scale: number, zoom: number) {
  ctx.setTransform(scale * zoom, 0, 0, scale * zoom, (W / 2) * scale, (H / 2) * scale)
  const write = (which: number) => {
    ctx.font = `500 ${TYPE}px ${FONT}`
    MESSAGES[which].placed.forEach(({ letter, at }) => ctx.fillText(letter, at * TYPE, TYPE * 0.35))
    ctx.font = `500 100px ${FONT}`
  }
  // The reply pushes the first message up, and lets it back down when it goes.
  const pushed = SOFT(during(t, DOTS, 420)) - SOFT(during(t, UNSEND + 60, 400))
  bubble(ctx, 1, -64 * pushed, wide(0), 1, BLUE, () => write(0))
  const there = t < UNSEND ? POP(during(t, DOTS, 420)) : 1 - SOFT(during(t, UNSEND, 260))
  const open = SOFT(during(t, ANSWER, 380))
  bubble(ctx, -1, 64, lerp(164, wide(1), open), there, GREY, () => {
    if (t >= ANSWER) return write(1)
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(t / 130 - i * 1.1)
      ctx.beginPath()
      ctx.arc(46 + i * 36, 0, 12, 0, TAU)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  })
}

const DEPTH: Key[] = [[0, 0], turn(RECEDE, Math.log(0.055), 2600), [BREAK, 0, 700, FLY]]

function draw(ctx: CanvasRenderingContext2D, t: number, scale: number) {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.clearRect(0, 0, W * scale, H * scale)
  ctx.font = `500 100px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'

  if (t > RECEDE && t < GONE) {
    // Always moving outwards, past you. Slow at first, then much too fast, then all at once.
    const rush = Math.max(0, t - RUSH) / (BREAK - RUSH)
    const blast = 4.6 * during(t, BREAK, 700) ** 2
    const travel = (0.2 * t) / 1000 + 1.5 * rush ** 3
    const spin = (-0.16 * t) / 1000 - 1.3 * rush ** 3
    const hole = HOLE * Math.exp(blast)
    // The edge of what has been sent, spreading from the middle.
    const spread = (at: number, duration: number) => HOLE * Math.exp(Math.log(900 / HOLE) * SOFT_OUT(during(t, at, duration)) + blast)
    tunnel(ctx, scale, { zoom: travel + blast, spin, head: t > 5600 ? 900 : spread(RECEDE + 300, 2500), hole, colors: [BLUE, GREY] })
    // Too much: more of the same, over the top and turning the other way, each cancelling what is under it.
    ctx.globalCompositeOperation = 'difference'
    if (t > 5900) tunnel(ctx, scale, { zoom: travel * 1.5 + 2 + blast * 1.15, spin: -spin * 1.4 + 1, head: spread(5900, 1300), hole: hole * 3, colors: [BLUE, GREY] })
    if (t > 7000) tunnel(ctx, scale, { zoom: travel * 2.1 + 5 + blast * 1.3, spin: spin * 2 + 2.5, head: spread(7000, 900), hole: hole * 5, colors: [RED, RED] })
    ctx.globalCompositeOperation = 'source-over'
  }
  conversation(ctx, t, scale, Math.exp(track(t, DEPTH)))

  // The picture tears into strips just before it gives up.
  const torn = t < BREAK ? during(t, 7450, BREAK - 7450) : 0
  if (torn > 0) {
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    const beat = Math.floor(t / 85)
    for (let i = 0; i < 9; i++) {
      const y = Math.floor(noise(i, beat) * H * scale)
      const tall = Math.ceil((14 + 70 * noise(i, beat + 3)) * scale)
      ctx.drawImage(ctx.canvas, 0, y, W * scale, tall, (noise(i, beat + 7) - 0.5) * 420 * torn * scale, y, W * scale, tall)
    }
  }
}

export default function Cycle() {
  const now = useTime(LENGTH + HANG, [[0, 'sent'], [DOTS, 'typing'], [ANSWER, 'reply'], [RECEDE, 'tunnel'], [RUSH, 'overload'], [BREAK, 'hang'], [BREAK + HANG, 'break'], [GONE + HANG, 'hold'], [UNSEND + HANG, 'unsend']])
  // Everything runs on a clock that stops during the hang.
  const t = now < BREAK ? now : Math.max(BREAK - 1, now - HANG)
  const scale = Math.min(2, window.devicePixelRatio || 1)
  return (
    <Stage ground="#000">
      <canvas
        width={W * scale}
        height={H * scale}
        style={{ position: 'absolute', inset: 0, width: W, height: H }}
        aria-label="break the cycle or it’s bound to repeat"
        ref={(canvas) => {
          // Nothing to redraw while the picture hangs.
          const frame = `${t} ${scale}`
          if (!canvas || canvas.dataset.frame === frame) return
          canvas.dataset.frame = frame
          draw(canvas.getContext('2d')!, t, scale)
        }}
      />
    </Stage>
  )
}
