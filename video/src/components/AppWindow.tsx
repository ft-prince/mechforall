// The captured app, framed as a macOS window and driven by the camera track.
import { OffthreadVideo, staticFile } from 'remotion'
import { BASE_SCALE, WINDOW, type CameraState } from '../lib/camera'
import { edit } from '../lib/data'

const RADIUS = 12 // css px, before scaling
const LIGHTS = ['#ff5f57', '#febc2e', '#28c840']

interface AppWindowProps {
  cam: CameraState
  footage?: string
}

export function AppWindow({ cam, footage = 'footage/app.mp4' }: AppWindowProps) {
  const s = BASE_SCALE * cam.z
  const left = edit.width / 2 - cam.cx * s
  const top = edit.height / 2 - cam.cy * s
  return (
    <div
      style={{
        position: 'absolute', left: 0, top: 0, width: WINDOW.w, height: WINDOW.h,
        transform: `translate(${left}px, ${top}px) scale(${s})`, transformOrigin: '0 0',
        borderRadius: RADIUS, overflow: 'hidden',
        boxShadow: '0 30px 60px rgba(30,27,24,0.28), 0 8px 18px rgba(30,27,24,0.18), 0 0 0 1px rgba(30,27,24,0.35)',
        filter: cam.blur > 0 ? `blur(${(cam.blur / s).toFixed(2)}px)` : undefined,
        background: '#fbf5e9',
      }}
    >
      <OffthreadVideo src={staticFile(footage)} muted style={{ width: WINDOW.w, height: WINDOW.h, display: 'block' }} />
      <span
        style={{
          position: 'absolute', top: 0, left: 0, width: 96, height: 28,
          background: 'linear-gradient(90deg, #4fb286 0 72%, rgba(79,178,134,0))',
        }}
      />
      {LIGHTS.map((color, i) => (
        <span
          key={color}
          style={{
            position: 'absolute', top: 9, left: 14 + i * 20, width: 12, height: 12, borderRadius: 6,
            background: color, boxShadow: 'inset 0 0 0 0.5px rgba(0,0,0,0.25)',
          }}
        />
      ))}
    </div>
  )
}
