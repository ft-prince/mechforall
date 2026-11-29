'use strict'

// Talks to the native shell through window.webkit.messageHandlers.mech.
// Opened in a plain browser it runs as a silent visual demo (handy for the website later).

const bridge = window.webkit?.messageHandlers?.mech
const isApp = Boolean(bridge)
const send = (cmd, data = {}) => bridge?.postMessage({ cmd, ...data })
const $ = (sel) => document.querySelector(sel)
const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)').matches

const POP_THROTTLE_MS = 70
const MAX_POPS = 10
const PREVIEW_KEYS = [4, 34, 36] // h, i, return. Typewriter gets its ding.
const PREVIEW_GAP_MS = 150
const PREVIEW_HOLD_MS = 70

// [label, macOS key code, width in units]. ANSI Mac layout, 15u wide.
const F = (n, code) => [`F${n}`, code, 1.125]
const KEY_ROWS = [
  [['esc', 53, 1.5], F(1, 122), F(2, 120), F(3, 99), F(4, 118), F(5, 96), F(6, 97), F(7, 98), F(8, 100), F(9, 101), F(10, 109), F(11, 103), F(12, 111)],
  [['`', 50], ['1', 18], ['2', 19], ['3', 20], ['4', 21], ['5', 23], ['6', 22], ['7', 26], ['8', 28], ['9', 25], ['0', 29], ['-', 27], ['=', 24], ['delete', 51, 2]],
  [['tab', 48, 1.5], ['q', 12], ['w', 13], ['e', 14], ['r', 15], ['t', 17], ['y', 16], ['u', 32], ['i', 34], ['o', 31], ['p', 35], ['[', 33], [']', 30], ['\\', 42, 1.5]],
  [['caps', 57, 1.75], ['a', 0], ['s', 1], ['d', 2], ['f', 3], ['g', 5], ['h', 4], ['j', 38], ['k', 40], ['l', 37], [';', 41], ["'", 39], ['return', 36, 2.25]],
  [['shift', 56, 2.25], ['z', 6], ['x', 7], ['c', 8], ['v', 9], ['b', 11], ['n', 45], ['m', 46], [',', 43], ['.', 47], ['/', 44], ['shift', 60, 2.75]],
  [['fn', 63], ['ctrl', 59], ['opt', 58], ['cmd', 55, 1.25], ['', 49, 4.5], ['cmd', 54, 1.25], ['opt', 61], ['←', 123], ['↑', 126], ['↓', 125], ['→', 124]],
]

const PROFILE_LOOKS = {
  thock: { name: 'Creamy Thock', color: 'green', spec: 'linear · lubed · pbt', words: ['thock', 'tok', 'dunk', 'thk'] },
  clack: { name: 'Clacky ABS', color: 'yellow', spec: 'linear · abs · alu plate', words: ['clack!', 'tak', 'klak', 'tk'] },
  clicky: { name: 'Clicky Blue', color: 'blue', spec: 'click jacket · sorry, coworkers', words: ['click!', 'tik', 'klik', 'tk!'] },
  typewriter: { name: 'Typewriter', color: 'pink', spec: 'type bar · ribbon · ding', words: ['clak', 'chk', 'tak'], enter: 'ding!' },
  bubble: { name: 'Bubble Pop', color: 'peach', spec: 'pop · pentatonic · silly', words: ['pop!', 'blip', 'plip', 'bloop'] },
}
const NOTE_TILTS = [-2, 1.6, -1.1, 2.1, -1.6]
const CIRCLE_PATH = 'M26 30 C 22 8, 168 2, 176 20 C 184 38, 40 44, 12 30 C 0 22, 48 6, 104 8'

let state = {
  enabled: true,
  volume: 0.7,
  profile: 'thock',
  count: 0,
  permission: true,
  profiles: Object.entries(PROFILE_LOOKS).map(([id, look]) => ({ id, name: look.name })), // replaced by native list
}
const keyEls = new Map()
let lastPopAt = 0
let previewTimers = []

// ---------- keyboard ----------

function buildKeyboard() {
  const board = $('#keyboard')
  KEY_ROWS.forEach((row, r) => {
    const rowEl = document.createElement('div')
    rowEl.className = 'row'
    for (const [label, code, w = 1] of row) {
      const key = document.createElement('button')
      key.type = 'button'
      key.tabIndex = -1
      key.className = 'key'
      key.textContent = label
      key.dataset.code = code
      key.style.setProperty('--w', w)
      key.style.setProperty('--i', r)
      key.setAttribute('aria-label', `play ${label || 'space'}`)
      rowEl.append(key)
      keyEls.set(code, [...(keyEls.get(code) ?? []), key])
    }
    board.append(rowEl)
  })

  let held = null
  board.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key')
    if (!key) return
    held = Number(key.dataset.code)
    pressKey(held, true)
  })
  window.addEventListener('pointerup', () => {
    if (held === null) return
    pressKey(held, false)
    held = null
  })
}

function animateKey(code, isDown) {
  const els = keyEls.get(code) ?? []
  els.forEach((el) => el.classList.toggle('down', isDown))
  if (isDown && els[0]) popWord(els[0], code)
}

/** A key pressed from inside the UI (mouse or preview): animate + ask native to play it. */
function pressKey(code, isDown) {
  animateKey(code, isDown)
  send('press', { code, down: isDown })
  if (isDown) renderCount(state.count + 1)
}

function popWord(keyEl, code) {
  const now = performance.now()
  const layer = $('#pops')
  if (prefersCalm || !state.enabled || now - lastPopAt < POP_THROTTLE_MS || layer.childElementCount >= MAX_POPS) return
  lastPopAt = now

  const look = PROFILE_LOOKS[state.profile] ?? PROFILE_LOOKS.thock
  const word = code === 36 && look.enter ? look.enter : look.words[Math.floor(Math.random() * look.words.length)]
  const box = layer.getBoundingClientRect()
  const k = keyEl.getBoundingClientRect()
  const pop = document.createElement('span')
  pop.className = Math.random() < 0.3 ? 'pop alt' : 'pop'
  pop.textContent = word
  pop.style.left = `${k.left - box.left + k.width / 2}px`
  pop.style.top = `${k.top - box.top}px`
  layer.append(pop)

  const tilt = Math.random() * 24 - 12
  const drift = Math.random() * 30 - 15
  pop.animate(
    [
      { transform: `rotate(${tilt}deg) scale(0.4)`, opacity: 0 },
      { transform: `translate(${drift * 0.4}px, -14px) rotate(${tilt}deg) scale(1.15)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${drift}px, -34px) rotate(${tilt * 1.4}deg) scale(1)`, opacity: 0 },
    ],
    { duration: 720, easing: 'cubic-bezier(.2,.8,.3,1)' },
  ).onfinish = () => pop.remove()
}

// ---------- switches (sticky notes) ----------

function renderNotes() {
  const list = $('#notes')
  if (list.childElementCount !== state.profiles.length) {
    list.replaceChildren(...state.profiles.map(noteFor))
  }
  for (const btn of list.querySelectorAll('.note')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.id === state.profile))
  }
}

function noteFor({ id, name }, i) {
  const look = PROFILE_LOOKS[id] ?? { color: 'yellow', spec: '', words: ['tk'] }
  const li = document.createElement('li')
  li.style.setProperty('--i', i)
  li.innerHTML = `
    <button class="note note--${look.color}" type="button" style="--r:${NOTE_TILTS[i % NOTE_TILTS.length]}deg">
      <svg class="circle" viewBox="0 0 190 44" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="${CIRCLE_PATH}"/></svg>
      <span class="note-name"></span>
      <span class="note-spec">${look.spec}</span>
      <span class="pin" aria-hidden="true"></span>
    </button>`
  const btn = li.querySelector('.note')
  btn.dataset.id = id
  btn.querySelector('.note-name').textContent = name // names come from native: textContent, not innerHTML
  btn.addEventListener('click', () => pickProfile(id))
  return li
}

function pickProfile(id) {
  state = { ...state, profile: id }
  send('setProfile', { value: id })
  renderNotes()
  playPreview()
}

function playPreview() {
  previewTimers.forEach(clearTimeout)
  previewTimers = PREVIEW_KEYS.flatMap((code, i) => [
    setTimeout(() => pressKey(code, true), i * PREVIEW_GAP_MS),
    setTimeout(() => pressKey(code, false), i * PREVIEW_GAP_MS + PREVIEW_HOLD_MS),
  ])
}

// ---------- power stamp ----------

function renderPower() {
  const stamp = $('#power')
  stamp.setAttribute('aria-pressed', String(state.enabled))
  stamp.setAttribute('aria-label', state.enabled ? 'Sound on' : 'Sound off')
  $('#power-word').textContent = state.enabled ? 'ON' : 'OFF'
}

function togglePower() {
  state = { ...state, enabled: !state.enabled }
  send('setEnabled', { value: state.enabled })
  renderPower()
  renderStatus()
  if (prefersCalm) return
  $('#power').animate(
    [
      { transform: 'rotate(-10deg) scale(1)' },
      { transform: 'translateY(-12px) rotate(-17deg) scale(1.16)', offset: 0.35 },
      { transform: 'rotate(-10deg) scale(0.92)', offset: 0.7 },
      { transform: 'rotate(-10deg) scale(1)' },
    ],
    { duration: 420, easing: 'ease-out' },
  )
  if (state.enabled) setTimeout(() => { pressKey(49, true); setTimeout(() => pressKey(49, false), 90) }, 260)
}

// ---------- volume ruler ----------

function buildRuler() {
  $('#ruler-nums').replaceChildren(...Array.from({ length: 11 }, (_, n) => {
    const s = document.createElement('span')
    s.textContent = n
    return s
  }))
  const input = $('#volume')
  input.addEventListener('input', () => {
    state = { ...state, volume: Number(input.value) }
    send('setVolume', { value: state.volume })
    renderVolume()
  })
  input.addEventListener('change', () => { pressKey(0, true); setTimeout(() => pressKey(0, false), PREVIEW_HOLD_MS) })
}

function renderVolume() {
  const input = $('#volume')
  if (document.activeElement !== input) input.value = state.volume
  $('.ruler').style.setProperty('--v', state.volume)
}

// ---------- status, permission, counter ----------

function renderStatus() {
  const el = $('#status')
  const [text, cls] = !state.permission ? ['NEEDS YOUR OK', 'is-blocked'] : state.enabled ? ['LISTENING', ''] : ['MUTED', 'is-muted']
  el.textContent = text
  el.className = `status ${cls}`
}

function renderCount(count) {
  state = { ...state, count }
  const el = $('#count')
  el.textContent = count.toLocaleString()
  if (!prefersCalm) el.animate([{ transform: 'translateY(-3px) rotate(-3deg)' }, { transform: 'none' }], { duration: 160 })
}

function render() {
  renderNotes()
  renderPower()
  renderVolume()
  renderStatus()
  $('#permission').hidden = state.permission
  $('#count').textContent = state.count.toLocaleString()
}

// ---------- native -> JS ----------

window.mech = {
  state(next) {
    state = { ...state, ...next }
    render()
  },
  key(code, isDown, count) {
    animateKey(code, isDown)
    if (isDown && Number.isFinite(count)) renderCount(count)
  },
}

// ---------- boot ----------

function bootDecor() {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  $('#stamp-date').textContent = `${pad(now.getDate())}·${pad(now.getMonth() + 1)}·${String(now.getFullYear()).slice(2)}`
  $('#mat-ruler').replaceChildren(...Array.from({ length: 46 }, (_, i) => {
    const s = document.createElement('span')
    s.textContent = i
    return s
  }))
}

function bootInput() {
  $('#power').addEventListener('click', togglePower)
  $('#grant').addEventListener('click', () => send('openPermissions'))
  $('#portfolio').addEventListener('click', (e) => {
    if (!isApp) return
    e.preventDefault()
    send('openPortfolio')
  })

  if (isApp) {
    // Native already hears every key; stop WebKit from beeping at unhandled ones. Keep ⌘ shortcuts.
    document.addEventListener('keydown', (e) => { if (!e.metaKey) e.preventDefault() })
    return
  }
  // Browser demo: map DOM keys onto the drawing.
  const byLabel = new Map(KEY_ROWS.flat().map(([label, code]) => [label, code]))
  const named = { ' ': 49, Enter: 36, Backspace: 51, Tab: 48, Shift: 56, Escape: 53, CapsLock: 57, Meta: 55, Alt: 58, Control: 59, ArrowLeft: 123, ArrowUp: 126, ArrowDown: 125, ArrowRight: 124 }
  const codeOf = (e) => named[e.key] ?? byLabel.get(e.key.toLowerCase())
  document.addEventListener('keydown', (e) => {
    const code = codeOf(e)
    if (code === undefined || e.repeat) return
    e.preventDefault()
    window.mech.key(code, true, state.count + 1)
  })
  document.addEventListener('keyup', (e) => {
    const code = codeOf(e)
    if (code !== undefined) window.mech.key(code, false)
  })
}

buildKeyboard()
buildRuler()
bootDecor()
bootInput()
render()
send('ready')
