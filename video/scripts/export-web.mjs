// Landing-page copy: out/mechforall-demo-web.mp4, 1280x720 @ 30 fps, H.264 two-pass sized to stay under
// ~8 MB, AAC 96k, faststart (moov atom first so it streams from Vercel/any static host).
import { execFileSync } from 'node:child_process'
import { statSync, rmSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'out')
const SRC = join(OUT, 'mechforall-demo.mp4')
const DEST = join(OUT, 'mechforall-demo-web.mp4')
const TARGET_MB = Number(process.env.WEB_TARGET_MB ?? 7.6)
const AUDIO_KBPS = 96

const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', SRC], { encoding: 'utf8' }))
if (!Number.isFinite(seconds) || seconds <= 0) throw new Error(`cannot read ${SRC}: render first`)
const videoKbps = Math.floor((TARGET_MB * 8 * 1024) / seconds - AUDIO_KBPS)
const common = ['-vf', 'scale=1280:720:flags=lanczos,fps=30', '-c:v', 'libx264', '-preset', 'slow', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-b:v', `${videoKbps}k`, '-maxrate', `${Math.round(videoKbps * 1.6)}k`, '-bufsize', `${videoKbps * 3}k`, '-g', '60']
const passlog = join(OUT, '.web-pass')
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', SRC, ...common, '-pass', '1', '-passlogfile', passlog, '-an', '-f', 'mp4', '/dev/null'])
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', SRC, ...common, '-pass', '2', '-passlogfile', passlog,
  '-c:a', 'aac', '-b:a', `${AUDIO_KBPS}k`, '-ac', '2', '-movflags', '+faststart', DEST])
for (const suffix of ['-0.log', '-0.log.mbtree']) rmSync(passlog + suffix, { force: true })
console.log(`web copy: ${(statSync(DEST).size / 1024 / 1024).toFixed(2)} MB @ ${videoKbps} kbps video → out/mechforall-demo-web.mp4`)
