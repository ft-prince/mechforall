// Kinetic sticker caption: a cream sticker with a Bagel headline (words pop in one by one) and a coral tape
// strip underneath. Springs in, wobbles a little while held, tips away on exit.
import { interpolate, spring, useVideoConfig } from 'remotion'
import { C, F, LINE, POP } from '../lib/theme'

export type Corner = 'tl' | 'tr' | 'bl' | 'br'

interface CaptionProps {
  lines: string[]
  frame: number // frames since the caption started
  durationFrames: number
  corner: Corner
  tilt?: number
}

const MARGIN_X = 72
const MARGIN_Y = 70
const WORD_STAGGER = 3

export function Caption({ lines, frame, durationFrames, corner, tilt = -3 }: CaptionProps) {
  const { fps } = useVideoConfig()
  const enter = spring({ frame, fps, config: { damping: 11, stiffness: 170, mass: 0.8 } })
  const exit = spring({ frame: frame - (durationFrames - 12), fps, config: { damping: 20, stiffness: 200 } })
  const scale = interpolate(enter, [0, 1], [0.55, 1]) * interpolate(exit, [0, 1], [1, 0.6])
  const opacity = Math.min(interpolate(enter, [0, 0.4], [0, 1], { extrapolateRight: 'clamp' }), 1 - exit)
  const wobble = Math.sin(frame / 22) * 0.6
  const [head, sub] = lines
  const isTop = corner.startsWith('t')
  const isLeft = corner.endsWith('l')
  const words = head.split(' ')

  return (
    <div
      style={{
        position: 'absolute', [isTop ? 'top' : 'bottom']: MARGIN_Y, [isLeft ? 'left' : 'right']: MARGIN_X,
        display: 'flex', flexDirection: 'column', alignItems: isLeft ? 'flex-start' : 'flex-end', gap: 0,
        transform: `scale(${scale}) rotate(${tilt + wobble + (1 - enter) * -8}deg)`,
        transformOrigin: `${isLeft ? 'left' : 'right'} ${isTop ? 'top' : 'bottom'}`, opacity,
      }}
    >
      <div
        style={{
          background: C.cream, border: LINE, borderRadius: 22, boxShadow: POP(7), padding: '14px 28px 18px',
          fontFamily: F.display, fontSize: 74, lineHeight: 1, color: C.ink, whiteSpace: 'nowrap',
        }}
      >
        {words.map((w, i) => {
          const pop = spring({ frame: frame - 4 - i * WORD_STAGGER, fps, config: { damping: 9, stiffness: 220 } })
          return (
            <span
              key={i}
              style={{
                display: 'inline-block', marginRight: i < words.length - 1 ? '0.28em' : 0,
                transform: `translateY(${(1 - pop) * 28}px) scale(${0.6 + 0.4 * pop})`, opacity: Math.min(1, pop * 1.5),
                textShadow: `4px 4px 0 ${i % 2 ? C.mustard : C.tomato}`,
              }}
            >
              {w}
            </span>
          )
        })}
      </div>
      {sub && <Tape text={sub} frame={frame - 9} isLeft={isLeft} />}
    </div>
  )
}

function Tape({ text, frame, isLeft }: { text: string; frame: number; isLeft: boolean }) {
  const { fps } = useVideoConfig()
  const k = spring({ frame, fps, config: { damping: 14, stiffness: 160 } })
  return (
    <div
      style={{
        marginTop: -10, [isLeft ? 'marginLeft' : 'marginRight']: 34, padding: '8px 22px 10px',
        background: C.tomato, color: C.cream, border: `3px solid ${C.ink}`, fontFamily: F.ui, fontWeight: 600, fontSize: 38,
        whiteSpace: 'nowrap', rotate: `${isLeft ? 3 : -3}deg`, transform: `scaleX(${k})`,
        transformOrigin: isLeft ? 'left center' : 'right center',
        clipPath: 'polygon(0 8%, 3% 0, 97% 5%, 100% 0, 98.5% 50%, 100% 100%, 3% 95%, 0 100%, 1.5% 50%)',
      }}
    >
      {text}
    </div>
  )
}
