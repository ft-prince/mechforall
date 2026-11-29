// Captures the real UI (ui/index.html running as its in-browser demo) with a scripted walkthrough.
// Records frames via the Chrome DevTools screencast (2x DPR JPEGs + timestamps), logs every cursor move,
// click, key, camera cue and story beat, then encodes a constant-frame-rate master clip.
//
// Outputs:
//   capture/raw/                      raw JPEG frames (git-ignored, deleted after encoding unless --keep-raw)
//   public/footage/app.mp4            CFR master clip used by Remotion (git-ignored)
//   src/generated/timeline.json       events + beats in seconds from the first frame
import { chromium } from 'playwright'
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BEATS, MEMES } from '../story/story.mjs'
import { createDirector } from './director.mjs'
import { runScript } from './walkthrough.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const VIDEO_DIR = join(HERE, '..')
const REPO = join(VIDEO_DIR, '..')
const RAW = join(HERE, 'raw')
const FOOTAGE = join(VIDEO_DIR, 'public', 'footage')
const GENERATED = join(VIDEO_DIR, 'src', 'generated')
const PORT = Number(process.env.CAPTURE_PORT ?? 8765) // not 8000: that's the user's preview server
const VIEWPORT = { width: 1280, height: 800 }
const DPR = 3 // 3x so a 2x camera zoom still downsamples (crisp text)
const OUT_FPS = 60
const JPEG_QUALITY = 92
const KEEP_RAW = process.argv.includes('--keep-raw')

const voDurations = JSON.parse(readFileSync(join(VIDEO_DIR, 'audio', 'vo-lines', 'durations.json'), 'utf8')).durations
for (const beat of BEATS) if (!(beat.id in voDurations)) throw new Error(`missing VO for beat "${beat.id}": run npm run vo first`)

async function startServer() {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '--directory', REPO], { stdio: 'ignore' })
  const deadline = Date.now() + 8000
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/ui/index.html`)
      if (res.ok) return server
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150))
  }
  server.kill()
  throw new Error(`static server did not start on port ${PORT} (is something else using it? set CAPTURE_PORT)`)
}

/** Wraps the UI's own animate* functions so we log exactly what the native app would have played. */
const PAGE_HOOKS = () => {
  window.__log = []
  const now = () => Date.now() / 1000
  const mix = () => ({ room: state.room, wobble: state.pitchWobble, kv: state.keyboardVolume, mv: state.mouseVolume })
  window.addEventListener('DOMContentLoaded', () => {
    const wrap = (name, toEvent) => {
      const orig = window[name]
      window[name] = (...args) => { window.__log.push({ t: now(), ...toEvent(...args), ...mix() }); return orig(...args) }
    }
    wrap('animateKey', (code, down) => ({ type: 'key', code, down, voice: state.keyboardProfile, audible: isAudible('keyboard') }))
    wrap('animateMouse', (button, down) => ({ type: 'mouse', button, down, voice: state.mouseProfile, audible: isAudible('mouse') }))
    wrap('animateScroll', (dir) => ({ type: 'scroll', dir, voice: state.mouseProfile, audible: isAudible('mouse') }))
  })
}

function dataUrl(file, mime) {
  return `data:${mime};base64,${readFileSync(file).toString('base64')}`
}

async function main() {
  rmSync(RAW, { recursive: true, force: true })
  mkdirSync(RAW, { recursive: true })
  mkdirSync(FOOTAGE, { recursive: true })
  mkdirSync(GENERATED, { recursive: true })

  const server = await startServer()
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: DPR, reducedMotion: 'no-preference' })
    await context.addInitScript(PAGE_HOOKS)
    await context.addInitScript(() => localStorage.setItem('mfa.tour.v1', 'done')) // the video shows the app, not the first-run tour
    const page = await context.newPage()
    page.on('pageerror', (err) => console.error('page error:', err.message))
    await page.goto(`http://127.0.0.1:${PORT}/ui/index.html`)
    await page.evaluate(() => document.fonts.ready)
    // The real deck card lives at the *screen* edge; the video draws that one, so hide the in-window echo.
    await page.addStyleTag({ content: '#mini-deck { display: none !important; }' })
    const moments = MEMES.map((m) => ({
      id: m.id, keyCode: m.keyCode, modifiers: ['cmd'], caption: m.caption, enabled: true,
      soundName: m.soundName, imageName: m.gif.split('/').pop(), imagePreview: dataUrl(join(VIDEO_DIR, 'public', m.gif), 'image/gif'),
    }))
    await page.evaluate((list) => {
      const rest = state.moments.filter((m) => !list.some((x) => x.keyCode === m.keyCode))
      window.mech.state({ moments: [...list, ...rest] })
    }, moments)

    // ---- screencast recorder ----
    const cdp = await context.newCDPSession(page)
    const frames = []
    const writes = []
    cdp.on('Page.screencastFrame', (f) => {
      const file = join(RAW, `f${String(frames.length).padStart(6, '0')}.jpg`)
      frames.push({ file, ts: f.metadata.timestamp })
      writes.push(writeFile(file, Buffer.from(f.data, 'base64')))
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    })
    await cdp.send('Page.startScreencast', {
      format: 'jpeg', quality: JPEG_QUALITY, maxWidth: VIEWPORT.width * DPR, maxHeight: VIEWPORT.height * DPR, everyNthFrame: 1,
    })
    await page.waitForTimeout(400) // first frame establishes t0

    const director = createDirector(page, { voDurations, viewport: VIEWPORT })
    try {
      await runScript(director)
    } catch (err) {
      await page.screenshot({ path: join(HERE, 'failure.png') }).catch(() => {})
      throw new Error(`walkthrough failed (screenshot: capture/failure.png): ${err.message}`)
    }

    await page.waitForTimeout(300)
    await cdp.send('Page.stopScreencast')
    await Promise.all(writes)
    if (frames.length < 100) throw new Error(`only ${frames.length} frames captured`)

    const pageLog = await page.evaluate(() => window.__log)
    const t0 = frames[0].ts
    const end = frames.at(-1).ts + 1 / OUT_FPS
    const rel = (e) => ({ ...e, t: Number((e.t - t0).toFixed(4)), ...(e.t1 ? { t1: Number((e.t1 - t0).toFixed(4)) } : {}) })
    const events = [...director.events, ...pageLog].map(rel).sort((a, b) => a.t - b.t)

    encode(frames, end)
    const timeline = {
      capture: { width: VIEWPORT.width, height: VIEWPORT.height, dpr: DPR, fps: OUT_FPS, duration: Number((end - t0).toFixed(3)), frames: frames.length },
      voDurations,
      story: { beats: BEATS.map(({ id, text, caption }) => ({ id, text, caption: caption ?? null })), memes: MEMES },
      events,
    }
    writeFileSync(join(GENERATED, 'timeline.json'), JSON.stringify(timeline, null, 1))
    console.log(`captured ${frames.length} frames over ${timeline.capture.duration}s (${(frames.length / timeline.capture.duration).toFixed(1)} fps avg), ${events.length} events`)
  } finally {
    await browser.close()
    server.kill()
  }
  if (!KEEP_RAW) rmSync(RAW, { recursive: true, force: true })
}

/** Variable-rate screencast frames → constant 60 fps H.264 master, each frame held until the next arrived. */
function encode(frames, end) {
  const lines = ['ffconcat version 1.0']
  frames.forEach((f, i) => {
    const next = i + 1 < frames.length ? frames[i + 1].ts : end
    lines.push(`file '${f.file}'`, `duration ${Math.max(next - f.ts, 0.001).toFixed(6)}`)
  })
  lines.push(`file '${frames.at(-1).file}'`) // concat demuxer quirk: last duration needs a trailing entry
  const list = join(RAW, 'frames.ffconcat')
  writeFileSync(list, lines.join('\n'))
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list,
    '-vf', `fps=${OUT_FPS},scale=${VIEWPORT.width * DPR}:${VIEWPORT.height * DPR}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '14', '-g', String(OUT_FPS), '-movflags', '+faststart',
    join(FOOTAGE, 'app.mp4')], { stdio: 'inherit' })
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
