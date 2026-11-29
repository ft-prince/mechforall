// Renders each voiceover line with macOS `say`, normalizes to 48 kHz mono WAV and records durations.
// Output: audio/vo-lines/<beat>.wav + audio/vo-lines/durations.json. The full aligned track (audio/vo.wav)
// is assembled later by audio/build-tracks.mjs, once capture has fixed when each beat happens.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BEATS, VOICE, VOICE_RATE } from '../story/story.mjs'

const ROOT = dirname(fileURLToPath(import.meta.url))
const OUT = join(ROOT, 'vo-lines')
mkdirSync(OUT, { recursive: true })

const voices = execFileSync('say', ['-v', '?'], { encoding: 'utf8' })
if (!voices.includes(VOICE.split(' (')[0])) throw new Error(`TTS voice "${VOICE}" is not installed (System Settings → Accessibility → Spoken Content)`)

function probeSeconds(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' })
  const seconds = Number(out.trim())
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`could not read duration of ${file}`)
  return seconds
}

const durations = {}
for (const beat of BEATS) {
  const aiff = join(OUT, `${beat.id}.aiff`)
  const wav = join(OUT, `${beat.id}.wav`)
  execFileSync('say', ['-v', VOICE, '-r', String(VOICE_RATE), '-o', aiff, beat.say])
  // trim leading/trailing silence, gentle compression + loudness so lines sit evenly on top of the mix
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', aiff, '-af',
    'silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,' +
    'acompressor=threshold=-20dB:ratio=3:attack=5:release=80,loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000',
    '-ac', '1', '-ar', '48000', wav])
  rmSync(aiff)
  durations[beat.id] = Number(probeSeconds(wav).toFixed(3))
  console.log(`vo ${beat.id.padEnd(7)} ${durations[beat.id]}s`)
}
writeFileSync(join(OUT, 'durations.json'), JSON.stringify({ voice: VOICE, rate: VOICE_RATE, durations }, null, 2))
