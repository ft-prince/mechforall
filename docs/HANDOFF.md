# MechForAll: project handoff

Everything a new session (or a new person) needs to pick this up cold.
Last updated 2026-11-29, version **0.3.0** (tag `v0.3.0`).

## What we're building

MechForAll makes **any** keyboard and mouse sound like a real mechanical board, in every app, on
**macOS and Windows**. It's a portfolio piece for Prince Saiyad (ftprince.in) and must match the
**Desk Unit** look (2026-11-29 redesign, owner-picked): a light aluminium sound box on a warm grey ground
#d9d8d3, cream LCD screen with the live keyboard, keycap voice buttons, hardware faders, one signal orange
#ff4a1c for "live"; fonts Bricolage Grotesque / Geist / Geist Mono. App, site and video all use it.
No comic word stickers popping off keys (owner removed them). It must never look AI-generic.

Features (both platforms unless noted):
- 16 synthesized keyboard voices (families thocky / clacky / clicky / silly) + 4 mouse voices, press and
  release, wheel ticks, stereo per-key panning, room reverb, pitch "variety". **No sample files**: every
  sound is synthesized in code (no licensing risk, tiny app). Don't bundle downloaded/brand sounds.
- Your own sound packs (folder of files or a Mechvibes pack), imported via "+ add your own pack".
- Tricks: actions on mouse buttons (middle/back/forward/right-hold, extra buttons on macOS) and right-hand
  modifier keys (double tap / hold).
- Meme deck ("moments"): a shortcut (⌘C / Ctrl+C…) plays a sound and pops a sticker card with a GIF at
  the screen edge. The owner's local Mac setup has ⌘C = "cheating karta hai tu" and ⌘V = "abhi maza
  aayega na bhidu" (files live only in ~/Library/Application Support/MechForAll/moments, never in git).
- Learns your devices: extra keys (numpad, F13–F20, nav) and extra mouse buttons appear on the drawn
  desk the first time they're pressed. Board size picker 60 / 75 / TKL / full (auto-picked).
- Quiet apps (auto-mute per app), menu bar (macOS) / tray (Windows) with volume slider, start at login,
  global mute hotkey (⌃⌥⌘M / Ctrl+Alt+M), first-run tour told by the mascot "Clacky", "?" replays it.
- Audio pauses after 60 s of silence so the computer can sleep.

## How it's built

```
ui/        shared web UI (vanilla JS/CSS), used by both apps; opens as a silent demo in a plain browser
macos/     Swift app: WKWebView + CGEventTap + AVAudioEngine. ./build.sh builds + selftests build/MechForAll.app
windows/
  Core/    pure C# port of the synth, recipes, gestures, packs, moments, key map, tricks (no Windows deps)
  App/     WinForms + WebView2 + NAudio (WASAPI) shell: low-level hooks, tray, meme cards, SendInput tricks
  SelfTest/ runs the Core selftest on any OS (macOS dev box, CI)
site/      landing page (static; deploy on Vercel with Root Directory = site). Responsive down to 320 px
video/     Remotion demo-video project (Playwright captures + VO + synth clicks)
docs/      this file
```

Key decisions:
- **Key codes are macOS key codes everywhere** (UI, synth, packs, moments). The Windows hook translates
  VK → mac code once (`windows/Core/KeyMap.cs`). On Windows: ctrl = Ctrl, opt = Alt, cmd = Win.
- **One UI, two shells.** The bridge contract is in README.md ("Bridge contract"). JS posts `{cmd, ...}`
  (WebKit `messageHandlers.mech` or WebView2 `chrome.webview`); native calls `window.mech.state(...)`,
  `mech.key/mouse/scroll`, `mech.toast`, etc. Everything from JS is validated natively.
- **Windows hooks must stay fast.** Hook callbacks only decide "swallow or not"; sound/UI/file work is
  posted out; synth voices are prewarmed; a watchdog reinstalls hooks Windows drops.
- The Swift and C# synth/recipes must stay in sync when a voice is tweaked.

## How to build / run / check

```bash
./build.sh                                           # macOS app + selftest; ./build.sh --run to open it
open build/MechForAll.app
~/.dotnet/dotnet build windows/App -c Release        # Windows app compiles on macOS (EnableWindowsTargeting)
~/.dotnet/dotnet run --project windows/SelfTest -c Release
python3 -m http.server 8000                          # then http://localhost:8000/ui/ and /site/ (always port 8000)
cd video && npm run rerender                         # re-render the video (~6 min); npm run build = full re-capture
```

- .NET 8 SDK lives in `~/.dotnet` (installed without sudo). Preview server config: `.claude/launch.json`.
- CI: `.github/workflows/windows.yml` on windows-latest runs both selftests and publishes
  `MechForAll-windows-x64.zip` (self-contained, ~69 MB) and `MechForAll-windows-x64-small.zip`
  (needs .NET 8 Desktop Runtime, ~7 MB). Tags `v*` attach both to a GitHub Release.

## Rules the owner set

- Push work to GitHub (`ft-prince/mechforall`, private) as it lands; conventional commit messages
  (`feat:`, `fix:`…). **Never mention Claude/AI on GitHub**: no co-author trailers, no README credit.
- Keep the app small; no bundled third-party sound files (Pixabay/Motion Array licenses don't allow it).
- Preview server always on port 8000.
- Consumer-first: simple, no clutter, friendly copy, everything must look good on phones (site).

## Status (0.3.0)

Done and pushed: Windows port + review fixes, device auto-detect, responsive landing page with feature
list + video slot, guided tour, board sizes, plainer wording, faster key path, sleep-friendly audio,
start at login, mute hotkey, menu/tray volume, v1 demo video (62 s, on the site), tag v0.3.0.

Since 0.3.0 (pushed): Desk Unit redesign of app + site + video + README; CI now launches the real
Windows exe on windows-latest, types into it and uploads a screenshot + log (artifact `smoke-test`):
window, WebView2 UI and keyboard hook confirmed working there.

Not verified yet:
- Windows on a real PC with speakers: sounds, tray menu + slider, Ctrl+Alt+M, start at login
  (`--hidden`), tricks, meme cards, idle sleep (`powercfg /requests`).
- macOS start-at-login from a real login (may need the app in /Applications).

## Next steps

1. Demo video: re-recorded for the Desk Unit UI and on the site. Open: beats for "learns your devices"
   and the phone landing page; whether the public cut swaps the two Bollywood meme clips (copyright).
   Leftover design-review nits in the app: bare "?" tour glyph, Clacky's bubble close to the grille.
2. Deploy the site on Vercel (Root Directory `site`, Framework Other, no build command).
3. macOS download: needs a Developer ID + notarization for a public .app/.dmg (today: build from source).
4. Deferred feature ideas (owner to pick): per-app voices, lifetime stats / heatmap (opt-in, privacy
   copy), first-run "pick your vibe", presets + settings export/import.
5. Known small limits: Windows can't see mouse buttons beyond 5 (vendor software maps them to keys);
   AltGr layouts may trigger the Right Alt trick; Windows F21–F24 ignored.
