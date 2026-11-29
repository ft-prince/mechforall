// Renders check frames: node scripts/stills.mjs <seconds...> → /tmp/mfa-stills/s<seconds>.png
import { renderStill } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { prepare } from './remotion-bundle.mjs'

const OUT = process.env.STILLS_DIR ?? '/tmp/mfa-stills'
mkdirSync(OUT, { recursive: true })
const seconds = process.argv.slice(2).map(Number).filter(Number.isFinite)
const { serveUrl, composition } = await prepare()
for (const s of seconds) {
  const frame = Math.min(composition.durationInFrames - 1, Math.round(s * composition.fps))
  const output = join(OUT, `s${s}.png`)
  await renderStill({ serveUrl, composition, frame, output, imageFormat: 'png' })
  console.log(output)
}
