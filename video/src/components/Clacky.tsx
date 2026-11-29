// Clacky, the keycap mascot (same drawing as ui/index.html), with blink + bounce driven by the frame.
import { C } from '../lib/theme'

interface ClackyProps {
  size: number
  frame: number
  lookX?: number // -1..1
  mouth?: 'smile' | 'ooh'
}

export function Clacky({ size, frame, lookX = 0, mouth = 'smile' }: ClackyProps) {
  const blink = frame % 150 > 142 ? 0.12 : 1
  const squash = 1 + Math.sin(frame / 9) * 0.025
  const px = lookX * 3
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
      <ellipse cx="50" cy="94" rx="30" ry="4" fill="rgba(30,27,24,0.18)" />
      <g style={{ transform: `scale(${2 - squash}, ${squash})`, transformOrigin: '50px 92px' }} stroke={C.ink} strokeWidth="3.5" strokeLinejoin="round">
        <rect x="27" y="82" width="14" height="10" rx="5" fill={C.mustard} />
        <rect x="59" y="82" width="14" height="10" rx="5" fill={C.mustard} />
        <path d="M16 36 Q16 26 27 25 L73 25 Q84 26 84 36 L88 78 Q88 88 78 88 L22 88 Q12 88 12 78 Z" fill={C.mustard} />
        <rect x="23" y="18" width="54" height="50" rx="12" fill={C.butter} />
        <g stroke="none" style={{ transform: `scaleY(${blink})`, transformOrigin: '50px 41px' }}>
          <ellipse cx={40 + px} cy="41" rx="4.6" ry="6.2" fill={C.ink} />
          <ellipse cx={60 + px} cy="41" rx="4.6" ry="6.2" fill={C.ink} />
          <circle cx={38.4 + px} cy="38.6" r="1.7" fill="#fff" />
          <circle cx={58.4 + px} cy="38.6" r="1.7" fill="#fff" />
        </g>
        <ellipse cx="31" cy="52" rx="5.5" ry="3.2" fill={C.pink} stroke="none" />
        <ellipse cx="69" cy="52" rx="5.5" ry="3.2" fill={C.pink} stroke="none" />
        {mouth === 'smile'
          ? <path d="M45 53 Q50 58 55 53" fill="none" strokeWidth="2.6" strokeLinecap="round" />
          : <ellipse cx="50" cy="55" rx="4.4" ry="5.2" fill={C.ink} stroke="none" />}
      </g>
    </svg>
  )
}
