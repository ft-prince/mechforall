import { Composition } from 'remotion'
import { Demo } from './Demo'
import { edit } from './lib/data'
import { totalFrames } from './scenes/registry'

export function Root() {
  return (
    <Composition
      id="MechForAllDemo"
      component={Demo}
      durationInFrames={totalFrames(edit.fps)}
      fps={edit.fps}
      width={edit.width}
      height={edit.height}
    />
  )
}
