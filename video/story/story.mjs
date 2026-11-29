// Single source of truth for the demo: voiceover lines, on-screen captions and beat order.
// `say` is the text sent to TTS (spelled for pronunciation); `text` is what script.md shows.
// Capture, audio and Remotion all read from here (Remotion via the generated timeline.json).

export const VOICE = 'Aman (English (India))' // macOS Siri neural voice, en_IN
export const VOICE_RATE = 188 // words per minute; a touch faster than default for energy

// Edit decisions shared by the audio builder and Remotion (seconds). Changing these needs no re-capture.
export const EDIT = {
  fps: 60,
  width: 1920,
  height: 1080,
  intro: 3.4, // title card before the app footage
  outro: 5.6, // end card after it
  introVoAt: 0.85,
  outroVoDelay: 0.75,
}

export const BEATS = [
  { id: 'intro', text: 'Every keyboard deserves a little thock.', say: 'Every keyboard deserves a little thock.' },
  {
    id: 'type',
    text: 'Meet MechForAll. Your laptop keyboard, that $9 one, whatever you’ve got… now sounds like a proper mechanical board. In every app.',
    say: 'Meet, Mech for all. Your laptop keyboard, that nine-dollar one, whatever you\'ve got... [[slnc 150]] now sounds like a proper mechanical board. [[slnc 120]] In every app.',
    caption: ['any keyboard', 'sounds like a real one'],
  },
  {
    id: 'shop',
    text: 'Pick a voice in the sound shop. Sixteen of them, all synthesized. Thocky, clacky, clicky… and some properly silly ones.',
    say: 'Pick a voice in the sound shop. Sixteen of them, all synthesized. [[slnc 120]] Thocky, clacky, clicky... [[slnc 150]] and some properly silly ones.',
    caption: ['16 voices', '0 samples'],
  },
  {
    id: 'mouse',
    text: 'Your mouse gets a voice too. Clicks, and even little scroll-wheel ticks.',
    say: 'Your mouse gets a voice too. Clicks, [[slnc 80]] and even little scroll-wheel ticks.',
    caption: ['clicks', '+ wheel ticks'],
  },
  {
    id: 'mixer',
    text: 'Then make it yours. Add some room, a bit of pitch wobble, or bring your own sound pack.',
    say: 'Then make it yours. Add some room, a bit of pitch wobble, [[slnc 80]] or bring your own sound pack.',
    caption: ['make it', 'yours'],
  },
  {
    id: 'tricks',
    text: 'Tricks teach your mouse buttons and modifier keys new moves. Double-click the wheel for Mission Control? Done.',
    say: 'Tricks teach your mouse buttons and modifier keys new moves. [[slnc 120]] Double-click the wheel for Mission Control? [[slnc 150]] Done.',
    caption: ['teach your mouse', 'new tricks'],
  },
  {
    id: 'deck',
    text: 'And the meme deck. Copy something, and…',
    say: 'And the meme deck. [[slnc 100]] Copy something, and...',
    caption: ['meme deck', '⌘C → sticker + sound'],
  },
  { id: 'paste', text: 'Now paste it, and…', say: 'Now paste it, and...' },
  {
    id: 'stats',
    text: 'Clacky counts your keys, clocks your speed, and goes quiet on your Zoom calls.',
    say: 'Clacky counts your keys, clocks your speed, [[slnc 80]] and goes quiet on your Zoom calls.',
    caption: ['live wpm', '+ quiet apps'],
  },
  {
    id: 'outro',
    text: 'MechForAll. Free, on Mac and Windows. Go make some noise!',
    say: 'Mech for all. [[slnc 120]] Free, on Mac and Windows. [[slnc 150]] Go make some noise!',
  },
]

// The user's own meme moments (copied into public/media, git-ignored). clip = the slice of the sound that plays.
export const MEMES = [
  {
    id: 'm-copy', keyCode: 8, combo: '⌘C', caption: 'cheating karta hai tu',
    gif: 'media/cheating.gif', sound: 'media/cheating.mp3', soundName: 'cheating-karta-hai-tu.mp3',
    clip: { start: 0.0, end: 2.3 },
  },
  {
    // the full line runs ~4.1 s; cutting it shorter would lose "bhidu"
    id: 'm-paste', keyCode: 9, combo: '⌘V', caption: 'abhi maza aayega na bhidu',
    gif: 'media/maza.gif', sound: 'media/maza.mp3', soundName: 'abhi-maza-aayega-na-bhidu.mp3',
    clip: { start: 0.12, end: 4.4 },
  },
]

export const beatById = (id) => {
  const beat = BEATS.find((b) => b.id === id)
  if (!beat) throw new Error(`unknown beat: ${id}`)
  return beat
}
