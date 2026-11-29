// Recreates the native meme deck: sticker cards (GIF on top, heavy caption below) that slide in at the
// screen's right edge, stack up to 3, then fly away together.
import { Gif } from '@remotion/gif'
import { Sequence, interpolate, staticFile, useVideoConfig } from 'remotion'
import { eventsOf, memeOf, type Meme } from '../lib/data'
import { C, F, POP } from '../lib/theme'

const CARD_W = 400
const GIF_H = 236
const RIGHT = 46
const TOP = 150
const MIN_STAY_S = 3
const STACK_STEP = 54
const MAX_STACK = 3
const IN_S = 0.52
const OUT_S = 0.38

type Card = { meme: Meme; t: number; leave: number; tilt: number }

/** Group moments fired close together into one deck that leaves after the last card has played. */
function buildCards(): Card[] {
  const fired = eventsOf('moment')
    .map((e, i) => ({ meme: memeOf(e.id), t: e.t, tilt: [-3, 2.5, -1.5][i % 3] }))
    .filter((c): c is { meme: Meme; t: number; tilt: number } => Boolean(c.meme))
  const cards: Card[] = []
  let burst: typeof fired = []
  const flush = () => {
    const leave = Math.max(...burst.map((c) => c.t + Math.max(MIN_STAY_S, c.meme.clip.end - c.meme.clip.start + 0.45)))
    cards.push(...burst.map((c) => ({ ...c, leave })))
    burst = []
  }
  for (const c of fired) {
    if (burst.length && c.t - burst[burst.length - 1].t > MIN_STAY_S + 2) flush()
    burst = [...burst, c]
  }
  if (burst.length) flush()
  return cards
}

const CARDS = buildCards()

// back-out overshoot, like the app's cubic-bezier(.2,.9,.3,1.2)
const backOut = (p: number) => 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2

export function MemeDeck({ t }: { t: number }) {
  const { fps } = useVideoConfig()
  return (
    <>
      {CARDS.map((card, i) => {
        if (t < card.t || t > card.leave + OUT_S) return null
        const newer = CARDS.filter((c, j) => j > i && c.t <= t && c.leave === card.leave).length
        if (newer >= MAX_STACK) return null
        const pIn = Math.min(1, (t - card.t) / IN_S)
        const pOut = Math.max(0, (t - card.leave) / OUT_S)
        const x = interpolate(backOut(pIn), [0, 1], [CARD_W * 1.5, 0]) + pOut ** 2 * CARD_W * 1.6
        const rot = card.tilt + (1 - pIn) * 12 + pOut * 16
        const depth = interpolate(newer, [0, 1, 2], [0, 1, 2])
        return (
          <div
            key={card.meme.id}
            style={{
              // older cards peek out above and to the left, like a hand of cards
              position: 'absolute', right: RIGHT, top: TOP + 40 - depth * STACK_STEP, width: CARD_W, zIndex: 10 - newer,
              transform: `translateX(${x - depth * 34}px) rotate(${rot - depth * 5}deg) scale(${1 - depth * 0.05})`, opacity: 1 - pOut,
              filter: depth ? `brightness(${1 - depth * 0.06})` : undefined,
            }}
          >
            <div style={{ background: C.cream, border: `4px solid ${C.ink}`, borderRadius: 24, boxShadow: POP(8), padding: 14 }}>
              <div style={{ height: GIF_H, borderRadius: 14, overflow: 'hidden', border: `3px solid ${C.ink}`, background: C.ink }}>
                <Sequence from={Math.round(card.t * fps)} layout="none">
                  <Gif src={staticFile(card.meme.gif)} width={CARD_W - 34} height={GIF_H - 6} fit="cover" />
                </Sequence>
              </div>
              <div
                style={{
                  marginTop: 12, padding: '0 4px 2px', fontFamily: F.ui, fontWeight: 700, fontSize: 36, lineHeight: 1.05,
                  color: C.ink, textAlign: 'center',
                }}
              >
                {card.meme.caption}
              </div>
            </div>
            <span
              style={{
                position: 'absolute', top: -18, left: 22, padding: '4px 14px', background: C.butter, border: `3px solid ${C.ink}`,
                borderRadius: 10, fontFamily: F.tech, fontWeight: 700, fontSize: 22, rotate: '-6deg', color: C.ink,
              }}
            >
              {card.meme.combo}
            </span>
          </div>
        )
      })}
    </>
  )
}
