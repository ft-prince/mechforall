// End card: app icon + logo, platform stickers, download pill, signature.
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Backdrop } from '../components/Backdrop'
import { Belt } from '../components/Belt'
import { RisoTitle, Sticker, Tagline, Tape } from '../components/Brand'
import { C, F, POP } from '../lib/theme'

export function OutroScene() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const icon = spring({ frame: frame - 6, fps, config: { damping: 9, stiffness: 150 } })
  const pill = spring({ frame: frame - 70, fps, config: { damping: 10, stiffness: 180 } })
  const sign = interpolate(frame, [110, 130], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill>
      <Backdrop drift={frame / (fps * 6)} />
      <Belt offset={frame * 2.4 + 700} />
      <AbsoluteFill style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 80, paddingBottom: 40 }}>
        <Img
          src={staticFile('img/app-icon.png')}
          style={{ width: 360, height: 360, transform: `scale(${icon}) rotate(${(1 - icon) * -25 - 4}deg)`, filter: 'drop-shadow(10px 14px 0 rgba(30,27,24,0.9))' }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 34, alignItems: 'flex-start' }}>
          <RisoTitle frame={frame} size={190} delay={12} />
          <Tagline frame={frame} words={['every', 'keyboard', 'deserves', 'a', 'little', 'thock.']} delay={30} size={58} perWord={3} />
          <div
            style={{
              marginTop: 14, padding: '20px 40px', background: C.tomato, color: C.cream, border: `4px solid ${C.ink}`, borderRadius: 20,
              boxShadow: POP(8), fontFamily: F.display, fontSize: 46, transform: `scale(${pill}) rotate(${(1 - pill) * 8 - 1.5}deg)`,
            }}
          >
            download free
          </div>
        </div>
      </AbsoluteFill>
      <Sticker frame={frame} delay={88} rotate={-7} style={{ left: 1290, top: 845 }}>
        <Tape color={C.mintSoft} size={34}>macOS ✓</Tape>
      </Sticker>
      <Sticker frame={frame} delay={98} rotate={5} style={{ left: 1530, top: 860 }}>
        <Tape color={C.sky} size={34}>Windows ✓</Tape>
      </Sticker>
      <p style={{ position: 'absolute', left: 0, right: 0, bottom: 58, margin: 0, textAlign: 'center', fontFamily: F.hand, fontSize: 40, color: C.inkSoft, opacity: sign }}>
        made at the desk of <span style={{ color: C.redInk, textDecoration: 'underline' }}>ftprince.in</span>
      </p>
    </AbsoluteFill>
  )
}
