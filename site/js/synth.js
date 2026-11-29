'use strict'
// Web port of macos/Synth.swift + Recipes.swift: same recipes, same DSP, rendered into AudioBuffers on demand.

const SR = 44100
const VARIANTS = 8
const PEAK = 0.6
const ATTACK = 0.0004
const FADE_OUT = 0.004
const MAX_SECONDS = 1.2
const SWEEP_SECONDS = 0.03
const PENTATONIC = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2]

const N = (freq, q, decay, level, delay = 0) => ({ freq, q, decay, level, delay })
const T = (freq, decay, level, sweep = 1, wave = 'sine') => ({ freq, decay, level, sweep, wave })

const VOICES = {
  thock: { name: 'Creamy Thock', family: 'thocky', layers: [N(2200, 0.8, 0.0015, 0.45), N(260, 2.5, 0.022, 1, 0.001), N(700, 3, 0.01, 0.35, 0.001)], tones: [T(180, 0.018, 0.35), T(420, 0.012, 0.15)], upLevel: 0.35, upPitch: 1.5, lowpass: 4000 },
  marble: { name: 'Marble Thock', family: 'thocky', layers: [N(3200, 2, 0.002, 0.5), N(190, 4, 0.03, 1, 0.0008), N(900, 5, 0.006, 0.3, 0.0008)], tones: [T(140, 0.025, 0.4), T(1850, 0.008, 0.12)], upLevel: 0.3, upPitch: 1.6, lowpass: 5000, spread: 0.04 },
  topre: { name: 'Topre Dome', family: 'thocky', layers: [N(1200, 1, 0.004, 0.2), N(330, 1.5, 0.02, 1, 0.002)], tones: [T(250, 0.025, 0.6, 0.85)], upLevel: 0.45, upPitch: 1.3, lowpass: 2800, spread: 0.05 },
  silent: { name: 'Silent Linear', family: 'thocky', layers: [N(1500, 0.7, 0.001, 0.2), N(300, 1.2, 0.008, 1)], tones: [], upLevel: 0.2, upPitch: 1.2, lowpass: 1500, spread: 0.05 },
  holy: { name: 'Holy Bump', family: 'thocky', layers: [N(2800, 3, 0.0025, 0.7), N(280, 3, 0.02, 1, 0.006), N(1400, 4, 0.006, 0.3, 0.006)], tones: [T(210, 0.02, 0.3)], upLevel: 0.5, upPitch: 1.4, lowpass: 6000 },
  tactile: { name: 'Tactile Bump', family: 'clacky', layers: [N(1800, 1.5, 0.002, 0.35), N(450, 2.5, 0.015, 1, 0.01), N(1600, 1, 0.0015, 0.4, 0.01)], tones: [T(300, 0.012, 0.2)], upLevel: 0.4, upPitch: 1.3, lowpass: 7000 },
  clack: { name: 'Clacky ABS', family: 'clacky', layers: [N(4200, 0.9, 0.0012, 0.9), N(1100, 4, 0.012, 1, 0.0008), N(2300, 5, 0.007, 0.4, 0.0008)], tones: [T(1350, 0.009, 0.2)], upLevel: 0.45, upPitch: 1.25, lowpass: 11000, spread: 0.08 },
  laptop: { name: 'Laptop Scissor', family: 'clacky', layers: [N(4500, 1.5, 0.0008, 1), N(2200, 4, 0.003, 0.4)], tones: [], upLevel: 0.3, upPitch: 1.15, lowpass: 12000, spread: 0.05 },
  clicky: { name: 'Clicky Blue', family: 'clicky', layers: [N(5200, 7, 0.0035, 1), N(3000, 1, 0.001, 0.5), N(800, 3, 0.012, 0.8, 0.016), N(3600, 1, 0.001, 0.4, 0.016)], tones: [T(5800, 0.004, 0.3)], upLevel: 0.55, upPitch: 1.1, lowpass: 12000, spread: 0.05 },
  buckling: { name: 'Buckling Spring', family: 'clicky', layers: [N(3500, 1, 0.0015, 0.8), N(600, 2, 0.02, 1, 0.004), N(180, 2, 0.03, 0.5, 0.004)], tones: [T(2650, 0.06, 0.25), T(3900, 0.045, 0.12)], upLevel: 0.5, upPitch: 1.1, lowpass: 10000, spread: 0.04 },
  typewriter: { name: 'Typewriter', family: 'clicky', layers: [N(2600, 1.2, 0.003, 1), N(350, 2, 0.035, 0.8, 0.002), N(1200, 2, 0.015, 0.4, 0.004)], tones: [T(1870, 0.05, 0.22), T(2930, 0.04, 0.15), T(4470, 0.03, 0.08)], upLevel: 0.3, upPitch: 1.3, lowpass: 9000, spread: 0.07, bell: [T(2093, 0.45, 1), T(4186, 0.25, 0.3), T(6279, 0.15, 0.1)] },
  bubble: { name: 'Bubble Pop', family: 'silly', layers: [N(3000, 1, 0.0008, 0.25)], tones: [T(520, 0.045, 1, 1.8)], upLevel: 0.25, upPitch: 1.5, lowpass: 8000, scale: PENTATONIC },
  raindrop: { name: 'Raindrop', family: 'silly', layers: [N(6000, 1, 0.0005, 0.15)], tones: [T(900, 0.03, 1, 2.2)], upLevel: 0.15, upPitch: 1.4, lowpass: 9000, spread: 0.25 },
  xylophone: { name: 'Toy Xylophone', family: 'silly', layers: [N(2500, 1, 0.001, 0.3)], tones: [T(523, 0.18, 1), T(523 * 3.93, 0.05, 0.35)], upLevel: 0.15, upPitch: 1.2, lowpass: 9000, scale: PENTATONIC, upLayersOnly: true },
  blip: { name: '8-bit Blip', family: 'silly', layers: [], tones: [T(440, 0.04, 1, 1.5, 'square')], upLevel: 0.2, upPitch: 2, lowpass: 6000, scale: PENTATONIC },
  cardboard: { name: 'Cardboard Box', family: 'silly', layers: [N(150, 1.2, 0.03, 1), N(450, 0.8, 0.012, 0.6), N(1800, 0.6, 0.004, 0.3)], tones: [], upLevel: 0.25, upPitch: 1.3, lowpass: 2200, spread: 0.1 },
}
const MOUSE_VOICE = { layers: [N(3800, 2, 0.0012, 1), N(1400, 3, 0.006, 0.6)], tones: [T(2100, 0.004, 0.2)], upLevel: 0.6, upPitch: 1.2, lowpass: 11000 }

const CLASS_PITCH = { normal: 1, big: 0.85, space: 0.7, enter: 0.85 }
const CLASS_DECAY = { normal: 1, big: 1.3, space: 1.6, enter: 1.3 }
const CLASS_RATTLE = { big: 0.009, space: 0.014, enter: 0.009 }

function keyClass(code) {
  if (code === 49) return 'space'
  if (code === 36 || code === 76) return 'enter'
  return [51, 117, 48, 56, 60, 57].includes(code) ? 'big' : 'normal'
}
const variantOf = (code) => Math.floor(((code * 2654435761) >>> 0) / 65536) % VARIANTS

// ---------- DSP ----------

function rng(seed) { // mulberry32 → [-1, 1)
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1
  }
}

function bandpass(freq, q) { // RBJ, 0 dB peak gain
  const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR
  const alpha = Math.sin(w) / (2 * q)
  const a0 = 1 + alpha
  const b0 = alpha / a0, b2 = -alpha / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - alpha) / a0
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  return (x) => {
    const y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
    x2 = x1; x1 = x; y2 = y1; y1 = y
    return y
  }
}

const envelope = (t, decay) => (t < 0 ? 0 : Math.min(t / ATTACK, 1) * Math.exp(-t / decay))
const osc = (phase, wave) => wave === 'square' ? (Math.sin(phase) >= 0 ? 1 : -1) : wave === 'triangle' ? (2 / Math.PI) * Math.asin(Math.sin(phase)) : Math.sin(phase)

function addNormalized(mix, layer, peak) {
  let max = 0
  for (const x of layer) max = Math.max(max, Math.abs(x))
  if (max > 0) for (let i = 0; i < mix.length; i++) mix[i] += (layer[i] / max) * peak
}

function render(r, { pitch, decayScale, level, rattle, bell = [], withTones = true, seed }) {
  const layers = [...r.layers]
  if (rattle && layers[0]) layers.push({ ...layers[0], level: layers[0].level * 0.35, delay: rattle })
  const tones = withTones ? r.tones : []
  const longest = Math.max(0.05, ...layers.map((l) => l.delay + l.decay * decayScale), ...tones.map((t) => t.decay * decayScale), ...bell.map((t) => t.decay))
  const count = Math.floor(Math.min(longest * 7 + 0.01, MAX_SECONDS) * SR)
  const noise = rng(seed)
  const mix = new Float64Array(count)

  for (const l of layers) {
    const filter = bandpass(l.freq * pitch, l.q)
    const decay = l.decay * decayScale
    const out = new Float64Array(count)
    for (let i = 0; i < count; i++) out[i] = filter(noise() * envelope(i / SR - l.delay, decay))
    addNormalized(mix, out, l.level)
  }
  const addTone = (t, p, ds) => {
    let phase = 0
    for (let i = 0; i < count; i++) {
      const time = i / SR
      phase += (2 * Math.PI * t.freq * p * (1 + (t.sweep - 1) * Math.min(time / SWEEP_SECONDS, 1))) / SR
      mix[i] += osc(phase, t.wave) * envelope(time, t.decay * ds) * t.level
    }
  }
  for (const t of tones) addTone(t, pitch, decayScale)
  for (const t of bell) addTone(t, 1, 1) // bell stays in tune

  const a = 1 - Math.exp((-2 * Math.PI * r.lowpass) / SR)
  const fadeStart = count - Math.floor(FADE_OUT * SR)
  let y = 0, max = 0
  for (let i = 0; i < count; i++) {
    y += a * (mix[i] - y)
    mix[i] = i < fadeStart ? y : (y * (count - i)) / (count - fadeStart)
    max = Math.max(max, Math.abs(mix[i]))
  }
  const out = new Float32Array(count)
  const gain = max > 0 ? (PEAK * level) / max : 0
  for (let i = 0; i < count; i++) out[i] = mix[i] * gain
  return out
}

function renderKey(id, code, isDown) {
  const r = VOICES[id] ?? VOICES.thock
  const cls = keyClass(code), v = variantOf(code)
  const base = r.scale ? r.scale[v % r.scale.length] : 1 + (r.spread ?? 0.06) * ((v / (VARIANTS - 1)) * 2 - 1)
  return render(r, {
    pitch: base * CLASS_PITCH[cls] * (isDown ? 1 : r.upPitch),
    decayScale: CLASS_DECAY[cls] * (isDown ? 1 : 0.6),
    level: isDown ? 1 : r.upLevel,
    rattle: CLASS_RATTLE[cls],
    bell: isDown && cls === 'enter' ? r.bell ?? [] : [],
    withTones: isDown || !r.upLayersOnly,
    seed: (v + 1) * 2654435761 + Object.keys(CLASS_PITCH).indexOf(cls),
  })
}

const MOUSE_PITCH = { left: 1, right: 0.9, middle: 0.8 }
function renderMouse(button, isDown) {
  const r = MOUSE_VOICE
  return render(r, { pitch: (MOUSE_PITCH[button] ?? 1) * (isDown ? 1 : r.upPitch), decayScale: isDown ? 1 : 0.6, level: isDown ? 1 : r.upLevel, seed: 101 })
}

/** "ba-dum-tss" for the meme deck: two toms and a hat. Original, synthesized, royalty-free. */
function renderRimshot() {
  const count = Math.floor(0.95 * SR)
  const out = new Float32Array(count)
  const noise = rng(7)
  const hit = (start, freq, decay, level) => {
    let phase = 0
    for (let i = Math.floor(start * SR); i < count; i++) {
      const t = i / SR - start
      phase += (2 * Math.PI * freq * (1 + 0.6 * Math.exp(-t / 0.02))) / SR
      out[i] += Math.sin(phase) * envelope(t, decay) * level
    }
  }
  hit(0, 190, 0.09, 0.5)
  hit(0.16, 140, 0.12, 0.55)
  const hat = bandpass(7500, 0.8)
  for (let i = Math.floor(0.36 * SR); i < count; i++) out[i] += hat(noise()) * envelope(i / SR - 0.36, 0.16) * 1.6
  let max = 0
  for (const x of out) max = Math.max(max, Math.abs(x))
  return out.map((x) => (x / max) * PEAK)
}

// ---------- playback ----------

const Sound = (() => {
  let ctx = null, master = null, room = null
  const cache = new Map()

  function impulse() { // tiny desk-room reflection, generated
    const len = Math.floor(0.22 * SR)
    const buf = ctx.createBuffer(2, len, SR)
    const noise = rng(42)
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = noise() * Math.pow(1 - i / len, 3) * 0.5
    }
    return buf
  }

  function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) return false
      ctx = new AC({ sampleRate: SR })
      master = ctx.createGain()
      master.gain.value = 0.9
      master.connect(ctx.destination)
      const verb = ctx.createConvolver()
      verb.buffer = impulse()
      room = ctx.createGain()
      room.gain.value = 0.12
      room.connect(verb).connect(master)
    }
    if (ctx.state !== 'running') ctx.resume() // also recovers iOS Safari's 'interrupted' state after calls / app switches
    return true
  }

  function bufferFor(key, makeSamples) {
    if (!cache.has(key)) {
      const samples = makeSamples()
      const buf = ctx.createBuffer(1, samples.length, SR)
      buf.copyToChannel(samples, 0)
      cache.set(key, buf)
    }
    return cache.get(key)
  }

  /** pan -1..1, wobble = max pitch drift (0.03 = ±3%) */
  function play(key, makeSamples, opts = {}) {
    if (!ctx) return
    if (ctx.state !== 'running') { ctx.resume().then(() => start(key, makeSamples, opts)).catch(() => {}); return } // first sound after unlock isn't lost
    start(key, makeSamples, opts)
  }

  function start(key, makeSamples, { pan = 0, wobble = 0.03, gain = 1 } = {}) {
    const src = ctx.createBufferSource()
    src.buffer = bufferFor(key, makeSamples)
    src.playbackRate.value = 1 + (Math.random() * 2 - 1) * wobble
    const g = ctx.createGain()
    g.gain.value = gain * (0.85 + Math.random() * 0.15)
    const p = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    if (p) { p.pan.value = Math.max(-1, Math.min(1, pan)); src.connect(g).connect(p).connect(master); p.connect(room) } else src.connect(g).connect(master)
    src.start()
  }

  return {
    unlock,
    get isOn() { return ctx?.state === 'running' },
    key: (voice, code, isDown, pan) => play(`k/${voice}/${keyClass(code)}/${variantOf(code)}/${isDown}`, () => renderKey(voice, code, isDown), { pan }),
    mouse: (button, isDown) => play(`m/${button}/${isDown}`, () => renderMouse(button, isDown), { pan: 0.55 }),
    rimshot: () => play('rimshot', renderRimshot, { wobble: 0, gain: 0.9 }),
  }
})()
