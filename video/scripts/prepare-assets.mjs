// Copies the brand assets Remotion needs into public/ (fonts, logo, icon) and the user's meme moments
// (GIF + sound) from the app's support folder. Meme sounds are trimmed to their clip, loudness-matched to
// the VO and faded. Everything copied here is git-ignored: the originals stay the source of truth.
import { copyFileSync, mkdirSync, existsSync, readdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { MEMES } from '../story/story.mjs'

const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const REPO = join(VIDEO_DIR, '..')
const PUBLIC = join(VIDEO_DIR, 'public')
const MOMENTS_DIR = process.env.MOMENTS_DIR ?? join(homedir(), 'Library', 'Application Support', 'MechForAll', 'moments')
const CLIP_FADE_S = 0.25

// meme id → file-name stem the app gave the moment (<uuid>-<stem>.gif/.mp3)
const MOMENT_STEMS = { 'm-copy': 'cheating-karta-hai-tu', 'm-paste': 'abhi-maza-aayega-na-bhidu' }

function copyInto(dir, files) {
  mkdirSync(join(PUBLIC, dir), { recursive: true })
  for (const [from, name] of files) copyFileSync(from, join(PUBLIC, dir, name))
}

copyInto('fonts', ['bricolage-grotesque-latin', 'geist-latin', 'geist-mono-latin'].map((f) => [join(REPO, 'ui', 'fonts', `${f}.woff2`), `${f}.woff2`]))
copyInto('img', [[join(REPO, 'site', 'img', 'app-icon.png'), 'app-icon.png'], [join(REPO, 'site', 'img', 'logo-mark.svg'), 'logo-mark.svg']])

mkdirSync(join(PUBLIC, 'media'), { recursive: true })
const available = existsSync(MOMENTS_DIR) ? readdirSync(MOMENTS_DIR) : []
for (const meme of MEMES) {
  const stem = MOMENT_STEMS[meme.id]
  for (const [ext, target] of [['gif', meme.gif], ['mp3', meme.sound]]) {
    const source = available.find((f) => f.endsWith(`${stem}.${ext}`))
    const dest = join(PUBLIC, target)
    if (source) copyFileSync(join(MOMENTS_DIR, source), dest)
    else if (!existsSync(dest)) throw new Error(`meme file *${stem}.${ext} not found in ${MOMENTS_DIR} (set MOMENTS_DIR)`)
  }
  const { start, end } = meme.clip
  const len = end - start
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-ss', String(start), '-t', String(len), '-i', join(PUBLIC, meme.sound),
    '-af', `afade=t=in:d=0.02,afade=t=out:st=${(len - CLIP_FADE_S).toFixed(3)}:d=${CLIP_FADE_S},loudnorm=I=-17:TP=-1.5:LRA=9,aresample=48000`,
    '-ac', '2', '-c:a', 'pcm_s16le', join(PUBLIC, meme.sound.replace(/\.mp3$/, '-clip.wav'))])
}
console.log('assets ready in public/ (fonts, img, media)')
