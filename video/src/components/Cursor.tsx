// Big, clean synthetic cursor with a press squish and a coral click ripple, drawn in screen space.
import { project, type CameraState } from '../lib/camera'
import { clicks, cursorAt, cursorOpacity, pressAmount } from '../lib/cursor'
import { C } from '../lib/theme'

const SIZE = 46
const RIPPLE_S = 0.5
const RIPPLE_MAX = 70

interface CursorProps {
  t: number // capture seconds
  cam: CameraState
}

export function Cursor({ t, cam }: CursorProps) {
  const opacity = cursorOpacity(t)
  const p = project(cursorAt(t), cam)
  const press = pressAmount(t)
  const scale = (0.85 + 0.15 * Math.min(cam.z, 2)) * (1 - 0.14 * press)
  return (
    <>
      {clicks
        .filter((c) => t >= c.t && t < c.t + RIPPLE_S)
        .map((c) => {
          const k = (t - c.t) / RIPPLE_S
          const at = project(c, cam)
          const r = 14 + RIPPLE_MAX * (1 - (1 - k) ** 3)
          return (
            <div
              key={c.t}
              style={{
                position: 'absolute', left: at.x - r, top: at.y - r, width: r * 2, height: r * 2, borderRadius: '50%',
                border: `${5 * (1 - k) + 1}px solid ${C.tomato}`, background: `${C.butter}${Math.round(90 * (1 - k)).toString(16).padStart(2, '0')}`,
                opacity: (1 - k) * Math.max(opacity, 0.6),
              }}
            />
          )
        })}
      {opacity > 0 && (
        <svg
          width={SIZE}
          height={SIZE}
          viewBox="0 0 32 32"
          style={{
            position: 'absolute', left: p.x - 7 * (SIZE / 32) * scale, top: p.y - 4 * (SIZE / 32) * scale, opacity,
            transform: `scale(${scale})`, transformOrigin: `${(7 / 32) * 100}% ${(4 / 32) * 100}%`,
            filter: 'drop-shadow(0 4px 6px rgba(30,27,24,0.35))', overflow: 'visible',
          }}
        >
          <path
            d="M7 4 L7 26 L12.6 20.8 L16.4 29 L20.4 27.2 L16.7 19.2 L24 19.2 Z"
            fill="#ffffff"
            stroke={C.ink}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
        </svg>
      )}
    </>
  )
}
