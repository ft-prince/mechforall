// Screen-Studio-style camera: logged cues set a target (fit a rect, or follow the cursor), and a critically
// damped spring eases zoom + pan toward it every frame. Precomputed once, so every frame is deterministic.
import { edit, eventsOf, timeline, type Rect } from './data'
import { cursorAt } from './cursor'

export const WINDOW = { w: timeline.capture.width, h: timeline.capture.height }
/** css px → output px at zoom 1 (whole window visible with a margin of background). */
export const BASE_SCALE = 1.15

const FIT_W = 0.9
const FIT_H = 0.86
const DEFAULT_MAX_ZOOM = 2.0
const FOLLOW_WEIGHT = 0.6 // how much the cursor pulls the frame when following
const OMEGA_ZOOM = 4.2 // spring stiffness (rad/s); ~1 s to settle
const OMEGA_PAN = 4.6
const BLUR_PER_SPEED = 0.5
const MAX_BLUR_PX = 1.2

export type CameraState = { z: number; cx: number; cy: number; blur: number }

const cues = eventsOf('cam')

function fitZoom(rect: Rect, maxZoom: number): number {
  const z = Math.min((edit.width * FIT_W) / (BASE_SCALE * rect.w), (edit.height * FIT_H) / (BASE_SCALE * rect.h))
  return Math.max(1, Math.min(maxZoom, z))
}

/** Keep the view inside the window once zoomed past the margins. */
function clampCenter(c: number, z: number, size: number, frame: number): number {
  const half = frame / (2 * BASE_SCALE * z)
  if (half >= size / 2) return size / 2
  return Math.max(half, Math.min(size - half, c))
}

function targetAt(t: number): { z: number; cx: number; cy: number } {
  let cue: (typeof cues)[number] | undefined
  for (const c of cues) {
    if (c.t > t) break
    cue = c
  }
  if (!cue || cue.full || !cue.rect) return { z: 1, cx: WINDOW.w / 2, cy: WINDOW.h / 2 }
  const r = cue.rect
  const z = cue.zoom ?? fitZoom(r, cue.maxZoom ?? DEFAULT_MAX_ZOOM)
  let cx = r.x + r.w / 2
  let cy = r.y + r.h / 2
  if (cue.follow) {
    const p = cursorAt(t)
    cx += (p.x - cx) * FOLLOW_WEIGHT
    cy += (p.y - cy) * FOLLOW_WEIGHT
  }
  return { z, cx: clampCenter(cx, z, WINDOW.w, edit.width), cy: clampCenter(cy, z, WINDOW.h, edit.height) }
}

function spring(x: number, v: number, target: number, omega: number, dt: number): [number, number] {
  // semi-implicit critically damped step
  const a = -2 * omega * v - omega * omega * (x - target)
  const nv = v + a * dt
  return [x + nv * dt, nv]
}

function build(): CameraState[] {
  const fps = edit.fps
  const frames = Math.ceil(timeline.capture.duration * fps) + 1
  const SUB = 4 // substeps per frame keep the spring stable and smooth
  const dt = 1 / fps / SUB
  let lz = 0, vz = 0, cx = WINDOW.w / 2, vx = 0, cy = WINDOW.h / 2, vy = 0
  const out: CameraState[] = []
  for (let f = 0; f < frames; f++) {
    const prev = { lz, cx, cy }
    for (let s = 0; s < SUB; s++) {
      const target = targetAt((f + s / SUB) / fps)
      ;[lz, vz] = spring(lz, vz, Math.log(target.z), OMEGA_ZOOM, dt)
      ;[cx, vx] = spring(cx, vx, target.cx, OMEGA_PAN, dt)
      ;[cy, vy] = spring(cy, vy, target.cy, OMEGA_PAN, dt)
    }
    const z = Math.exp(lz)
    // apparent screen speed (fraction of frame per frame) drives a touch of motion blur
    const panPx = Math.hypot(cx - prev.cx, cy - prev.cy) * BASE_SCALE * z
    const zoomPx = Math.abs(lz - prev.lz) * edit.width * 0.5
    const blur = Math.min(MAX_BLUR_PX, ((panPx + zoomPx) / 10) * BLUR_PER_SPEED)
    out.push({ z, cx, cy, blur: blur < 0.3 ? 0 : blur })
  }
  return out
}

export const cameraTrack = build()

export const cameraAt = (frame: number): CameraState =>
  cameraTrack[Math.max(0, Math.min(cameraTrack.length - 1, frame))]

/** Window css point → output pixel, for a camera state. */
export function project(p: { x: number; y: number }, cam: CameraState): { x: number; y: number } {
  const s = BASE_SCALE * cam.z
  return { x: edit.width / 2 + (p.x - cam.cx) * s, y: edit.height / 2 + (p.y - cam.cy) * s }
}
