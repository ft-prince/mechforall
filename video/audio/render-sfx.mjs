// Renders the keyboard + mouse sound-effects track from the capture log, using the project's own synth
// (site/js/synth.js, a port of the native Synth/Recipes) so every click is the voice that was on screen.
// Output: public/audio/sfx.wav, aligned to the capture's first frame (Remotion offsets it into place).
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'
import { writeWav } from './wav.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const VIDEO_DIR = join(HERE, '..')
const REPO = join(VIDEO_DIR, '..')
const OUT_DIR = join(VIDEO_DIR, 'public', 'audio')
const SR = 44100
const KEY_GAIN = 0.8
const MOUSE_GAIN = 0.75
const MOUSE_PAN = 0.55
const PAN_WIDTH = 0.6 // left-hand keys sit left, right-hand keys right
const ROOM_SECONDS = 0.22
const TAIL_SECONDS = 1.5

function loadScript(file, globals, exportsExpr) {
  const context = vm.createContext({ Math, Float32Array, Float64Array, Object, Array, Number, ...globals })
  return vm.runInContext(`${readFileSync(file, 'utf8')}\n;(${exportsExpr})`, context, { filename: file })
}

const synth = loadScript(join(REPO, 'site/js/synth.js'), { window: {} }, '{ renderKey, renderMouse, render, N, T, rng }')
const layout = loadScript(join(REPO, 'ui/data.js'), { window: {} }, '{ KEY_ROWS }')

// Mouse voices, from windows/Core/Recipes.cs (MOUSE) and Synth.cs (Mouse): same numbers, JS renderer.
const { N, T } = synth
const MOUSE_VOICES = {
  office: { layers: [N(3800, 2, 0.0012, 1.0), N(1400, 3, 0.006, 0.6)], tones: [T(2100, 0.004, 0.2)], upLevel: 0.6, upPitch: 1.2, lowpass: 11000 },
  gamer: { layers: [N(6000, 1.5, 0.0007, 1.0), N(2800, 5, 0.004, 0.5)], tones: [T(3300, 0.003, 0.25)], upLevel: 0.7, upPitch: 1.1, lowpass: 14000 },
  silent: { layers: [N(900, 1, 0.003, 1.0)], tones: [], upLevel: 0.3, upPitch: 1.2, lowpass: 1800 },
  bubble: { layers: [N(3000, 1, 0.0008, 0.2)], tones: [T(700, 0.035, 1.0, 1.6)], upLevel: 0.3, upPitch: 1.4, lowpass: 8000 },
}
const BUTTON_PITCH = { left: 1, right: 0.9, middle: 0.8, back: 0.85, forward: 0.85 }
const SCROLL = { pitch: 1.5, decay: 0.35, level: 0.35 }

/** x position (0..1) of each key on the board, for stereo placement. */
function keyPans() {
  const pans = new Map()
  for (const row of layout.KEY_ROWS) {
    const width = row.reduce((sum, [, , w = 1]) => sum + w, 0)
    let x = 0
    for (const [, code, w = 1] of row) {
      if (!pans.has(code)) pans.set(code, ((x + w / 2) / width - 0.5) * 2 * PAN_WIDTH)
      x += w
    }
  }
  return pans
}

const cache = new Map()
const cached = (key, make) => {
  if (!cache.has(key)) cache.set(key, make())
  return cache.get(key)
}

function mouseSamples(voiceId, kind, button, down, variant) {
  const r = MOUSE_VOICES[voiceId] ?? MOUSE_VOICES.office
  const jitter = 1 + 0.02 * (variant - 1)
  return cached(`m/${voiceId}/${kind}/${button}/${down}/${variant}`, () => (kind === 'scroll'
    ? synth.render(r, { pitch: jitter * SCROLL.pitch, decayScale: SCROLL.decay, level: SCROLL.level, seed: variant + 101 })
    : synth.render(r, { pitch: jitter * (BUTTON_PITCH[button] ?? 1) * (down ? 1 : r.upPitch), decayScale: down ? 1 : 0.6, level: down ? 1 : r.upLevel, seed: variant + 101 })))
}

function main() {
  const timeline = JSON.parse(readFileSync(join(VIDEO_DIR, 'src', 'generated', 'timeline.json'), 'utf8'))
  const length = Math.ceil((timeline.capture.duration + TAIL_SECONDS) * SR)
  const dry = [new Float32Array(length), new Float32Array(length)]
  const send = [new Float32Array(length), new Float32Array(length)] // room send, convolved by ffmpeg below
  const pans = keyPans()
  const noise = synth.rng(2024)
  let placed = 0

  for (const e of timeline.events) {
    if (!['key', 'mouse', 'scroll'].includes(e.type) || !e.audible) continue
    const variant = Math.floor((noise() + 1) * 1.5) % 3
    const samples = e.type === 'key'
      ? cached(`k/${e.voice}/${e.code}/${e.down}`, () => synth.renderKey(e.voice, e.code, e.down))
      : mouseSamples(e.voice, e.type, e.button ?? 'left', e.down ?? true, variant)
    const pan = e.type === 'key' ? pans.get(e.code) ?? 0 : MOUSE_PAN
    const volume = e.type === 'key' ? (e.kv ?? 0.7) * KEY_GAIN : (e.mv ?? 0.6) * MOUSE_GAIN
    const gain = volume * (0.85 + ((noise() + 1) / 2) * 0.15)
    const rate = 1 + noise() * (e.wobble ?? 0.04) // pitch wobble, as the app's varispeed does
    mixIn(dry, send, samples, Math.round(e.t * SR), gain, pan, rate, e.room ?? 0.25)
    placed++
  }

  mkdirSync(OUT_DIR, { recursive: true })
  const dryFile = join(OUT_DIR, '_sfx-dry.wav')
  const sendFile = join(OUT_DIR, '_sfx-send.wav')
  const irFile = join(OUT_DIR, '_room-ir.wav')
  writeWav(dryFile, dry, SR)
  writeWav(sendFile, send, SR)
  writeWav(irFile, roomImpulse(), SR)
  // dry + convolved room send (the app's "room" knob), then a gentle limiter
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', dryFile, '-i', sendFile, '-i', irFile, '-filter_complex',
    '[1][2]afir=gtype=none:wet=1:dry=0[wet];[0][wet]amix=inputs=2:normalize=0:weights=1 0.35,alimiter=limit=0.89:level=false[out]',
    '-map', '[out]', '-ar', '48000', '-c:a', 'pcm_s16le', join(OUT_DIR, 'sfx.wav')])
  for (const f of [dryFile, sendFile, irFile]) rmSync(f)
  console.log(`sfx: ${placed} sounds, ${(length / SR).toFixed(1)}s → public/audio/sfx.wav`)
}

/** Adds a mono sample at `start`, resampled by `rate`, equal-power panned; room scales the reverb send. */
function mixIn(dry, send, samples, start, gain, pan, rate, room) {
  const angle = ((pan + 1) / 2) * (Math.PI / 2)
  const gl = Math.cos(angle) * gain
  const gr = Math.sin(angle) * gain
  const count = Math.floor(samples.length / rate)
  for (let i = 0; i < count; i++) {
    const at = start + i
    if (at < 0 || at >= dry[0].length) continue
    const pos = i * rate
    const j = Math.floor(pos)
    const frac = pos - j
    const s = samples[j] * (1 - frac) + (samples[j + 1] ?? 0) * frac
    dry[0][at] += s * gl
    dry[1][at] += s * gr
    send[0][at] += s * gl * room
    send[1][at] += s * gr * room
  }
}

/** Tiny desk-room reflection, same shape as the site's generated impulse. */
function roomImpulse() {
  const len = Math.floor(ROOM_SECONDS * SR)
  const noise = synth.rng(42)
  return [0, 1].map(() => {
    const d = new Float32Array(len)
    for (let i = 0; i < len; i++) d[i] = noise() * Math.pow(1 - i / len, 3) * 0.5
    return d
  })
}

main()
