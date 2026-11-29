// Big keycaps that pop up at the bottom when a shortcut (⌘C, ⌘V…) is pressed.
import { interpolate, spring, useVideoConfig } from 'remotion'
import { C, F } from '../lib/theme'

const GLYPHS: Record<string, string> = { Meta: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧' }
const HOLD_FRAMES = 70

export function ComboKeys({ keys, frame }: { keys: string[]; frame: number }) {
  const { fps } = useVideoConfig()
  if (frame < 0 || frame > HOLD_FRAMES + 20) return null
  const exit = spring({ frame: frame - HOLD_FRAMES, fps, config: { damping: 20, stiffness: 180 } })
  return (
    <div
      style={{
        position: 'absolute', left: 0, right: 0, bottom: 64, display: 'flex', justifyContent: 'center', gap: 18,
        transform: `translateY(${exit * 160}px)`, opacity: 1 - exit,
      }}
    >
      {keys.map((k, i) => {
        const pop = spring({ frame: frame - i * 4, fps, config: { damping: 9, stiffness: 240 } })
        const press = interpolate(frame - i * 4, [6, 9, 16], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        return (
          <div
            key={k}
            style={{
              minWidth: 116, height: 116, padding: '0 26px', borderRadius: 22, background: C.cream, border: `4px solid ${C.ink}`,
              boxShadow: `0 ${10 - press * 6}px 0 ${C.ink}`, display: 'grid', placeItems: 'center',
              fontFamily: k.length === 1 ? F.ui : F.display, fontWeight: 600, fontSize: 64, color: C.ink,
              transform: `translateY(${(1 - pop) * 120 + press * 6}px) rotate(${(i % 2 ? 4 : -4) * (1 - pop)}deg)`,
            }}
          >
            {GLYPHS[k] ?? k.toUpperCase()}
          </div>
        )
      })}
    </div>
  )
}
