import { bezier, FLASH, burst, flash, H, hop, justify, lerp, Stage, swing, track, turn, useTime, useWidths, W, Word, type Key } from './kit'

const SIZE = 30
const GAP = 46 // distance between rings
const RINGS = 16 // enough to cover the corners
const TILT = 15 // degrees off the tangent: this is what makes true circles look like a spiral
const MEASURE = 340

const BREAK = 5000
const HOLD = 8200
const RETURN = 8800
const LENGTH = 13200

// Ring k holds its phrase k times, so every ring has the same spacing and looks the same after 1/k of a turn.
const PHRASES = [['or', 'it’s'], ['break', 'the', 'cycle'], ['bound', 'to', 'repeat']]
const phraseOf = (k: number) => (k === 1 ? 0 : k % 2 === 0 ? 1 : 2)
const ALL = PHRASES.flat()
const LINES = [['break', 'the', 'cycle'], ['or', 'it’s', 'bound', 'to', 'repeat']]

// The eight words that stay behind when the pattern breaks: ring, index on the ring, line, place in it, and when they hop.
const HEROES = [
  { k: 2, i: 0, line: 0, at: 0, on: 5500, off: 9640 },
  { k: 2, i: 1, line: 0, at: 1, on: 5800, off: 9760 },
  { k: 2, i: 2, line: 0, at: 2, on: 5650, off: 9580 },
  { k: 1, i: 0, line: 1, at: 0, on: 6300, off: 9900 },
  { k: 1, i: 1, line: 1, at: 1, on: 6450, off: 9820 },
  { k: 3, i: 7, line: 1, at: 3, on: 6620, off: 9520 },
  { k: 3, i: 0, line: 1, at: 2, on: 6780, off: 9460 },
  { k: 3, i: 8, line: 1, at: 4, on: 6940, off: 9400 },
]
// Where the first word of each inner ring sits while the sentence is up, so no two words cross on the way.
const REST: Record<number, number> = { 1: 180, 2: -150, 3: 150 }

const smoothArea = (t: number, at: number, w: number) => {
  const p = Math.min(1, Math.max(0, (t - at) / w))
  return w * (p ** 3 - p ** 4 / 2) + Math.max(0, t - at - w)
}
// Steady drift that stops while the pattern is away, and has the same speed at both ends of the loop.
const drift = (t: number) => t - smoothArea(t, BREAK, 900) + smoothArea(t, RETURN, 1500)
// How many repeats a ring has moved. A whole number by the end, so the last frame is the first.
const moved = (t: number, k: number) => drift(t) / drift(LENGTH) + track(t, [[0, 0], turn(900 + k * 70, 1, 2700)])
const spin = (t: number, k: number) => {
  const step = (k % 2 ? -1 : 1) * (360 / k)
  return (REST[k] ?? k * 23) + step * (moved(t, k) - moved(HOLD, k))
}
// The spiral turns inside out, one ring after another.
const tilt = (t: number, k: number) => track(t, [[0, TILT], turn(1500 + k * 80, -TILT, 2100), [HOLD, TILT]])
// Ring 2's spare half has to cross the words waiting on ring 3, so it crosses while it is moving fast.
const CROSS = bezier(0.65, 0, 0.35, 1)
const radius = (t: number, k: number) => {
  if (k === 2) return k * GAP + track(t, [[0, 0], [BREAK + 300, 780, 1000, CROSS], [RETURN + 300, 0, 1500, CROSS]])
  const keys: Key[] = [[0, 0], burst(BREAK + (RINGS - k) * 10, 780), swing(RETURN + k * 30, 0, 2500)]
  return k * GAP + track(t, keys)
}

/** Angles of the words on ring k, with equal gaps, from its first word. */
function angles(k: number, width: (word: string) => number) {
  const words = PHRASES[phraseOf(k)]
  const gap = (2 * Math.PI * GAP - words.reduce((sum, word) => sum + width(word), 0)) / words.length
  let arc = 0
  const inPhrase = words.map((word, i) => {
    if (i) arc += width(words[i - 1]) / 2 + gap + width(word) / 2
    return (arc / (2 * Math.PI * GAP)) * 360
  })
  return Array.from({ length: k * words.length }, (_, i) => ({
    word: words[i % words.length],
    a: (inPhrase[i % words.length] + Math.floor(i / words.length) * 360) / k,
  }))
}

export default function Cycle() {
  const t = useTime(LENGTH, [[0, 'hypnosis'], [1500, 'inside out'], [BREAK, 'break'], [6350, 'or'], [7700, 'hold'], [RETURN, 'repeat'], [11900, 'loop']])
  const widths = useWidths(ALL, SIZE)
  const width = (word: string) => widths[ALL.indexOf(word)]
  const lines = LINES.map((line) => justify(line.map(width), MEASURE))

  return (
    <Stage ground="#000">
      {Array.from({ length: RINGS }, (_, n) => n + 1).map((k) => {
        const base = spin(t, k)
        const r = radius(t, k)
        const lean = tilt(t, k)
        return angles(k, width).map(({ word, a }, i) => {
          const hero = HEROES.find((h) => h.k === k && h.i === i)
          const angle = base + a
          const rad = (angle * Math.PI) / 180
          if (!hero) {
            const x = W / 2 + Math.cos(rad) * r
            const y = H / 2 + Math.sin(rad) * r
            if (x < -70 || x > W + 70 || y < -70 || y > H + 70) return null
            return <Word key={`${k}-${i}`} x={x} y={y} r={angle + 90 + lean} size={SIZE} color="#fff">{word}</Word>
          }
          // 0 on the ring, 1 in the sentence. Each word turns, then moves one axis at a time.
          // Ring 3 and the ends of the first line slide along before they change row, which keeps them clear of the others.
          const slideFirst = hero.k === 3 || (hero.k === 2 && hero.at !== 1)
          const join = (lagOn: number, lagOff: number) => track(t, [[0, 0], hop(hero.on + lagOn, 1, 600), hop(hero.off + lagOff, 0, 700)])
          const home = angle + 90 + lean
          const upright = Math.round((spin(t < HOLD ? hero.on + 300 : hero.off + 550, k) + a + 90) / 360) * 360
          return (
            <Word
              key={`${k}-${i}`}
              x={lerp(W / 2 + Math.cos(rad) * k * GAP, lines[hero.line][hero.at], slideFirst ? join(130, 250) : join(300, 0))}
              y={lerp(H / 2 + Math.sin(rad) * k * GAP, H / 2 + (hero.line ? 24 : -24), slideFirst ? join(300, 0) : join(130, 130))}
              r={lerp(home, upright, join(0, 250))}
              size={SIZE}
              color={flash(t, [[hero.on + 100, FLASH.yellow], [hero.off + 150, FLASH.orange]], '#fff')}
            >{word}</Word>
          )
        })
      })}
    </Stage>
  )
}
