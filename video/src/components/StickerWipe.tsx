// Scene transition in the sticker style: tilted paper strips (coral, mustard, mint, butter) with ink edges
// sweep across, fully cover the frame at the midpoint (where scenes swap), then clear off the other side.
import { AbsoluteFill, Easing, interpolate } from 'remotion'
import { C, F } from '../lib/theme'

const STRIPS = [C.tomato, C.mustard, C.mint, C.butter, C.pink]
const STAGGER = 0.025 // per strip, as a fraction of the wipe; small enough that all strips overlap at 0.5

interface StickerWipeProps {
  progress: number // 0 → 1 over the whole wipe; 0.5 = fully covered
  label?: string
}

export function StickerWipe({ progress, label }: StickerWipeProps) {
  if (progress <= 0 || progress >= 1) return null
  const ease = Easing.bezier(0.65, 0, 0.35, 1)
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none' }}>
      {STRIPS.map((color, i) => {
        const start = i * STAGGER
        const local = interpolate(progress, [start, start + 1 - STAGGER * (STRIPS.length - 1)], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
        // slide in from the left, hold while covering (scene swap happens here), slide out to the right
        const x = local < 0.4 ? interpolate(ease(local / 0.4), [0, 1], [-135, 0]) : local > 0.6 ? interpolate(ease((local - 0.6) / 0.4), [0, 1], [0, 135]) : 0
        return (
          <div
            key={color}
            style={{
              position: 'absolute', left: '-25%', width: '150%', top: `${-22 + i * 28}%`, height: '34%',
              background: color, borderBlock: `6px solid ${C.ink}`, transform: `translateX(${x}%) rotate(-8deg)`,
              boxShadow: `0 10px 0 ${C.ink}`,
            }}
          />
        )
      })}
      {label && (
        <AbsoluteFill style={{ display: 'grid', placeItems: 'center', opacity: interpolate(progress, [0.38, 0.47, 0.53, 0.62], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
          <span style={{ fontFamily: F.display, fontSize: 120, color: C.ink, textShadow: `6px 6px 0 ${C.cream}`, rotate: '-6deg' }}>{label}</span>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  )
}
