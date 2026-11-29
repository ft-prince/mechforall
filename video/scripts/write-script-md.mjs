// Regenerates script.md (VO lines + timings) from story/story.mjs and the generated edit/timeline.
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BEATS, MEMES, VOICE, VOICE_RATE } from '../story/story.mjs'

const VIDEO_DIR = join(dirname(fileURLToPath(import.meta.url)), '..')
const edit = JSON.parse(readFileSync(join(VIDEO_DIR, 'src', 'generated', 'edit.json'), 'utf8'))
const timeline = JSON.parse(readFileSync(join(VIDEO_DIR, 'src', 'generated', 'timeline.json'), 'utf8'))
const fmt = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`

const SHOTS = {
  intro: 'Title card: riso logo drops in, tagline lands, stickers slap on (16 + 4 voices, 0 samples, any brand).',
  type: 'Sticker wipe into the app window. Camera zooms to the keyboard while someone types; keys pop THOCK/bonk words, Clacky reacts, WPM ticks up.',
  shop: 'Camera glides to the sound shop and follows the cursor: clicky filter, Typewriter (ding on return), silly filter, Bubble Pop, Toy Xylophone.',
  mouse: 'Mouse tab, Gamer Optical, then the camera dives onto the drawn mouse: wheel ticks and clicks.',
  mixer: 'Mixer: drag room 25 → 73 and pitch wobble ±4% → ±13%, then scroll the shop down to "+ your own sounds".',
  tricks: 'Tricks tab: lilac buttons light up, click the wheel (the app zooms onto the mouse), double click → Mission Control → learned!, test ▶.',
  deck: 'Meme deck tab with the moments. Camera pulls back, big ⌘ C keycaps pop and the "cheating karta hai tu" card slides in at the screen edge with its sound.',
  paste: '⌘ V: the "abhi maza aayega na bhidu" card stacks on top with its sound, then the deck flies away.',
  stats: 'Fast typing: Clacky gets dizzy ("100 wpm club?"), quiet apps dialog, zoom.us switched on, the ticket shows hushed.',
  outro: 'End card: app icon, logo, "download free", macOS ✓ Windows ✓, made at the desk of ftprince.in.',
}

const lines = BEATS.map((b) => {
  const c = edit.cues.find((x) => x.id === b.id)
  return `| ${fmt(c.start)} – ${fmt(c.start + c.duration)} | \`${b.id}\` | ${b.text} | ${b.caption ? b.caption.join(' / ') : '–'} | ${SHOTS[b.id] ?? ''} |`
})
const memes = timeline.events.filter((e) => e.type === 'moment').map((e) => {
  const m = MEMES.find((x) => x.id === e.id)
  const at = edit.intro + e.t
  return `| ${fmt(at)} – ${fmt(at + m.clip.end - m.clip.start)} | ${m.combo} | "${m.caption}" | ${m.clip.start}–${m.clip.end} s of the moment's own sound |`
})

const md = `# MechForAll demo: voiceover script

Total length **${fmt(edit.total)}** (${edit.total.toFixed(1)} s), ${edit.fps} fps, ${edit.width}×${edit.height}.
Voice: macOS \`${VOICE}\` (the en-IN Siri voice), ${VOICE_RATE} wpm, rendered by \`npm run vo\`.
Lines live in \`story/story.mjs\`: \`text\` is shown here, \`say\` is what the TTS reads (spelled for pronunciation).
Times are where each line sits in the final video (from \`src/generated/edit.json\`); they shift if the walkthrough is re-captured.
This file is generated: \`node scripts/write-script-md.mjs\`.

## Lines

| time | beat | line | caption | picture |
|---|---|---|---|---|
${lines.join('\n')}

## Meme moments (their own sounds, no voiceover on top)

| time | shortcut | card | sound |
|---|---|---|---|
${memes.join('\n')}

## Swapping in a human / ElevenLabs take

\`audio/vo.wav\` is the whole voiceover as one mono 48 kHz track that lines up with the video from 0:00.

- One take: record against the times above, save it as \`audio/vo.wav\` and \`public/audio/vo.wav\`, then \`npm run render && npm run web\`.
- Per line: save \`audio/vo-lines/<beat>.wav\`, update \`audio/vo-lines/durations.json\`, then \`npm run rerender\`.
- Lines much longer than the TTS ones need \`npm run capture\` too, because each beat waits for its line.
`
writeFileSync(join(VIDEO_DIR, 'script.md'), md)
console.log('script.md written')
