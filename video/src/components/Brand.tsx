// Brand pieces shared by intro and outro: the riso "mech for all" title, a hand tagline with the coral
// scribble, and the hero stickers (burst, stamp, tape) from the landing page.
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
            opacity: Math.min(1, k * 2), textShadow: `${size * 0.035}px ${size * 0.035}px 0 ${C.tomato}, ${size * 0.06}px ${size * 0.06}px 0 ${C.butter}`,
          }}
        >
          {ch}
        </span>
      )
    })
  const forK = pop(frame, fps, delay + 12, 7)
  return (
    <h1 style={{ margin: 0, fontFamily: F.display, fontWeight: 400, fontSize: size, lineHeight: 0.8, letterSpacing: '-0.03em', color: C.ink, whiteSpace: 'nowrap' }}>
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

export function Burst({ text, size = 170 }: { text: ReactNode; size?: number }) {
  return (
    <div style={{ width: size, height: size, display: 'grid', placeItems: 'center', position: 'relative' }}>
      <svg viewBox="0 0 120 120" style={{ position: 'absolute', inset: 0, overflow: 'visible' }}>
        <polygon points="60,2 71,32 103,17 89,48 118,60 89,72 103,103 71,88 60,118 49,88 17,103 31,72 2,60 31,48 17,17 49,32" fill={C.butter} stroke={C.ink} strokeWidth="3" strokeLinejoin="round" />
      </svg>
      <b style={{ position: 'relative', fontFamily: F.display, fontWeight: 400, fontSize: size * 0.17, lineHeight: 0.95, textAlign: 'center', color: C.ink }}>{text}</b>
    </div>
  )
}

export function Stamp({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        padding: '14px 20px', border: `5px double ${C.redInk}`, borderRadius: 12, color: C.redInk, background: 'rgba(255,250,240,0.75)',
        fontFamily: F.tech, fontWeight: 700, fontSize: 26, lineHeight: 1.25, letterSpacing: '0.1em', textTransform: 'uppercase', textAlign: 'center',
      }}
    >
      {children}
    </div>
  )
}

export function Tape({ children, color = C.pink, size = 28 }: { children: ReactNode; color?: string; size?: number }) {
  return (
    <div
      style={{
        padding: '8px 26px', background: color, border: `3px solid ${C.ink}`, fontFamily: F.ui, fontWeight: 600, fontSize: size, color: C.ink,
        whiteSpace: 'nowrap', clipPath: 'polygon(0 10%, 4% 0, 96% 4%, 100% 0, 98% 50%, 100% 100%, 4% 96%, 0 100%, 2% 50%)',
      }}
    >
      {children}
    </div>
  )
}

export function Hazard({ offset, top, rotate = -1.6 }: { offset: number; top: number; rotate?: number }) {
  const text = 'caution · loud typing ahead · '.repeat(12)
  return (
    <div
      style={{
        position: 'absolute', left: -60, right: -60, top, padding: '11px 0', overflow: 'hidden', rotate: `${rotate}deg`,
        borderBlock: `3px solid ${C.ink}`, background: `repeating-linear-gradient(-45deg, ${C.butter} 0 26px, ${C.ink} 26px 52px)`,
      }}
    >
      <div
        style={{
          width: 'max-content', padding: '2px 14px', background: C.butter, borderBlock: `2px solid ${C.ink}`, fontFamily: F.display,
          fontSize: 24, lineHeight: 1.3, letterSpacing: '0.04em', whiteSpace: 'nowrap', color: C.ink, transform: `translateX(${-(offset % 900)}px)`,
        }}
      >
        {text}
      </div>
    </div>
  )
}
