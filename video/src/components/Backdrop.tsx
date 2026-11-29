// Paper desk behind everything: dot grid, two soft riso glows, print grain.
import { AbsoluteFill } from 'remotion'
import { C, paperBackground } from '../lib/theme'

const GRAIN = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .3  0 0 0 0 .26  0 0 0 0 .2  0 0 0 .14 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`

export function Backdrop({ drift = 0 }: { drift?: number }) {
  return (
    <AbsoluteFill style={{ background: paperBackground(16) }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(60% 70% at ${18 + drift * 4}% 85%, ${C.butter}cc, transparent 70%),
                       radial-gradient(55% 65% at ${86 - drift * 4}% 12%, ${C.pink}99, transparent 70%),
                       radial-gradient(40% 50% at 92% 95%, ${C.mintSoft}88, transparent 70%)`,
        }}
      />
      <Grain />
    </AbsoluteFill>
  )
}

export function Grain() {
  return <AbsoluteFill style={{ backgroundImage: GRAIN, opacity: 0.55, mixBlendMode: 'multiply', pointerEvents: 'none' }} />
}
