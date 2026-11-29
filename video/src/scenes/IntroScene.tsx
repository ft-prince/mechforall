// Title card: the title drops in, the tagline lands with the VO, Clacky looks on, one quiet line of facts.
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { Backdrop } from '../components/Backdrop'
import { RisoTitle, Sticker, Tagline } from '../components/Brand'
import { Clacky } from '../components/Clacky'
import { edit } from '../lib/data'
import { C, F } from '../lib/theme'

export function IntroScene() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const voFrame = Math.round(edit.introVoAt * fps)
  const facts = interpolate(frame, [voFrame + 40, voFrame + 56], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill>
      <Backdrop drift={frame / (fps * 6)} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 46, paddingBottom: 40 }}>
        <RisoTitle frame={frame} size={250} delay={4} />
        <Tagline frame={frame} words={['every', 'keyboard', 'deserves', 'a', 'little', 'thock.']} delay={voFrame} size={78} perWord={7} />
        <p style={{ margin: 0, fontFamily: F.tech, fontSize: 30, color: C.inkSoft, opacity: facts }}>16 + 4 voices · 0 samples · any brand</p>
      </AbsoluteFill>
      <Sticker frame={frame} delay={18} rotate={0} style={{ left: 1560, top: 700 }}>
        <Clacky size={190} frame={frame} lookX={-0.8} />
      </Sticker>
    </AbsoluteFill>
  )
}
