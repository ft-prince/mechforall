'use strict'
// First-run tour, told by Clacky's bubble: 4 short steps with a soft ring on the thing being described.
// No modal walls: the app stays usable, each step also advances when you actually do the thing.
// Uses globals from app.js / mascot.js / effects.js (state, ui, $, mascot, storage, rects, prefersCalm) at call time.

const TOUR_KEY = 'mfa.tour.v1'
const TOUR_ADVANCE_MS = 650 // let the real action land (sound, pop) before the next line
const TOUR_START_MS = 1600  // after Clacky's hello
const RING_PAD = 6

const TOUR_STEPS = [
  { on: 'key', target: () => $('.desk'), text: "type anything, I'm listening" },
  { on: 'voice', target: () => $('#cards'), text: 'pick a sound you like', mode: 'sounds' },
  { on: 'tricks', target: () => $('.folder-tabs [data-mode="tricks"]'), text: 'teach your mouse a trick' },
  { on: 'deck', target: () => $('.folder-tabs [data-mode="deck"]'), text: `copy something (${IS_WINDOWS ? 'Ctrl+C' : '⌘C'}) for a meme` },
]

const tour = (() => {
  let step = -1
  let ring = null
  let advanceTimer = 0

  const isActive = () => step >= 0

  function controls() {
    const last = step === TOUR_STEPS.length - 1
    const bar = document.createElement('span')
    bar.className = 'tour-ctrl'
    bar.innerHTML = `<span class="tour-dots" aria-hidden="true"></span><button type="button" class="tour-skip">skip</button><button type="button" class="tour-next"></button>`
    bar.querySelector('.tour-dots').textContent = `${step + 1}/${TOUR_STEPS.length}`
    bar.querySelector('.tour-next').textContent = last ? 'done ✦' : 'next →'
    bar.querySelector('.tour-next').addEventListener('click', next)
    bar.querySelector('.tour-skip').addEventListener('click', finish)
    return bar
  }

  function placeRing() {
    const target = isActive() && TOUR_STEPS[step].target()
    if (!target || !ring) return
    const r = target.getBoundingClientRect() // once per step / resize, never per key
    Object.assign(ring.style, {
      left: `${r.left - RING_PAD}px`, top: `${r.top - RING_PAD}px`,
      width: `${r.width + RING_PAD * 2}px`, height: `${r.height + RING_PAD * 2}px`,
    })
  }

  function show() {
    const s = TOUR_STEPS[step]
    if (s.mode && ui.mode !== s.mode) $(`.folder-tabs [data-mode="${s.mode}"]`)?.click()
    if (!ring) {
      ring = document.createElement('div')
      ring.className = 'tour-ring'
      ring.setAttribute('aria-hidden', 'true')
      document.body.append(ring)
    }
    placeRing()
    const bar = controls()
    mascot.guide(s.text, bar)
    bar.querySelector('.tour-next').focus({ preventScroll: true })
  }

  function next() {
    clearTimeout(advanceTimer)
    if (step >= TOUR_STEPS.length - 1) { finish(); return }
    step++
    show()
  }

  function finish() {
    clearTimeout(advanceTimer)
    step = -1
    ring?.remove()
    ring = null
    storage.set(TOUR_KEY, 'done')
    mascot.release()
    mascot.say("that's it! have fun ✦", { force: true })
  }

  /** The user did the thing a step asks for: move on (after the action's own feedback). */
  function notify(event) {
    if (!isActive() || TOUR_STEPS[step].on !== event) return
    clearTimeout(advanceTimer)
    advanceTimer = setTimeout(next, TOUR_ADVANCE_MS)
  }

  function start() {
    if (isActive()) return
    step = 0
    show()
  }

  /** First run only, and only once we can hear keys (the permission sticker comes first). */
  function maybeStart() {
    if (isActive() || !state.permission || storage.get(TOUR_KEY) === 'done') return
    setTimeout(() => { if (!isActive() && storage.get(TOUR_KEY) !== 'done' && state.permission) start() }, TOUR_START_MS)
  }

  addEventListener('resize', placeRing)
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isActive()) finish() })

  return { start, maybeStart, notify, isActive }
})()
