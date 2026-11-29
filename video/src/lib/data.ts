// Typed access to the generated capture timeline + edit cues (see capture/ and audio/build-vo.mjs).
import timelineJson from '../generated/timeline.json'
import editJson from '../generated/edit.json'

export type Point = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }

export type CaptureEvent =
  | { t: number; type: 'move'; t1: number; from: Point; to: Point }
  | { t: number; type: 'down'; x: number; y: number; drag?: boolean }
  | { t: number; type: 'up'; x: number; y: number }
  | { t: number; type: 'wheel'; x: number; y: number; dir: number }
  | { t: number; type: 'cam'; full?: boolean; rect?: Rect; zoom?: number; follow?: boolean; maxZoom?: number }
  | { t: number; type: 'beat'; id: string; vo: number }
  | { t: number; type: 'chord'; keys: string[] }
  | { t: number; type: 'moment'; id: string }
  | { t: number; type: 'key'; code: number; down: boolean; voice: string; audible: boolean }
  | { t: number; type: 'mouse'; button: string; down: boolean; voice: string; audible: boolean }
  | { t: number; type: 'scroll'; dir: number; voice: string; audible: boolean }

export type Meme = {
  id: string
  combo: string
  caption: string
  gif: string
  sound: string
  clip: { start: number; end: number }
}

export type StoryBeat = { id: string; text: string; caption: string[] | null }
export type Cue = { id: string; start: number; duration: number }

export const timeline = timelineJson as unknown as {
  capture: { width: number; height: number; dpr: number; fps: number; duration: number }
  story: { beats: StoryBeat[]; memes: Meme[] }
  events: CaptureEvent[]
}

export const edit = editJson as {
  fps: number
  width: number
  height: number
  intro: number
  outro: number
  introVoAt: number
  outroVoDelay: number
  total: number
  cues: Cue[]
}

export const eventsOf = <T extends CaptureEvent['type']>(type: T) =>
  timeline.events.filter((e): e is Extract<CaptureEvent, { type: T }> => e.type === type)

export const cueOf = (id: string) => edit.cues.find((c) => c.id === id)
export const memeOf = (id: string) => timeline.story.memes.find((m) => m.id === id)
