import { bezier, H, lerp, W } from './kit'
import { FONT, IOS } from './ios'

const BELL = 'M12 3a6 6 0 0 0-6 6v4l-2 3.5h16L18 13V9a6 6 0 0 0-6-6Zm-2.5 15a2.5 2.5 0 0 0 5 0Z'
const BUBBLE = 'M12 4C6.8 4 3 7.2 3 11.2c0 2.5 1.5 4.6 3.8 5.9L6 20.5l4-2.2c.6.1 1.3.1 2 .1 5.2 0 9-3.2 9-7.2S17.2 4 12 4Z'
const CLOCK = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-1 4h2v4.6l3.2 1.9-1 1.7L11 12.8Z'
const BARS = 'M4 13h4v7H4Zm6-9h4v16h-4Zm6 5h4v11h-4Z'
const KINDS: [title: string, body: string, color: string, icon: string][] = [
  ['Reminder', 'Break the cycle', IOS.orange, BELL],
  ['Message', 'Are you there?', IOS.green, BUBBLE],
  ['Alarm', 'Snoozed 9 times', IOS.purple, CLOCK],
  ['Screen Time', 'Up again this week', IOS.blue, BARS],
  ['Reminder', 'It’s bound to repeat', IOS.red, BELL],
  ['Message', '99+ unread', IOS.green, BUBBLE],
  ['Calendar', 'Same time tomorrow', IOS.red, CLOCK],
]
const COUNT = 26
const WIDTH = 440
const HEIGHT = 96

const noise = (a: number, b: number) => {
  const n = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453
  return n - Math.floor(n)
}
// Drops in and goes a touch too far, like the real ones.
const LAND = bezier(0.2, 1.25, 0.4, 1)
const FALL = bezier(0.5, 0, 0.9, 0.6)

/** Notifications that pile up faster and faster between two times, then fall off the screen. */
export function Banners({ t, from, to }: { t: number; from: number; to: number }) {
  if (t < from || t > to + 900) return null
  return Array.from({ length: COUNT }, (_, i) => {
    // The gaps shrink from about half a second to a few frames.
    const at = from + (to - from - 250) * Math.sqrt(i / COUNT)
    if (t < at) return null
    const [title, body, color, icon] = KINDS[i % KINDS.length]
    // The first ones stack neatly at the top, then they land anywhere.
    const tidy = i < 3
    const x = tidy ? W / 2 : lerp(150, W - 150, noise(i, 1))
    const y = tidy ? 76 + i * 106 : lerp(50, H - 50, noise(i, 2))
    const tilt = tidy ? 0 : (noise(i, 3) - 0.5) * 12 * (i / COUNT)
    const land = LAND(Math.min(1, (t - at) / 380))
    const gone = FALL(Math.min(1, Math.max(0, (t - to - noise(i, 4) * 160) / 700)))
    return (
      <div
        key={i}
        style={{
          position: 'absolute', left: -WIDTH / 2, top: -HEIGHT / 2, width: WIDTH, height: HEIGHT, boxSizing: 'border-box',
          display: 'flex', alignItems: 'center', gap: 14, padding: '0 18px', borderRadius: 26,
          background: IOS.card, boxShadow: '0 0 0 1px rgba(255,255,255,.09), 0 8px 18px rgba(0,0,0,.45)', color: '#fff', fontFamily: FONT,
          transform: `translate(${x + (noise(i, 5) - 0.5) * 500 * gone}px, ${y - 70 * (1 - land) + 950 * gone}px) rotate(${tilt + (noise(i, 6) - 0.5) * 120 * gone}deg) scale(${lerp(0.72, 1, land)})`,
        }}
      >
        <svg width="56" height="56" viewBox="0 0 56 56" style={{ flex: 'none' }}>
          <rect width="56" height="56" rx="13" fill={color} />
          <path d={icon} fill="#fff" fillRule="evenodd" transform="translate(11 11) scale(1.42)" />
        </svg>
        <div style={{ flex: 1, minWidth: 0, fontSize: 25, lineHeight: 1.22, letterSpacing: '-.015em', whiteSpace: 'nowrap' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
            {title}<span style={{ fontSize: 19, fontWeight: 400, color: IOS.grey }}>now</span>
          </div>
          <div>{body}</div>
        </div>
      </div>
    )
  })
}
