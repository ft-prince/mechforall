'use strict'
// Devices learn themselves: keys beyond the drawn board (numpad, F13+, nav cluster, macro keys) and extra mouse
// buttons (gaming mice) appear on the desk the first time they're pressed. Native detects and remembers them
// (state.detectedKeys / state.detectedButtons); the plain-browser demo detects client-side through learn*().
// Uses globals from app.js (state, isApp, keyEls, $, mascot, pressKey, ui) at call time.

const FIRST_EXTRA_BUTTON = 5
const DRAWN_BUTTONS = 5 // left, right, middle, back, forward
const MAX_DETECTED_KEYS = 128
const MAX_DETECTED_BUTTONS = 32
const SVG_NS = 'http://www.w3.org/2000/svg'
// Where extra side buttons sit on the drawn mouse (viewBox 0 0 70 110): left edge below back, then the right edge.
const EXTRA_BUTTON_SLOTS = [[-2, 86], [-2, 32], [63, 50], [63, 66], [63, 82], [63, 34]]
const EXTRA_BUTTON_SIZE = { w: 9, h: 13, r: 4 }

let shownKeys = null // last rendered lists; null until the first state, so restoring old devices doesn't cheer
let shownButtons = null

const drawnCodes = () => drawnCodeSet // app.js: codes on the currently drawn board size
const extraKeysOf = (s) => (s.detectedKeys ?? []).filter((c) => Number.isInteger(c) && !drawnCodes().has(c))
const extraButtonsOf = (s) => (s.detectedButtons ?? []).filter((n) => Number.isInteger(n) && n >= FIRST_EXTRA_BUTTON)
const extraKeyLabel = (code) => EXTRA_KEY_LABELS[code] ?? `k${code}`

function renderDevices() {
  const keys = extraKeysOf(state)
  const buttons = extraButtonsOf(state)
  if (shownKeys !== null && keys.join() === shownKeys.join() && buttons.join() === shownButtons.join()) return
  if (shownKeys !== null) cheer(keys, buttons)
  renderExtraKeys(keys, shownKeys ?? [])
  renderExtraButtons(buttons)
  renderDeviceChip(keys, buttons)
  shownKeys = keys
  shownButtons = buttons
}

/** A friendly line the moment something new shows up. */
function cheer(keys, buttons) {
  if (buttons.length > shownButtons.length) {
    mascot.say(`ooh, a ${DRAWN_BUTTONS + buttons.length}-button mouse! ✦`, { force: true })
    return
  }
  const fresh = keys.find((c) => !shownKeys.includes(c))
  if (fresh !== undefined) mascot.say(`new key: ${extraKeyLabel(fresh)}! noted ✦`, { force: true })
}

function renderExtraKeys(keys, previous) {
  for (const code of previous) if (keyEls.get(code)?.[0]?.classList.contains('extra')) keyEls.delete(code) // leave board keys alone
  const strip = $('#extra-keys')
  strip.hidden = keys.length === 0
  $('#extra-row').replaceChildren(...keys.map((code) => {
    const label = extraKeyLabel(code)
    const key = document.createElement('button')
    key.type = 'button'
    key.tabIndex = -1
    key.className = 'key extra'
    key.textContent = label
    key.dataset.code = code
    key.style.setProperty('--w', label.length > 3 ? 1.5 : 1)
    key.setAttribute('aria-label', `play ${label}`)
    keyEls.set(code, [key])
    return key
  }))
}

function renderExtraButtons(buttons) {
  const mouse = $('#mouse')
  mouse.querySelectorAll('.mouse-btn.extra').forEach((el) => el.remove())
  const wheel = mouse.querySelector('.mouse-wheel')
  buttons.slice(0, EXTRA_BUTTON_SLOTS.length).forEach((n, i) => {
    const [x, y] = EXTRA_BUTTON_SLOTS[i]
    const pill = document.createElementNS(SVG_NS, 'rect')
    pill.setAttribute('class', 'mouse-btn side extra')
    pill.dataset.button = `b${n}`
    for (const [k, v] of Object.entries({ x, y, width: EXTRA_BUTTON_SIZE.w, height: EXTRA_BUTTON_SIZE.h, rx: EXTRA_BUTTON_SIZE.r })) pill.setAttribute(k, v)
    const title = document.createElementNS(SVG_NS, 'title')
    title.textContent = `button ${n}`
    pill.append(title)
    mouse.insertBefore(pill, wheel)
  })
}

function renderDeviceChip(keys, buttons) {
  const chip = $('#device-chip')
  chip.textContent = `${drawnCodes().size + keys.length} keys · ${DRAWN_BUTTONS + buttons.length} buttons`
  chip.title = 'what your keyboard and mouse have shown me so far, learned as you use them'
  chip.classList.toggle('learned', keys.length + buttons.length > 0)
}

// ---------- browser demo: same path, client-side ----------

function learnKey(code) {
  if (isApp || drawnCodes().has(code) || (state.detectedKeys ?? []).includes(code)) return
  state = { ...state, detectedKeys: [...(state.detectedKeys ?? []), code].slice(0, MAX_DETECTED_KEYS) }
  renderDevices()
}

function learnButton(n) {
  if (isApp || n < FIRST_EXTRA_BUTTON || (state.detectedButtons ?? []).includes(n)) return
  state = { ...state, detectedButtons: [...(state.detectedButtons ?? []), n].slice(0, MAX_DETECTED_BUTTONS) }
  renderDevices()
}

function bootDevices() {
  let held = null
  $('#extra-row').addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key')
    if (!key || ui.mode === 'tricks') return
    held = Number(key.dataset.code)
    pressKey(held, true)
  })
  window.addEventListener('pointerup', () => {
    if (held === null) return
    pressKey(held, false)
    held = null
  })
}
