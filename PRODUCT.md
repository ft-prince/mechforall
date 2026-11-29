# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Shared web UI in `ui/`, hosted inside native desktop shells: WKWebView on macOS, WebView2 on Windows. Window is 1040–1920 CSS px wide, resizable on Windows.)

## Users

People who type all day on whatever keyboard they own (laptop, office, cheap, or a real mechanical board) and want it to sound and feel like a good mechanical keyboard. They use the window both ways equally: the first visits are play and showing off (watching keys light up, trying voices, setting up meme cards for friends), after that it is quick tweaks (voice, volume, quiet apps) and the app lives in the tray / menu bar.

## Product Purpose

MechForAll listens to key presses, clicks and wheel ticks system-wide and plays them back as a real-sounding mechanical board, in every app. Success: you hear a convincing board within seconds of opening it, on any machine, and you can change how it sounds without reading anything.

## Positioning

Every sound is synthesized on the machine (no sample files, no brand recordings), so it is tiny, private and license-clean, and the same UI and voices run on macOS and Windows. It also reacts: a live drawing of your own keyboard and mouse lights up as you type, and a mascot (Clacky) responds to how you type.

## Operating Context

Runs in the background all day; the window is opened from the tray / menu bar. Used while coding, writing, gaming and in calls (quiet apps auto-mute in Zoom, games, etc.). Window sits next to other work apps on laptop screens (often 125–150 % scaling on Windows) and large monitors.

## Capabilities and Constraints

- 16 synthesized keyboard voices in four families (thocky, clacky, clicky, silly) + 4 mouse voices; press/release, wheel ticks, stereo panning, room reverb, pitch variety.
- Custom sound packs (folder of files or Mechvibes packs).
- Mixer: keyboard volume, mouse volume + on/off, variety (pitch wobble), room.
- Tricks: actions on mouse buttons and right-hand modifier keys (click / double / long press, double tap / hold).
- Meme deck ("moments"): a shortcut plays a sound and pops a card with an image/GIF at the screen edge.
- Learns devices: extra keys and mouse buttons appear on the drawn desk when first pressed; board size 60 / 75 / TKL / full.
- Quiet apps, master on/off, global mute hotkey (Ctrl+Alt+M / ⌃⌥⌘M), start at login, first-run tour by Clacky.
- Status: input permission (macOS), audio problems (Windows) must be visible, never silent.
- Vanilla JS/CSS, no framework, no network. Fonts are self-hosted in `ui/fonts/`.
- Bridge contract between UI and native shells is fixed (README "Bridge contract"); the redesign must not change commands or state shape.

## Brand Commitments

- **Clacky**, the keycap mascot, stays (reacts, naps, gets dizzy past 100 WPM, guides the tour).
- **The drawn desk** stays: the live keyboard + mouse drawing that lights up per key/button is the main proof that it works.
- The app may have its own palette and type; it is no longer bound to the ftprince.in portfolio look. The logo/wordmark in `brand/` is not binding for the app window.
- Must not feel corporate (grey driver-utility, G Hub / Synapse) or gamer RGB (dark, neon glows, gradients).

## Evidence on Hand

- Voice names and families: `ui/data.js`. Real counts (keys, clicks, live WPM) come from the native shell.
- No testimonials, user counts or press exist; none may be invented.

## Product Principles

1. Sound first: the fastest path in the window is hearing a different voice.
2. Show it working: input is mirrored live on the desk, so the app proves itself without copy.
3. Never fail silently: missing permission or speakers is stated plainly with the fix.
4. Small and private: nothing leaves the machine; the UI never asks for an account.

## Accessibility & Inclusion

Keyboard focus visible on every control; reduced-motion respected (mascot and key animations); text contrast AA on all surfaces.
