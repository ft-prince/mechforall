# mech·for·all

Mechanical keyboard **and mouse** sounds for **any** keyboard: Keychron, Logitech, the laptop one, that $9 one.
It listens to key presses, clicks and wheel ticks system-wide and plays a switch sound, in every app.

## Features

- **16 keyboard voices** across four feels: thocky, clacky, clicky, silly (Topre, buckling spring, typewriter with a *ding*, toy xylophone, 8-bit…)
- **4 mouse voices** for left, right and middle clicks, plus notched **scroll-wheel ticks** (trackpads stay silent, like real ones)
- **Pitch wobble**: every press lands a little differently, from "robot" to "a bit tipsy"
- **Quiet apps**: no sounds while Zoom, a game, or anything you pick is in front. One tap from the status ticket.
- Separate keyboard and mouse volumes, menu-bar controls, survives headphone / AirPods switches
- Every sound is synthesized: no sample files, no licensing baggage, a ~100 KB core
- Clacky the keycap mascot watches your keys, cheers, gets dizzy at high WPM, and naps when you stop

## How it works

```
any keyboard / mouse ──► CGEventTap (listen-only: key codes + buttons only) ──► SoundEngine
                                                                       │        player → varispeed → mixer
                                                                       └──► web UI (WKWebView): desk animates
```

| Path | What |
|---|---|
| `macos/InputTap.swift` | system-wide, read-only key + mouse listener. Needs *Input Monitoring*. Never records what you type. |
| `macos/Synth.swift`, `macos/Recipes.swift` | procedural voices: filtered noise bursts + decaying tones |
| `macos/SoundEngine.swift` | 24-voice pool, per-press pitch wobble |
| `macos/QuietApps.swift`, `macos/Settings.swift` | frontmost-app muting, stored settings |
| `ui/` | plain HTML/CSS/JS (no build step), reused later for Windows and the website |

## Build & run (macOS 13+)

```sh
./build.sh --run        # compiles, runs the sound self-test, opens build/MechForAll.app
```

First launch: allow **MechForAll** in *System Settings → Privacy & Security → Input Monitoring*. The app notices on its own.
Dev note: builds are ad-hoc signed, so macOS forgets that permission after each rebuild. Toggle it off and on again.

## Roadmap

- [x] macOS: keyboard + mouse sounds, quiet apps, pitch wobble
- [ ] **Tricks**: custom actions on single / double click and long press, for mouse buttons and keys. Pick the button on the drawn desk, watch it animate, then choose what it does.
- [ ] Custom sound packs (.wav / .mp3)
- [ ] Windows
- [ ] Linux
- [ ] Landing page on ftprince.in
