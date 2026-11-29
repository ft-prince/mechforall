# MechForAll demo video

A ~63 s product film for the landing page, cut from **real footage of the app UI** (`ui/index.html` running as
its in-browser demo), with a Screen-Studio-style camera (spring-eased zoom that follows the cursor), a large
synthetic cursor with click ripples, sticker captions, sticker wipes, a voiceover, and keyboard/mouse clicks
rendered by the app's own synth.

| output | what |
|---|---|
| `out/mechforall-demo.mp4` | master: 1920×1080, 60 fps, H.264 + AAC (git-ignored, > 25 MB) |
| `out/mechforall-demo-web.mp4` | landing-page copy: 1280×720, 30 fps, ≤ 8 MB, faststart |
| `out/poster.png` | poster frame (both memes on screen) |
| `audio/vo.wav` | the voiceover alone, full length, aligned to the video (swap it for a human take) |
| `script.md` | VO script with timings (generated) |

## Re-render

Requirements: macOS (for `say` and the Siri voice *Aman (English (India))*), Node 20+, ffmpeg, Python 3.

```sh
cd video
npm install
npx playwright install chromium   # once, if Playwright has no browser yet
npm run build                      # VO → assets → capture → sfx → VO track → typecheck → render → web copy
```

Only changed the edit (captions, camera feel, scenes) and not the walkthrough? Skip the capture:

```sh
npm run rerender    # rebuild VO track, render master + poster, export web copy
npm run studio      # live preview in Remotion Studio
npm run stills -- 8.5 40 46   # check frames at those seconds → /tmp/mfa-stills/
```

`POSTER_AT=<seconds> npm run render` picks a different poster frame.

The meme deck uses the user's own moments (GIF + sound) from
`~/Library/Application Support/MechForAll/moments/` (override with `MOMENTS_DIR`). `npm run assets` copies them into
`public/media/` and trims each sound to its clip (`MEMES` in `story/story.mjs`). They are git-ignored.

## How it fits together

```
story/story.mjs           VO lines, captions, meme clips, edit lengths: the one place to change words
audio/render-vo.mjs       say → audio/vo-lines/<beat>.wav (+ durations)
capture/capture.mjs       static server (port 8765, never 8000) + Playwright, CDP screencast at 3× DPR
capture/walkthrough.mjs   the scripted demo, one function per beat (waits for each VO line)
capture/director.mjs      eased cursor glides, human typing, camera cues, beat markers → timeline.json
audio/render-sfx.mjs      timeline → public/audio/sfx.wav using site/js/synth.js (+ mouse recipes from windows/Core)
audio/build-vo.mjs        lays the lines on one track → audio/vo.wav, cue list → src/generated/edit.json
src/                      Remotion: scenes/registry.ts lists the scenes in order (intro, app, outro)
  lib/camera.ts           spring camera precomputed per frame (fit-rect or follow-cursor cues)
  lib/cursor.ts           cursor path / press / ripples from the logged glides
  components/             AppWindow, Cursor, Caption, ComboKeys, MemeDeck, StickerWipe, Belt, Brand, Soundtrack
scripts/render.mjs        master + poster; scripts/export-web.mjs → web copy
```

**Adding a beat.** Write a scene component in `src/scenes/`, add it to `SCENES` in `src/scenes/registry.ts`
(the sticker wipe and timing follow automatically). If it is part of the app walkthrough instead, add a function to
`capture/walkthrough.mjs`, a beat with its line + caption to `story/story.mjs`, and a caption corner in
`src/scenes/AppScene.tsx`; then `npm run build`.

**Mix.** VO on top (loudness-normalized to −16 LUFS), clicks at 0.62 ducked to 0.3 under VO and 0.18 under the meme
clips, meme clips at full level, a paper swish on each wipe. No music.
