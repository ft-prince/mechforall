<p align="center">
  <img src="brand/logo-lockup.svg" alt="mech·for·all" width="420">
</p>

<p align="center">
  <b>Every keyboard deserves a little thock.</b><br>
  Mechanical keyboard and mouse sounds for <i>any</i> board: Keychron, Logitech, the laptop one, that $9 one.<br>
  Plus tricks for your mouse buttons and a meme deck for your shortcuts.
</p>

<p align="center">
  <img alt="macOS 13+" src="https://img.shields.io/badge/macOS-13%2B-1e1b18?style=flat-square&logo=apple&logoColor=white">
  <img alt="Windows 10/11" src="https://img.shields.io/badge/Windows-10%20%7C%2011-ff4a1c?style=flat-square&logo=windows&logoColor=white">
  <img alt="20 synthesized voices" src="https://img.shields.io/badge/voices-16%20keyboard%20%2B%204%20mouse-e9e8e3?style=flat-square">
  <img alt="No network" src="https://img.shields.io/badge/network-none-ff6f59?style=flat-square">
</p>

<p align="center">
  <img src="docs/screenshot.jpg" alt="The MechForAll window: a light aluminium unit with a cream screen showing your keyboard and mouse, keys lighting up orange as you type, voice keycaps grouped by family, and volume faders" width="900">
</p>

<p align="center">
  ▶ <a href="site/video/mechforall-demo-web.mp4"><b>Watch the 1-minute demo</b></a>
</p>

MechForAll listens to key presses, clicks and wheel ticks system-wide and plays them back as a real-sounding board on your desk, in every app: while you code, write or game. No account, no telemetry, and no sample files: every sound is synthesized on your machine.

---

## Contents

- [What it does](#what-it-does)
- [macOS vs Windows](#macos-vs-windows)
- [Install](#install)
- [Using it](#using-it)
- [Custom sounds](#custom-sounds)
- [Brand sounds (Logitech, Aula F75, Keychron…)](#brand-sounds-logitech-aula-f75-keychron)
- [Tricks](#tricks)
- [Meme deck](#meme-deck)
- [Privacy](#privacy)
- [How the sounds are made](#how-the-sounds-are-made)
- [Project layout](#project-layout)
- [Building from source](#building-from-source)
- [Bridge contract (UI ↔ native)](#bridge-contract-ui--native)
- [Landing page](#landing-page)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)

---

## What it does

| | |
|---|---|
| **16 keyboard voices** | four families. **thocky:** Creamy Thock, Marble Thock, Topre Dome, Silent Linear, Holy Bump. **clacky:** Tactile Bump, Clacky ABS, Laptop Scissor. **clicky:** Clicky Blue, Buckling Spring, Typewriter (with a *ding* on return). **silly:** Bubble Pop, Raindrop, Toy Xylophone, 8-bit Blip, Cardboard Box |
| **4 mouse voices** | Office Click, Gamer Optical, Silent Click, Bubble Mouse: left / right / middle / side buttons + notched **scroll-wheel ticks** |
| **Feels like a real board** | press *and* release sounds, every key keeps its own voice, stabilizer rattle on big keys, velocity jitter, **pitch wobble**, **stereo per-key panning** (left-hand keys on the left), adjustable **room reverb**, low-latency output for games |
| **Your own sounds** | import a folder or a few files, including **Mechvibes** packs |
| **Tricks** | click / double-click / long-press actions on middle, back, forward and right mouse buttons; double-tap / hold on right-hand modifier keys |
| **Meme deck** | press a shortcut (⌘C / Ctrl+C…), hear your sound, and a card with your image or GIF slides in at the right edge of the screen |
| **Quiet apps** | auto-mute while Zoom, a game, or any app you choose is in front |
| **Menu bar / tray** | sounds on/off, mouse sounds, tricks, voices, meme deck, mute-in-this-app |
| **Clacky** | the keycap mascot watches your keys, cheers, gets dizzy past 100 WPM, naps when you stop |

## macOS vs Windows

Both apps share the same UI (`ui/`), the same voices and the same behaviour. The native shells differ where the platforms do.

| | macOS | Windows |
|---|---|---|
| Shell | Swift + WKWebView | C# WinForms + WebView2 + NAudio (WASAPI) |
| Lives in | menu bar | system tray |
| Permissions | **Input Monitoring** to hear keys, **Accessibility** for Tricks | none needed |
| Blind spots | none once permitted | elevated (admin) windows aren't heard unless MechForAll also runs as admin |
| Default moments | ⌘C, ⌘V, ⌘Z, ⌘S | Ctrl+C, Ctrl+V, Ctrl+Z, Ctrl+S |
| Modifier tricks | Right ⌘ ⌥ ⇧ ⌃ (double tap · hold), fn (double tap) | Right Ctrl, Right Alt, Right Shift (double tap · hold) |
| Window actions | Mission Control, App Exposé, Show Desktop | Task View (Win+Tab), Show Desktop (Win+D), Snap Left / Right (Win+← / →) |
| Navigate / zoom | ⌘[ ⌘] · ⌘= ⌘− ⌘0 | Alt+← Alt+→ · Ctrl+= Ctrl+− Ctrl+0 |
| Screenshot / lock | ⇧⌘5 · ⌃⌘Q | Win+Shift+S · LockWorkStation |
| Open App… | any `.app` | any `.exe` |
| Pack formats | `.wav .mp3 .m4a .aif .caf .flac` | `.wav .mp3 .m4a .aac .wma .aif .flac` |
| Your files live in | `~/Library/Application Support/MechForAll/` | `%LOCALAPPDATA%\MechForAll\` |

## Install

### macOS

Requires macOS 13 Ventura or newer (Apple silicon or Intel).

1. Build it ([Building from source](#building-from-source)) or grab a release when one is published.
2. Open **MechForAll**. If it can't hear your keys yet, the screen tells you so, with a button straight to the right settings page.
3. Turn MechForAll on in **System Settings → Privacy & Security → Input Monitoring**. Sounds start within ~2 seconds, no restart needed.
4. Optional, for Tricks and recording shortcuts: turn it on in **Accessibility** too.

### Windows

Requires Windows 10 or 11 (x64).

1. Download **`MechForAll-windows-x64.zip`** from the latest GitHub Actions run (or Releases, once published).
2. Unzip anywhere and run **`MechForAll.exe`**. Keep the `ui` folder next to it.
3. That's it: no permissions to grant. Closing the window keeps it clacking in the tray.

It needs the Microsoft Edge **WebView2 Runtime**, which ships with Windows 11 and most up-to-date Windows 10 PCs. If it's missing, MechForAll tells you where to get it.

## Using it

- **The screen** shows your keyboard and mouse. Every key and click you make, in any app, lights up here. Pick the board size (60 / 75 / TKL / full); extra keys and mouse buttons appear once you press them.
- **Sounds** tab: flip **Keyboard / Mouse**, then press a voice keycap. Voices sit in families (thocky, clacky, clicky, silly); pressing one plays a preview. **Yours** holds imported packs.
- **Faders** (bottom): keyboard volume, mouse volume (+ mouse on/off knob), **Variety** (every key the same ↔ wobbly), **Room** (tiny booth ↔ big room).
- **Status** (top): shows where you're typing; **Hush here** mutes that app.
- **Sounds on** switch: master on/off. ⌃⌥⌘M (Mac) / Ctrl+Alt+M (Windows) toggles it from anywhere.
- **Quiet apps**: apps where MechForAll stays silent. **Start at login** sits next to it.
- **?** replays the short tour Clacky gives on first launch.
- If the keyboard listener or your speakers have a problem, the screen says so and how to fix it. It never just goes quiet.
- Closing the window keeps it running in the menu bar (macOS) or tray (Windows). Quit from there.

## Custom sounds

In the sound shop, choose **keyboard** or **mouse**, scroll to **+ your own sounds**, and pick a folder or several files. On Windows the picker takes files: press Ctrl+A inside a folder to take them all, or pick a Mechvibes `config.json` to import its whole pack.

- **Mechvibes packs:** folders with a `config.json` work if their audio is in a supported format, both `single` (one sprite file) and `multi` (one file per key). `.ogg` must be converted to `.wav` first (Audacity, `afconvert`, `ffmpeg`).
- **Plain files: the name decides where they play.**
  - Keyboard: names with `up` / `release` play on key release; `space`, `enter`/`return` and `backspace`/`delete` go to those keys; every other file joins a pool, and each key always gets the same one.
  - Mouse: `left`, `right`, `middle`, `scroll` (or `wheel`); everything else joins the pool.
- **Clean-up:** leading silence is trimmed and each sound is capped at 1.5 s. Packs are copied into MechForAll's `packs` folder, so you can delete the originals. Remove one with **remove** on its card, then **sure?**.
- `pack.json` is the same on both platforms, so a pack folder can be copied from a Mac to a PC and back.

## Brand sounds (Logitech, Aula F75, Keychron…)

The 16 built-in voices are **synthesized families** (thocky, clacky, clicky, silly), not copies of any one brand's keyboard. If you want *your* board, or a specific one like a Logitech MX Mechanical or an Aula F75, there are two honest ways:

**1. Record your own (best, and it's yours).**

1. Put your phone 15–25 cm from the keyboard in a quiet room.
2. Record one key per file and name them so MechForAll knows where they go:

   ```
   a.wav  b.wav  c.wav        ← normal keys (more files = more variety)
   space.wav  enter.wav  backspace.wav
   key-up.wav                 ← anything with "up" or "release" plays on release
   ```

   For a mouse: `left.wav`, `right.wav`, `middle.wav`, `scroll.wav`.
3. Sound shop → **+ your own sounds** → pick the files. Silence is trimmed for you.

**2. Import a Mechvibes community pack.** Lots of popular boards have been recorded by the Mechvibes community. Download one, convert any `.ogg` to `.wav`, and import its folder (or its `config.json` on Windows).

Brand names are trademarks of their owners, and packs recorded by other people carry their own licenses, so MechForAll doesn't ship brand recordings in the app. What you import stays on your machine.

## Tricks

Open the **tricks** tab. Programmable buttons glow lilac on the desk. Click one and the desk zooms in on it. Pick a gesture and an action, then hit **test ▶**.

| Button | Gestures |
|---|---|
| Middle, Back, Forward (mouse) | click · double click · long press |
| Right (mouse) | long press |
| macOS: Right ⌘, Right ⌥, Right ⇧, Right ⌃ | double tap · hold alone |
| macOS: fn | double tap |
| Windows: Right Ctrl, Right Alt, Right Shift | double tap · hold alone |

**Actions:** window switching and show desktop · back / forward · zoom in / out / actual size · play/pause, next, previous, volume up/down, mute · copy, paste, undo, screenshot · lock screen · toggle MechForAll sounds · **Open App…** · **Keyboard Shortcut…** (record any combo). See [macOS vs Windows](#macos-vs-windows) for the exact keys each one presses.

How it stays safe:
- The **left button is never remappable**, and the right button only gets a long press, so normal clicking always works.
- A gesture you didn't program does what it always did: the original click is replayed.
- **Dragging** with a programmed button still works: move more than a few pixels and it behaves like a normal drag.
- A double click waits for your system's double-click speed (max 0.35 s) before treating it as a single click. That's unavoidable if both are programmed on the same button.
- Modifier tricks only fire when the key is pressed **alone**, so ⌘C / Ctrl+C is never mistaken for a double tap.
- On macOS, remapping needs **Accessibility**. Without it, tricks that only launch things still work.

## Meme deck

Open the **meme deck** tab. Each *moment* is a shortcut, a caption, an optional sound, and an optional image or GIF.

- Press the shortcut in any app: the sound plays while a sticker card slides in at the **right edge of the screen** your pointer is on. Several in a row stack like a hand of cards, then fly away after ~3 s.
- The shortcut still works as normal: copy still copies.
- It starts with "copied!", "pasted!", "oops, undo" and "saved ✦" on copy / paste / undo / save. Swap in your own meme audio (up to 6 s) and GIFs.
- Moments without a sound play a built-in ta-da. Without an image you get a caption sticker.
- It respects the master switch, quiet apps and the deck on/off switch.

## Privacy

- MechForAll sees **which** key or button went down, never what you typed. Key codes pick a sound and are then thrown away.
- It never makes network requests. It stores only your settings and the sound or image files you import.
- macOS: **Input Monitoring** to hear keys and clicks in other apps; **Accessibility** only for Tricks.
- Windows: low-level input hooks, no permission prompt. Nothing is logged except errors (`%LOCALAPPDATA%\MechForAll\log.txt`).

## How the sounds are made

```
any keyboard / mouse
        │  macOS: CGEventTap      Windows: WH_KEYBOARD_LL + WH_MOUSE_LL (keys translated to one shared code space)
        ▼
  input ──► TrickEngine (click / double / hold state machine) ──► actions
        │
        ├──► SoundEngine: synth or pack buffer → voice pool → wobble → pan → mix → room reverb → out
        ├──► Moments: shortcut match → sound + meme card overlay (right screen edge)
        └──► web UI (only while visible): desk animates, Clacky reacts
```

- **Generated, not recorded.** Each keystroke is a few band-passed noise bursts (click, body, plate) plus decaying tones (case ring). Each key keeps a stable variant, big keys get stabilizer rattle, and the typewriter rings a bell on return. No samples ship with the app, so there's no licensing baggage. See `macos/Synth.swift` + `macos/Recipes.swift`, mirrored in `windows/Core/Synth.cs` + `windows/Core/Recipes.cs`.
- **Tested without hardware.** Gestures, validation and pack mapping are pure state machines and functions, checked by a self-test on every build (`--selftest` on macOS, `windows/SelfTest` on any OS).
- **Follows your output device.** Audio restarts on headphone / AirPods / default-device switches.

## Project layout

| Path | What |
|---|---|
| `ui/` | the app UI shared by both shells: plain HTML/CSS/JS, no build step |
| `macos/main.swift` | app delegate, window, menu bar, JS bridge |
| `macos/InputTap.swift` | system-wide key + mouse tap |
| `macos/Synth.swift`, `macos/Recipes.swift` | procedural voices |
| `macos/SoundEngine.swift` | voice pool, wobble, pan, room |
| `macos/Gestures.swift`, `Tricks.swift`, `TrickActions.swift`, `TrickBridge.swift` | Tricks |
| `macos/Packs*.swift` | custom sound import |
| `macos/Moments*.swift`, `MemeDeck.swift` | meme deck |
| `macos/QuietApps.swift`, `Settings.swift` | per-app mute, stored settings |
| `windows/Core/` | pure C# port: synth, recipes, gestures, packs, moments, trick catalog, key map (Windows VK ⇄ macOS key codes), self-test |
| `windows/App/` | Windows shell: WinForms + WebView2 window, tray, low-level hooks, NAudio/WASAPI engine, meme deck overlay |
| `windows/SelfTest/` | runs the core self-test on any OS (macOS dev box, CI) |
| `site/` | landing page with a playable in-browser demo |
| `brand/` | logo, app icon |
| `scripts/dev-cert.sh` | one-time local signing identity for macOS development |
| `build.sh` | macOS: compiles, self-tests, bundles and signs the app |

## Building from source

### macOS

```sh
./scripts/dev-cert.sh   # once: local signing identity so permissions survive rebuilds
./build.sh --run        # compile → self-test → bundle → sign → open
```

- Only Xcode's command line tools (`swiftc`) are needed. No package managers or dependencies.
- `build.sh` runs `MechForAll --selftest`, which checks every voice (finite, audible, never clipping), the gesture state machine and input validation. The build fails if any check fails.
- **Signing:** without `scripts/dev-cert.sh` the app is ad-hoc signed, and macOS asks for Input Monitoring and Accessibility again after every rebuild. For public releases, sign with a Developer ID and notarize.

### Windows

Needs the .NET 8 SDK.

```sh
dotnet run --project windows/SelfTest                  # core self-test, works on macOS/Linux too
dotnet publish windows/App -c Release -r win-x64       # MechForAll.exe + ui/ in the publish folder
```

The app can be compiled from macOS or Linux as well (`EnableWindowsTargeting`), but it only runs on Windows. CI builds the zip on `windows-latest`, runs `MechForAll.exe --selftest`, then launches the real app, types into it and fails if it crashes or the UI doesn't load. The run keeps a screenshot of the window and the app log (artifact `smoke-test`). Logs live in `%LOCALAPPDATA%\MechForAll\log.txt`.

## Bridge contract (UI ↔ native)

The UI talks to the native shell with `postMessage({cmd, …})`:

- macOS: `window.webkit.messageHandlers.mech.postMessage(…)`
- Windows: `window.chrome.webview.postMessage(…)` (WebView2)

Native calls back via `window.mech.*`. Both shells accept the same commands and push the same state shape (Windows adds `platform: 'windows'`, which the UI uses for key labels and shortcut names). Everything coming from JS is validated on the native side.

<details><summary>Commands and callbacks</summary>

**JS → native:**
- **Core:** `ready`, `setEnabled`, `setMouseEnabled`
- **Profiles:** `setKeyboardProfile`, `setMouseProfile`
- **Mixer:** `setKeyboardVolume`, `setMouseVolume`, `setPitchWobble`, `setRoom`
- **Previews:** `press`, `mousePress`, `mouseScroll`
- **Quiet apps:** `listApps`, `setAppMuted`
- **Links and permissions:** `openPermissions`, `openPortfolio`, `openAccessibility` (no-ops for permissions on Windows)
- **Sound packs:** `importPack`, `removePack`
- **Tricks:** `setTrick`, `testTrick`, `setTricksEnabled`, `pickApp`, `recordShortcut`, `cancelRecord`
- **Meme deck:** `saveMoment`, `removeMoment`, `testMoment`, `setMomentEnabled`, `setDeckEnabled`, `pickMomentFile`

**native → JS:**
- **State:** `state(…)`
- **Live input:** `key(code, down, count)`, `mouse(button, down, count)`, `scroll(dir)`
- **Lists:** `apps([...])`
- **Feedback:** `toast({kind, text})`, `trickFired(trigger, gesture)`, `momentFired(id)`
- **Picker results:** `pickedApp({...})`, `recorded({keyCode, modifiers})`, `pickedMomentFile({...})`

Key codes are macOS virtual key codes on both platforms; the Windows shell translates at the hook (`windows/Core/KeyMap.cs`). Quiet-app ids are bundle ids on macOS and exe names (`zoom.exe`) on Windows.

Opening `ui/index.html` in a normal browser runs a silent visual demo, handy for design work.
</details>

## Landing page

`site/` is a static page in the same Desk Unit look as the app, with the demo video and a live demo: type on the page and hear the voices through Web Audio (`site/js/synth.js` is a port of the Swift synth). To preview it:

```sh
cd site && python3 -m http.server 8000   # open http://localhost:8000
```

Deploy it as a static site: on Vercel set **Root Directory** to `site`, framework **Other**, no build command (Cloudflare Pages: build output directory `site`). Any static host works.

## Troubleshooting

| Symptom | Fix |
|---|---|
| macOS: sounds only inside the app window | Input Monitoring is off or stale. Remove MechForAll with **–** in that list, add it again, and switch it on. |
| macOS: mouse clicks sound, keys don't | Same as above: macOS lets mouse events through without permission but blocks keys. |
| macOS: tricks don't fire | Turn on **Accessibility** for MechForAll, and check **tricks → on**. |
| Windows: silent in one app only | That app runs as administrator. Run MechForAll as admin too, or add the app to quiet apps. |
| Windows / Mac: "No sound is coming out" | No speakers or headphones were found. Plug some in or pick another output in sound settings; MechForAll retries by itself. |
| Windows: window is blank | Install the WebView2 Runtime, and keep the `ui` folder next to `MechForAll.exe`. |
| No sound after plugging in headphones | Wait a second: the engine restarts on device changes. If it doesn't, toggle the big red button. |
| A pack won't import | `.ogg` isn't supported. Convert it to `.wav`. |
| macOS: permissions ask again after every build | Run `./scripts/dev-cert.sh` once. |

## Roadmap

- [x] macOS: 16 + 4 voices, quiet apps, pitch wobble, stereo + room
- [x] Tricks: mouse buttons + modifier keys
- [x] Custom sound packs
- [x] Meme deck
- [x] Landing page with playable demo
- [x] Windows
- [ ] Signed + notarized / code-signed release builds
- [ ] Linux
- [ ] Per-app sound profiles (one voice in your editor, another in games)

---

<p align="center">
  <img src="brand/logo-mark.svg" alt="" width="48"><br>
  Made by Prince Saiyad at the desk of <a href="https://ftprince.in">ftprince.in</a>.
</p>
