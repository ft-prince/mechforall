// End card: app icon + logo, download pill, platforms, signature.
import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { Backdrop } from '../components/Backdrop'
import { RisoTitle, Tagline } from '../components/Brand'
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
      <AbsoluteFill style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 80, paddingBottom: 40 }}>
        <Img
          src={staticFile('img/app-icon.png')}
          style={{ width: 360, height: 360, transform: `scale(${icon}) rotate(${(1 - icon) * -25 - 4}deg)`, filter: 'drop-shadow(0 18px 30px rgba(40,30,20,0.3))' }}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 34, alignItems: 'flex-start' }}>
          <RisoTitle frame={frame} size={190} delay={12} />
          <Tagline frame={frame} words={['every', 'keyboard', 'deserves', 'a', 'little', 'thock.']} delay={30} size={58} perWord={3} />
          <div
            style={{
              marginTop: 14, padding: '20px 40px', background: C.tomato, color: C.cream, borderRadius: 20,
              boxShadow: POP(8), fontFamily: F.display, fontSize: 46, transform: `scale(${pill}) rotate(0deg)`,
            }}
          >
            download free
          </div>
        </div>
      </AbsoluteFill>
      <p style={{ position: 'absolute', left: 0, right: 0, bottom: 120, margin: 0, textAlign: 'center', fontFamily: F.tech, fontSize: 32, color: C.inkSoft, opacity: sign }}>
        macOS · Windows · free
      </p>
      <p style={{ position: 'absolute', left: 0, right: 0, bottom: 58, margin: 0, textAlign: 'center', fontFamily: F.hand, fontSize: 40, color: C.inkSoft, opacity: sign }}>
        made at the desk of <span style={{ color: C.redInk, textDecoration: 'underline' }}>ftprince.in</span>
      </p>
    </AbsoluteFill>
  )
}
