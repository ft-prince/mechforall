// Audio: full-length VO track on top, synth clicks under it (ducked while anyone talks), meme clips at
// full level when they fire, and a paper swish on each sticker wipe.
import { Audio, Sequence, interpolate, staticFile } from 'remotion'
import { edit, eventsOf, memeOf } from '../lib/data'

const SFX_LEVEL = 0.62
const SFX_UNDER_VO = 0.3
const SFX_UNDER_MEME = 0.18
const RAMP_S = 0.15
const SWISH_LEVEL = 0.35

type Interval = [number, number]

/** 0..1 how much an interval list covers time t, with soft ramps at the edges. */
function coverage(t: number, intervals: Interval[]): number {
  let best = 0
  for (const [a, b] of intervals) {
    const k = interpolate(t, [a - RAMP_S, a, b, b + RAMP_S], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
    best = Math.max(best, k)
  }
  return best
}

interface SoundtrackProps {
  fps: number
  appFrom: number // frame where the captured footage starts
  wipeFrames: number[] // centre frame of every wipe
}

export function Soundtrack({ fps, appFrom, wipeFrames }: SoundtrackProps) {
  const appStart = appFrom / fps
  const memes = eventsOf('moment')
    .map((m) => ({ at: appStart + m.t, meme: memeOf(m.id) }))
    .filter((m): m is { at: number; meme: NonNullable<ReturnType<typeof memeOf>> } => Boolean(m.meme))
  const voIntervals: Interval[] = edit.cues.map((c) => [c.start, c.start + c.duration])
  const memeIntervals: Interval[] = memes.map(({ at, meme }) => [at, at + meme.clip.end - meme.clip.start])

  const sfxVolume = (f: number) => {
    const t = appStart + f / fps
    const vo = coverage(t, voIntervals)
    const meme = coverage(t, memeIntervals)
    return Math.min(SFX_LEVEL - (SFX_LEVEL - SFX_UNDER_VO) * vo, SFX_LEVEL - (SFX_LEVEL - SFX_UNDER_MEME) * meme)
  }

  return (
    <>
      <Audio src={staticFile('audio/vo.wav')} />
      <Sequence from={appFrom} name="sfx">
        <Audio src={staticFile('audio/sfx.wav')} volume={sfxVolume} />
      </Sequence>
      {memes.map(({ at, meme }) => (
        <Sequence key={meme.id + at} from={Math.round(at * fps)} name={`meme ${meme.id}`}>
          <Audio src={staticFile(meme.sound.replace(/\.mp3$/, '-clip.wav'))} />
        </Sequence>
      ))}
      {wipeFrames.map((f) => (
        <Sequence key={f} from={Math.max(0, f - Math.round(0.32 * fps))} name="swish">
          <Audio src={staticFile('audio/swish.wav')} volume={SWISH_LEVEL} />
        </Sequence>
      ))}
    </>
  )
}
