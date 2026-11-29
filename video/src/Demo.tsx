// The whole film: scenes from the registry back-to-back, sticker wipes over the cuts, soundtrack.
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import { Soundtrack } from './components/Soundtrack'
import { StickerWipe } from './components/StickerWipe'
import { loadBrandFonts } from './lib/fonts'
import { SCENES, sceneFrames } from './scenes/registry'

loadBrandFonts()

const WIPE_S = 1.0

export function Demo() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const layout = sceneFrames(fps)
  const wipeFrames = layout.slice(1).map((s) => s.from)
  const half = (WIPE_S * fps) / 2
  const wipe = wipeFrames.find((w) => Math.abs(frame - w) < half)
  const appFrom = layout.find((s) => s.id === 'app')?.from ?? 0
  return (
    <AbsoluteFill style={{ background: '#f4ecdc' }}>
      {SCENES.map(({ id, Component }, i) => (
        <Sequence key={id} from={layout[i].from} durationInFrames={layout[i].frames} name={id}>
          <Component />
        </Sequence>
      ))}
      {wipe !== undefined && <StickerWipe progress={(frame - (wipe - half)) / (2 * half)} />}
      <Soundtrack fps={fps} appFrom={appFrom} wipeFrames={wipeFrames} />
    </AbsoluteFill>
  )
}
