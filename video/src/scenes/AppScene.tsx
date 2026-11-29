// The captured walkthrough: framed window + camera, synthetic cursor, captions, shortcut keycaps, meme deck.
// Frame 0 of this scene = the first captured frame.
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from 'remotion'
import { AppWindow } from '../components/AppWindow'
import { Backdrop } from '../components/Backdrop'
import { Belt } from '../components/Belt'
import { Caption, type Corner } from '../components/Caption'
import { ComboKeys } from '../components/ComboKeys'
import { Cursor } from '../components/Cursor'
import { MemeDeck } from '../components/MemeDeck'
import { cameraAt } from '../lib/camera'
import { edit, eventsOf, timeline } from '../lib/data'

/** Where each beat's caption sits, chosen so it never covers what the camera is showing. */
const CAPTION_CORNERS: Record<string, Corner> = {
  type: 'bl', shop: 'bl', mouse: 'bl', mixer: 'tl', tricks: 'tl', deck: 'bl', stats: 'tr',
}
const CAPTION_LEAD_S = 0.1
const CAPTION_TAIL_S = 0.9
const BELT_STEP_PX = 9
const BELT_EASE_S = 0.35

const inputs = timeline.events.filter((e) => (e.type === 'key' || e.type === 'mouse') && e.down)

function beltOffset(t: number): number {
  let px = 0
  for (const e of inputs) {
    if (e.t > t) break
    const p = Math.min(1, (t - e.t) / BELT_EASE_S)
    px += BELT_STEP_PX * (1 - (1 - p) ** 3)
  }
  return px
}

function captionWindows(fps: number) {
  const cues = edit.cues
  return timeline.story.beats
    .filter((b) => b.caption && CAPTION_CORNERS[b.id])
    .map((b) => {
      const i = cues.findIndex((c) => c.id === b.id)
      const cue = cues[i]
      const next = cues[i + 1]
      const start = cue.start - edit.intro - CAPTION_LEAD_S
      const end = Math.min(cue.start + cue.duration + CAPTION_TAIL_S, next ? next.start - 0.2 : Infinity) - edit.intro
      return { id: b.id, lines: b.caption as string[], from: Math.round(start * fps), frames: Math.round((end - start) * fps) }
    })
}

export function AppScene() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const cam = cameraAt(frame)
  return (
    <AbsoluteFill>
      <Backdrop />
      <Belt offset={beltOffset(t)} />
      <AppWindow cam={cam} />
      <Cursor t={t} cam={cam} />
      <MemeDeck t={t} />
      {eventsOf('chord').map((c) => (
        <ComboKeys key={c.t} keys={c.keys} frame={frame - Math.round(c.t * fps)} />
      ))}
      {captionWindows(fps).map((c) => (
        <Sequence key={c.id} from={c.from} durationInFrames={c.frames} layout="none">
          <CaptionAt lines={c.lines} frames={c.frames} corner={CAPTION_CORNERS[c.id]} />
        </Sequence>
      ))}
    </AbsoluteFill>
  )
}

function CaptionAt({ lines, frames, corner }: { lines: string[]; frames: number; corner: Corner }) {
  const frame = useCurrentFrame()
  return <Caption lines={lines} frame={frame} durationFrames={frames} corner={corner} tilt={corner.endsWith('l') ? -3 : 3} />
}
