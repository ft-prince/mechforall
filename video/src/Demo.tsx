// The whole film: scenes from the registry back-to-back (straight cuts), soundtrack.
import { AbsoluteFill, Sequence, useVideoConfig } from 'remotion'
import { Soundtrack } from './components/Soundtrack'
import { loadBrandFonts } from './lib/fonts'
import { C } from './lib/theme'
import { SCENES, sceneFrames } from './scenes/registry'

loadBrandFonts()

export function Demo() {
  const { fps } = useVideoConfig()
  const layout = sceneFrames(fps)
  const wipeFrames = layout.slice(1).map((s) => s.from)
  const appFrom = layout.find((s) => s.id === 'app')?.from ?? 0
  return (
    <AbsoluteFill style={{ background: C.paper }}>
      {SCENES.map(({ id, Component }, i) => (
        <Sequence key={id} from={layout[i].from} durationInFrames={layout[i].frames} name={id}>
          <Component />
        </Sequence>
      ))}
      <Soundtrack fps={fps} appFrom={appFrom} wipeFrames={wipeFrames} />
    </AbsoluteFill>
  )
}
