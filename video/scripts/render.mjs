// Renders the final film + poster: out/mechforall-demo.mp4 (H.264 / AAC) and out/poster.png.
// POSTER_AT (seconds) picks the poster frame.
import { renderMedia, renderStill } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { VIDEO_DIR, prepare } from './remotion-bundle.mjs'

const OUT = join(VIDEO_DIR, 'out')
const POSTER_AT = Number(process.env.POSTER_AT ?? 46.2)

mkdirSync(OUT, { recursive: true })
const { serveUrl, composition } = await prepare()
const started = Date.now()
let lastLogged = -1
await renderMedia({
  serveUrl,
  composition,
  codec: 'h264',
  crf: 18,
  pixelFormat: 'yuv420p',
  audioCodec: 'aac',
  audioBitrate: '192k',
  imageFormat: 'jpeg',
  jpegQuality: 92,
  x264Preset: 'slow',
  outputLocation: join(OUT, 'mechforall-demo.mp4'),
  onProgress: ({ progress }) => {
    const pct = Math.floor(progress * 20) * 5
    if (pct !== lastLogged) { lastLogged = pct; process.stdout.write(`render ${pct}%\n`) }
  },
})
await renderStill({
  serveUrl,
  composition,
  frame: Math.round(POSTER_AT * composition.fps),
  output: join(OUT, 'poster.png'),
  imageFormat: 'png',
})
console.log(`done in ${((Date.now() - started) / 1000).toFixed(0)}s → out/mechforall-demo.mp4, out/poster.png`)
