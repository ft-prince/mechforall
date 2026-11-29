// Title card: riso logo drops in, the tagline lands with the VO, hero stickers get slapped on.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { Backdrop } from '../components/Backdrop'
import { Belt } from '../components/Belt'
import { Burst, Hazard, RisoTitle, Stamp, Sticker, Tagline, Tape } from '../components/Brand'
import { Clacky } from '../components/Clacky'
import { edit } from '../lib/data'

export function IntroScene() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const voFrame = Math.round(edit.introVoAt * fps)
  return (
    <AbsoluteFill>
      <Backdrop drift={frame / (fps * 6)} />
      <Belt offset={frame * 2.4} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 46, paddingBottom: 40 }}>
        <RisoTitle frame={frame} size={250} delay={4} />
        <Tagline frame={frame} words={['every', 'keyboard', 'deserves', 'a', 'little', 'thock.']} delay={voFrame} size={78} perWord={7} />
      </AbsoluteFill>
      <Sticker frame={frame} delay={voFrame + 40} rotate={12} style={{ left: 1420, top: 150 }}>
        <Burst text={<>16 + 4<br />voices</>} />
      </Sticker>
      <Sticker frame={frame} delay={voFrame + 52} rotate={-8} style={{ left: 250, top: 170 }}>
        <Stamp>0 samples<br /><small style={{ fontSize: 19 }}>all synth</small></Stamp>
      </Sticker>
      <Sticker frame={frame} delay={voFrame + 64} rotate={-6} style={{ left: 300, top: 780 }}>
        <Tape>any brand ✓</Tape>
      </Sticker>
      <Sticker frame={frame} delay={18} rotate={0} style={{ left: 1560, top: 700 }}>
        <Clacky size={190} frame={frame} lookX={-0.8} />
      </Sticker>
      <Hazard offset={frame * 1.6} top={968} />
    </AbsoluteFill>
  )
}
