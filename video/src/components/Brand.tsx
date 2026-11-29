// Brand pieces shared by intro and outro: the "mech for all" title, the tagline with the orange scribble,
// and Sticker (a springy drop-in wrapper).
import type { CSSProperties, ReactNode } from 'react'
import { interpolate, spring, useVideoConfig } from 'remotion'
import { C, F } from '../lib/theme'

const pop = (frame: number, fps: number, delay: number, damping = 10) =>
  spring({ frame: frame - delay, fps, config: { damping, stiffness: 190, mass: 0.9 } })

export function RisoTitle({ frame, size, delay = 0 }: { frame: number; size: number; delay?: number }) {
  const { fps } = useVideoConfig()
  const letters = (word: string, offset: number) =>
    [...word].map((ch, i) => {
      const k = pop(frame, fps, delay + (offset + i) * 2.5, 8)
      return (
        <span
          key={`${word}${i}`}
          style={{
            display: 'inline-block', transform: `translateY(${(1 - k) * -size * 0.7}px) rotate(${(1 - k) * (i % 2 ? 14 : -14)}deg)`,
            opacity: Math.min(1, k * 2),
          }}
        >
          {ch}
        </span>
      )
    })
  const forK = pop(frame, fps, delay + 12, 7)
  return (
    <h1 style={{ margin: 0, fontFamily: F.display, fontWeight: 700, fontSize: size, lineHeight: 0.8, letterSpacing: '-0.03em', color: C.ink, whiteSpace: 'nowrap' }}>
      {letters('mech', 0)}
      <span
        style={{
          display: 'inline-block', margin: '0 0.06em', fontSize: size * 0.42, color: C.tomato, letterSpacing: 0,
          transform: `rotate(-12deg) translateY(-0.55em) scale(${forK})`,
        }}
      >
        for
      </span>
      {letters('all', 5)}
    </h1>
  )
}

export function Tagline({ frame, words, delay, size, perWord = 5 }: { frame: number; words: string[]; delay: number; size: number; perWord?: number }) {
  const { fps } = useVideoConfig()
  const last = words.length - 1
  const scribble = interpolate(frame, [delay + last * perWord + 4, delay + last * perWord + 18], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <p style={{ margin: 0, fontFamily: F.hand, fontSize: size, lineHeight: 1.1, color: C.inkSoft, whiteSpace: 'nowrap' }}>
      {words.map((w, i) => {
        const k = pop(frame, fps, delay + i * perWord, 14)
        return (
          <span key={i} style={{ position: 'relative', display: 'inline-block', marginRight: '0.25em', opacity: k, transform: `translateY(${(1 - k) * 18}px)`, color: i === last ? C.ink : undefined }}>
            {w}
            {i === last && (
              <svg viewBox="0 0 120 10" preserveAspectRatio="none" style={{ position: 'absolute', left: -4, right: -6, bottom: -6, width: 'calc(100% + 10px)', height: size * 0.2 }}>
                <path d="M2 6 C 30 2, 60 9, 90 4 S 116 5, 118 6" fill="none" stroke={C.tomato} strokeWidth="3.5" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - scribble} />
              </svg>
            )}
          </span>
        )
      })}
    </p>
  )
}

interface StickerProps {
  frame: number
  delay: number
  style: CSSProperties
  rotate: number
  children: ReactNode
}

/** Slapped-on sticker: drops in large and settles with a bounce. */
export function Sticker({ frame, delay, style, rotate, children }: StickerProps) {
  const { fps } = useVideoConfig()
  const k = pop(frame, fps, delay, 9)
  if (frame < delay) return null
  return (
    <div style={{ position: 'absolute', ...style, transform: `scale(${interpolate(k, [0, 1], [2.2, 1])}) rotate(${rotate + (1 - k) * 20}deg)`, opacity: Math.min(1, k * 3) }}>
      {children}
    </div>
  )
}
