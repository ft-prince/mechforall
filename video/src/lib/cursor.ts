// Synthetic cursor path, rebuilt from the logged glides (same easing the capture used, plus a slight arc).
import { eventsOf, type Point } from './data'

const moves = eventsOf('move')
const downs = eventsOf('down')
const ups = eventsOf('up')
const wheels = eventsOf('wheel')

const ARC = 0.07 // sideways bow, as a fraction of the glide length
const SHOW_BEFORE_S = 0.35
const HIDE_AFTER_IDLE_S = 1.7
const FADE_S = 0.25

const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)

export function cursorAt(t: number): Point {
  const first = moves[0]
  if (!first || t <= first.t) return first?.from ?? { x: 640, y: 440 }
  let last = first
  for (const m of moves) {
    if (m.t > t) break
    last = m
  }
  if (t >= last.t1) return last.to
  const p = (t - last.t) / (last.t1 - last.t)
  const e = easeInOut(p)
  const dx = last.to.x - last.from.x
  const dy = last.to.y - last.from.y
  const bow = Math.sin(Math.PI * e) * ARC
  return { x: last.from.x + dx * e - dy * bow, y: last.from.y + dy * e + dx * bow }
}

/** Activity windows: the cursor is shown around moves/clicks/wheel and fades out while you type. */
const activity: [number, number][] = [
  ...moves.map((m): [number, number] => [m.t - SHOW_BEFORE_S, m.t1 + HIDE_AFTER_IDLE_S]),
  ...[...downs, ...ups, ...wheels].map((e): [number, number] => [e.t - SHOW_BEFORE_S, e.t + HIDE_AFTER_IDLE_S]),
]

export function cursorOpacity(t: number): number {
  let gap = Infinity
  for (const [a, b] of activity) {
    if (t >= a && t <= b) return 1
    gap = Math.min(gap, t < a ? a - t : t - b)
  }
  return Math.max(0, 1 - gap / FADE_S)
}

/** 1 while the button is held (eased in/out over a few frames). */
export function pressAmount(t: number): number {
  const RAMP = 0.06
  let amount = 0
  for (const d of downs) {
    const up = ups.find((u) => u.t >= d.t)?.t ?? d.t + 0.1
    if (t < d.t - RAMP || t > up + RAMP) continue
    const inP = Math.min(1, (t - (d.t - RAMP)) / RAMP)
    const outP = Math.min(1, (up + RAMP - t) / RAMP)
    amount = Math.max(amount, Math.min(inP, outP))
  }
  return amount
}

/** Click ripples: start time + position for every press that isn't a drag. */
export const clicks = downs.filter((d) => !d.drag).map((d) => ({ t: d.t, x: d.x, y: d.y }))
