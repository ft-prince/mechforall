# mech·for·all

Mechanical keyboard sounds for **any** keyboard: Keychron, Logitech, the laptop one, that $9 one.
It listens to key presses system-wide and plays a switch sound, in every app.

## How it works

```
any keyboard ──► CGEventTap (listen-only, key codes only) ──► SoundEngine (AVAudioEngine, 24-voice pool)
                                                    └──► web UI (WKWebView): sketch keyboard animates
```

- **macos/KeyTap.swift**: system-wide, read-only key listener. Needs *Input Monitoring* permission. Never records what you type.
- **macos/Synth.swift**: every sound is synthesized (filtered noise bursts + decaying tones), so there are no sample files or licensing baggage. 5 switch profiles; each physical key keeps its own voice, like a real board.
- **macos/SoundEngine.swift**: low-latency playback that follows headphone / AirPods switches.
- **ui/**: plain HTML/CSS/JS, styled as a drafting sheet from the [ftprince.in](https://ftprince.in) desk. The same UI will be reused for Windows and the website.

## Build & run (macOS 13+)

```sh
./build.sh --run        # compiles, runs the synth self-test, opens build/MechForAll.app
```

First launch: allow **MechForAll** in *System Settings → Privacy & Security → Input Monitoring*. The app notices on its own.
Dev note: builds are ad-hoc signed, so macOS forgets that permission after each rebuild. Toggle it off and on again.

## Roadmap

- [x] macOS app
- [ ] Windows
- [ ] Linux
- [ ] Landing page on ftprince.in
