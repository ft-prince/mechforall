// Lays the VO lines onto one full-length track that matches the final video from t = 0, so it can be
// swapped for a human / ElevenLabs take (same name, same length) and re-rendered without re-capturing.
// Inputs: audio/vo-lines/*.wav, src/generated/timeline.json. Outputs: audio/vo.wav, public/audio/vo.wav,
// src/generated/edit.json (cue list used by Remotion for captions + ducking).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BEATS, EDIT } from '../story/story.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const VIDEO_DIR = join(HERE, '..')
const LINES = join(HERE, 'vo-lines')
const timeline = JSON.parse(readFileSync(join(VIDEO_DIR, 'src', 'generated', 'timeline.json'), 'utf8'))
const { durations } = JSON.parse(readFileSync(join(LINES, 'durations.json'), 'utf8'))

const total = EDIT.intro + timeline.capture.duration + EDIT.outro
const captureBeats = new Map(timeline.events.filter((e) => e.type === 'beat').map((e) => [e.id, e.t + e.vo]))

const cues = BEATS.map((beat) => {
  const start = beat.id === 'intro' ? EDIT.introVoAt
    : beat.id === 'outro' ? EDIT.intro + timeline.capture.duration + EDIT.outroVoDelay
    : EDIT.intro + captureBeats.get(beat.id)
  if (!Number.isFinite(start)) throw new Error(`beat "${beat.id}" never happened in the capture`)
  return { id: beat.id, start: Number(start.toFixed(3)), duration: durations[beat.id] }
})

const inputs = cues.flatMap((c) => ['-i', join(LINES, `${c.id}.wav`)])
const delays = cues.map((c, i) => `[${i}]adelay=${Math.round(c.start * 1000)}:all=1[d${i}]`).join(';')
const mix = `${cues.map((_, i) => `[d${i}]`).join('')}amix=inputs=${cues.length}:normalize=0,apad=whole_dur=${total.toFixed(3)},atrim=0:${total.toFixed(3)}[out]`
const out = join(HERE, 'vo.wav')
execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs, '-filter_complex', `${delays};${mix}`, '-map', '[out]', '-ar', '48000', '-ac', '1', '-c:a', 'pcm_s16le', out])
mkdirSync(join(VIDEO_DIR, 'public', 'audio'), { recursive: true })
copyFileSync(out, join(VIDEO_DIR, 'public', 'audio', 'vo.wav'))

writeFileSync(join(VIDEO_DIR, 'src', 'generated', 'edit.json'), JSON.stringify({ ...EDIT, total: Number(total.toFixed(3)), cues }, null, 1))
console.log(`vo track: ${cues.length} lines over ${total.toFixed(2)}s → audio/vo.wav`)
for (const c of cues) console.log(`  ${c.id.padEnd(7)} @ ${c.start.toFixed(2)}s  (${c.duration}s)`)
