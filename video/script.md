# MechForAll demo: voiceover script

Total length **1:02.6** (62.6 s), 60 fps, 1920×1080.
Voice: macOS `Aman (English (India))` (the en-IN Siri voice), 188 wpm, rendered by `npm run vo`.
Lines live in `story/story.mjs`: `text` is shown here, `say` is what the TTS reads (spelled for pronunciation).
Times are where each line sits in the final video (from `src/generated/edit.json`); they shift if the walkthrough is re-captured.
This file is generated: `node scripts/write-script-md.mjs`.

## Lines

| time | beat | line | caption | picture |
|---|---|---|---|---|
| 0:00.8 – 0:02.5 | `intro` | Every keyboard deserves a little thock. | – | Title card: riso logo drops in, tagline lands, stickers slap on (16 + 4 voices, 0 samples, any brand). |
| 0:04.0 – 0:11.6 | `type` | Meet MechForAll. Your laptop keyboard, that $9 one, whatever you’ve got… now sounds like a proper mechanical board. In every app. | any keyboard / sounds like a real one | Sticker wipe into the app window. Camera zooms to the keyboard while someone types; keys pop THOCK/bonk words, Clacky reacts, WPM ticks up. |
| 0:12.2 – 0:18.6 | `shop` | Pick a voice in the sound shop. Sixteen of them, all synthesized. Thocky, clacky, clicky… and some properly silly ones. | 16 voices / 0 samples | Camera glides to the sound shop and follows the cursor: clicky filter, Typewriter (ding on return), silly filter, Bubble Pop, Toy Xylophone. |
| 0:19.2 – 0:22.8 | `mouse` | Your mouse gets a voice too. Clicks, and even little scroll-wheel ticks. | clicks / + wheel ticks | Mouse tab, Gamer Optical, then the camera dives onto the drawn mouse: wheel ticks and clicks. |
| 0:23.4 – 0:27.8 | `mixer` | Then make it yours. Add some room, a bit of pitch wobble, or bring your own sound pack. | make it / yours | Mixer: drag room 25 → 73 and pitch wobble ±4% → ±13%, then scroll the shop down to "+ your own sounds". |
| 0:30.2 – 0:36.0 | `tricks` | Tricks teach your mouse buttons and modifier keys new moves. Double-click the wheel for Mission Control? Done. | teach your mouse / new tricks | Tricks tab: lilac buttons light up, click the wheel (the app zooms onto the mouse), double click → Mission Control → learned!, test ▶. |
| 0:37.3 – 0:39.5 | `deck` | And the meme deck. Copy something, and… | meme deck / ⌘C → sticker + sound | Meme deck tab with the moments. Camera pulls back, big ⌘ C keycaps pop and the "cheating karta hai tu" card slides in at the screen edge with its sound. |
| 0:42.8 – 0:43.7 | `paste` | Now paste it, and… | – | ⌘ V: the "abhi maza aayega na bhidu" card stacks on top with its sound, then the deck flies away. |
| 0:48.8 – 0:52.9 | `stats` | Clacky counts your keys, clocks your speed, and goes quiet on your Zoom calls. | live wpm / + quiet apps | Fast typing: Clacky gets dizzy ("100 wpm club?"), quiet apps dialog, zoom.us switched on, the ticket shows hushed. |
| 0:57.8 – 1:01.4 | `outro` | MechForAll. Free, on Mac and Windows. Go make some noise! | – | End card: app icon, logo, "download free", macOS ✓ Windows ✓, made at the desk of ftprince.in. |

## Meme moments (their own sounds, no voiceover on top)

| time | shortcut | card | sound |
|---|---|---|---|
| 0:40.1 – 0:42.4 | ⌘C | "cheating karta hai tu" | 0–2.3 s of the moment's own sound |
| 0:44.0 – 0:48.3 | ⌘V | "abhi maza aayega na bhidu" | 0.12–4.4 s of the moment's own sound |

## Swapping in a human / ElevenLabs take

`audio/vo.wav` is the whole voiceover as one mono 48 kHz track that lines up with the video from 0:00.

- One take: record against the times above, save it as `audio/vo.wav` and `public/audio/vo.wav`, then `npm run render && npm run web`.
- Per line: save `audio/vo-lines/<beat>.wav`, update `audio/vo-lines/durations.json`, then `npm run rerender`.
- Lines much longer than the TTS ones need `npm run capture` too, because each beat waits for its line.
