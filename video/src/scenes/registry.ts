// Scene order for the demo. Each scene runs back-to-back; a sticker wipe covers every boundary.
// To add a beat (e.g. a phone shot of the landing page), write a scene component and insert it here;
// if it has its own VO line, add the line to story/story.mjs and its placement to audio/build-vo.mjs.
import type { ComponentType } from 'react'
import { edit, timeline } from '../lib/data'
import { AppScene } from './AppScene'
import { IntroScene } from './IntroScene'
import { OutroScene } from './OutroScene'

export interface SceneDef {
  id: string
  seconds: number
  Component: ComponentType
}

export const SCENES: SceneDef[] = [
  { id: 'intro', seconds: edit.intro, Component: IntroScene },
  { id: 'app', seconds: timeline.capture.duration, Component: AppScene },
  { id: 'outro', seconds: edit.outro, Component: OutroScene },
]

/** Start frame of every scene, plus the total, using one rounding rule everywhere. */
export function sceneFrames(fps: number): { id: string; from: number; frames: number }[] {
  let from = 0
  return SCENES.map((s) => {
    const frames = Math.round(s.seconds * fps)
    const out = { id: s.id, from, frames }
    from += frames
    return out
  })
}

export const totalFrames = (fps: number): number => sceneFrames(fps).reduce((sum, s) => sum + s.frames, 0)
