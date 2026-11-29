# mech·for·all

**Every keyboard deserves a little thock.**
Mechanical keyboard and mouse sounds for *any* keyboard: Keychron, Logitech, the laptop one, that $9 one. Plus tricks for your mouse buttons and a meme deck for your shortcuts.

It listens to key presses, clicks and wheel ticks system-wide and plays them back as a real-sounding board on your desk, in every app: while you code, write, or game.

---

## Contents

- [Features](#features)
- [Install & first run](#install--first-run)
- [Using it](#using-it)
- [Custom sounds](#custom-sounds)
- [Tricks](#tricks)
- [Meme deck](#meme-deck)
- [Privacy & permissions](#privacy--permissions)
- [How it works](#how-it-works)
- [Project layout](#project-layout)
- [Building from source](#building-from-source)
- [Bridge contract (UI ↔ native)](#bridge-contract-ui--native)
- [Landing page](#landing-page)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)

---

## Features

| | |
|---|---|
| **16 keyboard voices** | thocky (Creamy Thock, Marble Thock, Topre Dome, Silent Linear, Holy Bump), clacky (Tactile Bump, Clacky ABS, Laptop Scissor), clicky (Clicky Blue, Buckling Spring, Typewriter with a *ding* on return), silly (Bubble Pop, Raindrop, Toy Xylophone, 8-bit Blip, Cardboard Box) |
| **4 mouse voices** | Office Click, Gamer Optical, Silent Click, Bubble Mouse: left / right / middle / side buttons + notched **scroll-wheel ticks** (trackpads stay silent, like real ones) |
| **Feels like a real board** | press *and* release sounds, every key has its own voice, stabilizer rattle on big keys, velocity jitter, **pitch wobble**, **stereo** (left-hand keys on the left), adjustable **room**, low-latency output for games |
| **Your own sounds** | import `.wav .mp3 .m4a .aif .caf .flac` files or a folder, including Mechvibes packs that use those formats |
| **Tricks** | click / double-click / long-press actions on middle, back, forward and right buttons; double-tap / hold on right ⌘ ⌥ ⇧ ⌃ and fn |
| **Meme deck** | press a shortcut (⌘C…), hear your sound, and a card with your image or GIF slides in at the right edge of the screen |
| **Quiet apps** | auto-mute while Zoom, a game, or any app you choose is in front; one tap from the status ticket |
| **Menu bar** | sounds on/off, mouse sounds, tricks, profiles, mute-in-this-app |
| **Clacky** | the keycap mascot watches your keys, cheers, gets dizzy past 100 WPM, naps when you stop |

No account, no network, no telemetry. All sounds are synthesized on your Mac (no sample files ship with the app).

## Install & first run

Requirements: macOS 13 Ventura or newer (Apple silicon or Intel).

1. Build it (see [Building from source](#building-from-source)) or download a release when available.
2. Open **MechForAll**. If it can't hear your keys yet, Clacky shows a sticker with a button straight to the right settings page.
3. Turn MechForAll on in **System Settings → Privacy & Security → Input Monitoring**. Sounds start within ~2 seconds; no restart needed.
4. Optional, for Tricks + recording shortcuts: also turn it on in **Accessibility**.

## Using it

- **sounds** tab: pick a keyboard or mouse voice from the *sound shop*; filter by feel. Clicking a card plays a preview.
- **Mixer** (bottom): keyboard volume, mouse volume (+ on/off), pitch wobble ("robot" ↔ "a bit tipsy"), room ("dry booth" ↔ "big room").
- **Status ticket** (top): shows where you are typing; tap it to hush or unhush that app.
- **Big red button**: master on/off.
- **quiet apps**: pick apps where MechForAll stays silent.
- Closing the window keeps it running in the menu bar; quit from the menu bar icon.

## Custom sounds

In the sound shop, choose **keyboard** or **mouse**, scroll to **+ your own sounds**, and pick a folder or several files.

- **Supported:** `.wav .mp3 .m4a .aif/.aiff .caf .flac`. `.ogg` isn't supported by macOS, so convert it to `.wav` first (e.g. `afconvert` or any audio editor).
- **Mechvibes packs:** folders with a `config.json` work if their audio is in a supported format, both `single` (one sprite file) and `multi` (one file per key).
- **Plain files: name them to control where they play.**
  - Keyboard: names with `up` / `release` play on key release; `space`, `enter`/`return` and `backspace`/`delete` go to those keys; every other file goes to a pool, and each key always gets the same one.
  - Mouse: `left`, `right`, `middle`, `scroll`; everything else goes to the pool.
- **Clean-up and storage:** leading silence is trimmed and each sound is capped at 1.5 s. Packs are copied to `~/Library/Application Support/MechForAll/packs/`, so you can delete the originals. Remove a pack with **remove** on its card, then click **sure?** to confirm.

## Tricks

Open the **tricks** tab. The buttons you can program glow lilac on the desk. Click one and the desk zooms in on it. Then pick a gesture and an action, and hit **test ▶**.

| Button | Gestures |
|---|---|
| Middle, Back, Forward (mouse) | click · double click · long press |
| Right (mouse) | long press |
| Right ⌘, Right ⌥, Right ⇧, Right ⌃ | double tap · hold alone |
| fn | double tap |

**Actions:** Mission Control, App Exposé, Show Desktop · Back (⌘[), Forward (⌘]) · Zoom In / Zoom Out / Actual Size · Play/Pause, Next, Previous, Volume Up/Down, Mute · Copy, Paste, Undo, Screenshot (⇧⌘5) · Lock Screen · Toggle MechForAll sounds · **Open App…** · **Keyboard Shortcut…** (record any combo).

How it stays safe:
- The **left button is never remappable**, and the right button only gets a long press, so normal clicking always works.
- A gesture you didn't program does what it always did: the original click is replayed.
- **Dragging** with a programmed button still works: move more than a few pixels and it behaves like a normal drag.
- A double click waits for your Mac's double-click speed (max 0.35 s) before treating it as a single click. That's unavoidable if both are programmed on the same button.
- Modifier tricks only fire when the key is pressed **alone**, so ⌘C is never mistaken for a ⌘ double-tap.
- Remapping needs **Accessibility**. Without it, tricks that only launch things (Mission Control, Open App…) still work.

## Meme deck

Open the **meme deck** tab. Each *moment* is a shortcut, a caption, an optional sound, and an optional image or GIF.

- Press the shortcut in any app and the sound plays while a card slides in at the **right edge of your screen**. Several in a row stack like a deck, then fly away after ~3 s.
- The shortcut still works as normal: copy still copies.
- It starts with ⌘C "copied!", ⌘V "pasted!", ⌘Z "oops, undo" and ⌘S "saved ✦". Swap in your own meme audio and GIFs.
- Moments without a sound play a built-in ta-da. Without an image you get a caption sticker.
- Your files are copied to `~/Library/Application Support/MechForAll/moments/`.
- It respects the master switch, quiet apps and the deck on/off switch.

## Privacy & permissions

- MechForAll sees **which** key or button went down, never what you typed. Key codes are used to pick a sound and are then thrown away.
- It never makes network requests, and it stores only your settings and the sound or image files you import.
- **Input Monitoring** is needed to hear keys and clicks in other apps.
- **Accessibility** is only needed for Tricks: remapping buttons, posting shortcuts, and recording a shortcut.

## How it works

```
any keyboard / mouse
        │  CGEventTap (session, listen-only; active only for buttons you gave tricks)
        ▼
  InputTap ──► TrickEngine (click / double / hold state machine) ──► actions
        │
        ├──► SoundEngine: synth or custom buffer → player → varispeed (wobble) → pan → mixer → reverb (room) → out
        ├──► Moments: shortcut match → sound + MemeDeck overlay (NSPanel, right screen edge)
        └──► WKWebView UI (only while visible): desk animates, Clacky reacts
```

- **Sounds are generated, not recorded.** Each keystroke is a few band-passed noise bursts (click, body, plate) plus decaying tones (case ring). Each key keeps a stable variant, and big keys get stabilizer rattle. See `macos/Synth.swift` and `macos/Recipes.swift`.
- **Gestures are tested.** The detector is a small pure state machine fed with timestamps, so `--selftest` checks it without real hardware.
- **Audio follows your output device.** It restarts on headphone or AirPods switches.

## Project layout

| Path | What |
|---|---|
| `macos/main.swift` | app delegate, window, menu bar, JS bridge |
| `macos/InputTap.swift` | system-wide key + mouse tap |
| `macos/Synth.swift`, `macos/Recipes.swift` | procedural voices |
| `macos/SoundEngine.swift` | voice pool, wobble, pan, room |
| `macos/Gestures.swift`, `Tricks.swift`, `TrickActions.swift`, `TrickBridge.swift` | Tricks |
| `macos/Packs*.swift` | custom sound import |
| `macos/Moments*.swift`, `MemeDeck.swift` | meme deck |
| `macos/QuietApps.swift`, `Settings.swift` | per-app mute, stored settings |
| `ui/` | the app UI: plain HTML/CSS/JS, no build step |
| `site/` | landing page with a playable in-browser demo |
| `scripts/dev-cert.sh` | one-time local signing identity for development |
| `build.sh` | compiles, self-tests, bundles and signs the app |

## Building from source

```sh
./scripts/dev-cert.sh   # once: local signing identity so permissions survive rebuilds
./build.sh --run        # compile → self-test → bundle → sign → open
```

- You only need Xcode's command line tools (`swiftc`). There are no package managers or dependencies.
- `build.sh` runs `MechForAll --selftest`, which checks every voice (finite, audible, never clipping), the gesture state machine and input validation. The build fails if any check fails.
- **Signing:** without `scripts/dev-cert.sh` the app is ad-hoc signed, and macOS will ask for Input Monitoring and Accessibility again after every rebuild. For public releases, sign with a Developer ID and notarize.

## Bridge contract (UI ↔ native)

The UI talks to Swift via `window.webkit.messageHandlers.mech.postMessage({cmd, …})`. Native calls back via `window.mech.*`. Everything coming from JS is validated on the Swift side.

<details><summary>Commands and callbacks</summary>

**JS → native:**
- **Core:** `ready`, `setEnabled`, `setMouseEnabled`
- **Profiles:** `setKeyboardProfile`, `setMouseProfile`
- **Mixer:** `setKeyboardVolume`, `setMouseVolume`, `setPitchWobble`, `setRoom`
- **Previews:** `press`, `mousePress`, `mouseScroll`
- **Quiet apps:** `listApps`, `setAppMuted`
- **Links and permissions:** `openPermissions`, `openPortfolio`, `openAccessibility`
- **Sound packs:** `importPack`, `removePack`
- **Tricks:** `setTrick`, `testTrick`, `setTricksEnabled`, `pickApp`, `recordShortcut`, `cancelRecord`
- **Meme deck:** `saveMoment`, `removeMoment`, `testMoment`, `setMomentEnabled`, `setDeckEnabled`, `pickMomentFile`

**native → JS:**
- **State:** `state(…)`
- **Live input:** `key(code, down, count)`, `mouse(button, down, count)`, `scroll(dir)`
- **Lists:** `apps([...])`
- **Feedback:** `toast({kind, text})`, `trickFired(trigger, gesture)`, `momentFired(id)`
- **Picker results:** `pickedApp({...})`, `recorded({keyCode, modifiers})`, `pickedMomentFile({...})`

Opening `ui/index.html` in a normal browser runs a silent visual demo, which is handy for design work.
</details>

## Landing page

`site/` is a static page in the same sticker-shop style, with a live demo: type on the page and hear the voices through Web Audio (`site/synth.js` is a port of the Swift synth). To preview it:

```sh
cd site && python3 -m http.server 8000   # open http://localhost:8000
```

Deploy by copying the folder to any static host, e.g. `ftprince.in/mechforall`.

## Troubleshooting

| Symptom | Fix |
|---|---|
| Sounds only inside the app window | Input Monitoring is off or stale. Remove MechForAll with **–** in that list, add it again, and switch it on. |
| Mouse clicks sound, keys don't | Same as above: macOS lets mouse events through without permission but blocks keys. |
| Tricks don't fire | Turn on **Accessibility** for MechForAll, and check that **tricks → on** is switched on. |
| No sound after plugging in headphones | Wait a second: the engine restarts on device changes. If it doesn't, toggle the big red button. |
| A pack won't import | `.ogg` isn't supported. Convert it to `.wav`. |
| Permissions ask again after every build | Run `./scripts/dev-cert.sh` once. |

## Roadmap

- [x] macOS: 16 + 4 voices, quiet apps, pitch wobble, stereo + room
- [x] Tricks: mouse buttons + modifier keys
- [x] Custom sound packs
- [x] Meme deck
- [x] Landing page with playable demo
- [ ] Signed + notarized release builds
- [ ] Windows
- [ ] Linux
- [ ] Per-app sound profiles (one voice in your editor, another in games)

---

Made at the desk of [ftprince.in](https://ftprince.in).
