'use strict'
// The hero unit: type anywhere on the page → keys light on the screen, sound plays, Clacky reacts.

const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const $ = (s) => document.querySelector(s)
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// [label, mac key code, width (u), DOM KeyboardEvent.code]
const F = (n, mac) => [`F${n}`, mac, 1.125, `F${n}`]
const LAYOUT = [
  [['esc', 53, 1.5, 'Escape'], F(1, 122), F(2, 120), F(3, 99), F(4, 118), F(5, 96), F(6, 97), F(7, 98), F(8, 100), F(9, 101), F(10, 109), F(11, 103), F(12, 111)],
  [['`', 50, 1, 'Backquote'], ...'1234567890'.split('').map((d, i) => [d, [18, 19, 20, 21, 23, 22, 26, 28, 25, 29][i], 1, `Digit${d}`]), ['-', 27, 1, 'Minus'], ['=', 24, 1, 'Equal'], ['delete', 51, 2, 'Backspace']],
  [['tab', 48, 1.5, 'Tab'], ...'qwertyuiop'.split('').map((c, i) => [c, [12, 13, 14, 15, 17, 16, 32, 34, 31, 35][i], 1, `Key${c.toUpperCase()}`]), ['[', 33, 1, 'BracketLeft'], [']', 30, 1, 'BracketRight'], ['\\', 42, 1.5, 'Backslash']],
  [['caps', 57, 1.75, 'CapsLock'], ...'asdfghjkl'.split('').map((c, i) => [c, [0, 1, 2, 3, 5, 4, 38, 40, 37][i], 1, `Key${c.toUpperCase()}`]), [';', 41, 1, 'Semicolon'], ["'", 39, 1, 'Quote'], ['return', 36, 2.25, 'Enter']],
  [['shift', 56, 2.25, 'ShiftLeft'], ...'zxcvbnm'.split('').map((c, i) => [c, [6, 7, 8, 9, 11, 45, 46][i], 1, `Key${c.toUpperCase()}`]), [',', 43, 1, 'Comma'], ['.', 47, 1, 'Period'], ['/', 44, 1, 'Slash'], ['shift', 60, 2.75, 'ShiftRight']],
  [['fn', 63, 1, ''], ['⌃', 59, 1, 'ControlLeft'], ['⌥', 58, 1, 'AltLeft'], ['⌘', 55, 1.25, 'MetaLeft'], ['', 49, 4.5, 'Space'], ['⌘', 54, 1.25, 'MetaRight'], ['⌥', 61, 1, 'AltRight'], ['←', 123, 1, 'ArrowLeft'], ['↑', 126, 1, 'ArrowUp'], ['↓', 125, 1, 'ArrowDown'], ['→', 124, 1, 'ArrowRight']],
]
// Phones get a phone-shaped board: 10 keys wide, 4 rows. Same mac codes, so sounds and pan stay identical.
const FLAT = new Map(LAYOUT.flat().map((k) => [k[3] || k[0], k]))
const K = (dom, label, w) => { const [l, mac, ww] = FLAT.get(dom); return [label ?? l, mac, w ?? ww, dom] }
const GAP = (w) => [null, null, w, '']
const letters = (s) => s.split('').map((c) => K(`Key${c.toUpperCase()}`))
const COMPACT_LAYOUT = [
  letters('qwertyuiop'),
  [GAP(0.5), ...letters('asdfghjkl'), GAP(0.5)],
  [K('ShiftLeft', '⇧', 1.5), ...letters('zxcvbnm'), K('Backspace', '⌫', 1.5)],
  [K('AltLeft', '⌥', 1.25), K('MetaLeft', '⌘', 1.25), K('Space', 'space', 5), K('Enter', 'return', 2.5)],
]
const COMPACT = matchMedia('(max-width: 599px)')
// narrow full boards swap long legends for glyphs, so labels stay ≥ 11px and still fit the caps
const NARROW = matchMedia('(max-width: 760px), (orientation: landscape) and (max-height: 500px)')
const SHORT_LABELS = { delete: '⌫', return: '⏎', shift: '⇧', caps: '⇪', tab: '⇥' }
const TAP_UI = matchMedia('(hover: none) and (pointer: coarse), (max-width: 599px)')
const HAPTIC_MS = 8
const NEAR_KEY_PX = 8 // a tap in the gutter between caps still lands on the closest one

// the app's bank: every keyboard voice, grouped by family (two rows of eight on wide screens)
const FAMILIES = {
  thocky: { title: 'Thocky', wave: 'M2 10 C 8 -2, 14 -2, 20 10 S 34 18, 44 10' },
  clacky: { title: 'Clacky', wave: 'M2 12 L8 2 L12 14 L18 4 L24 12 L30 6 L36 12 L44 10' },
  clicky: { title: 'Clicky', wave: 'M2 10 L10 10 L12 0 L14 16 L16 10 L28 10 L30 2 L32 14 L34 10 L44 10' },
  silly: { title: 'Silly', wave: 'M2 10 C 6 0, 10 0, 12 10 C 14 18, 20 18, 22 8 C 24 0, 32 2, 34 10 C 36 16, 42 16, 44 8' },
}
const LINES = {
  busy: ['ooh, {voice}!', 'nice rhythm', 'that sounds tasty', 'keep going~'],
  fast: ['WHOA. speedy!', 'my ears!!', 'certified fast hands'],
  milestone: { 25: 'x25! on fire', 50: 'x50?! legend', 100: 'x100. I need a nap.' },
  click: ['click click', 'mouse too? fancy'],
}

const COMBO_GAP_MS = 450
const COMBO_SHOW_AT = 5
const WPM_WINDOW_MS = 10_000
const WPM_FULL = 140
const TURN_ON_GRACE_MS = 600 // the click that turned the sound on doesn't also flip the switch back off
const GRILLE = { cols: 40, rows: 17, pitch: 8.6, x0: 4.3, y0: 6.2 }

const desk = {
  voice: 'thock',
  keys: 0,
  clicks: 0,
  combo: 0,
  lastKeyAt: 0,
  keyTimes: [],
  lastLineAt: 0,
  soundOnAt: 0,
  isMuted: false,
  els: new Map(),
  byDom: new Map(),
}

// ---------- build ----------

function buildKeyboard() {
  const board = $('#keyboard')
  const compact = COMPACT.matches
  const short = !compact && NARROW.matches
  board.classList.toggle('is-compact', compact)
  desk.els = new Map()
  board.replaceChildren(...(compact ? COMPACT_LAYOUT : LAYOUT).map((row) => {
    const rowEl = document.createElement('div')
    rowEl.className = 'row'
    let x = 0 // left edge in key units: drives the left-to-right re-cap ripple (--col)
    for (const [label, mac, w] of row) {
      x += w
      if (mac === null) { // spacer that indents the home row
        const gap = document.createElement('span')
        gap.className = 'key-gap'
        gap.style.setProperty('--w', w)
        rowEl.append(gap)
        continue
      }
      const key = document.createElement('button')
      key.type = 'button'
      key.className = label.length > 1 || '⇧⌫⌥⌘'.includes(label) ? 'key mod' : 'key'
      key.tabIndex = -1
      key.textContent = short ? SHORT_LABELS[label] ?? label : label
      if ('⇧⌫⏎⇪⇥⌥⌘⌃'.includes(key.textContent) && key.textContent) key.classList.add('glyph')
      key.dataset.mac = mac
      key.style.setProperty('--w', w)
      key.style.setProperty('--col', Math.round(x - w))
      key.setAttribute('aria-label', `play ${label || 'space'}`)
      rowEl.append(key)
      desk.els.set(mac, [...(desk.els.get(mac) ?? []), key])
    }
    return rowEl
  }))
}

function nearestKey(board, x, y) {
  let best = null, bestD = NEAR_KEY_PX
  for (const key of board.querySelectorAll('.key')) {
    const r = key.getBoundingClientRect()
    const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
    if (d < bestD) { best = key; bestD = d }
  }
  return best
}

// One entry per finger (or mouse), so two-thumb taps and slides never leave a key stuck down.
function bootKeys() {
  for (const row of LAYOUT) for (const [, mac, , dom] of row) if (dom) desk.byDom.set(dom, mac)
  const board = $('#keyboard')
  const held = new Map() // pointerId → mac
  const press = (id, key) => {
    const mac = Number(key.dataset.mac)
    if (held.get(id) === mac) return
    release(id)
    held.set(id, mac)
    keyEvent(mac, true)
  }
  const release = (id) => {
    if (!held.has(id)) return
    const mac = held.get(id)
    held.delete(id)
    if (![...held.values()].includes(mac)) keyEvent(mac, false)
  }
  board.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key') ?? nearestKey(board, e.clientX, e.clientY)
    if (!key) return
    e.stopPropagation() // a key, not a mouse click
    unlock()
    // touch captures the pointer to the first key; let go so a sliding finger can play the next one
    if (e.target.hasPointerCapture?.(e.pointerId)) e.target.releasePointerCapture(e.pointerId)
    if (e.pointerType !== 'mouse' && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(HAPTIC_MS)
    press(e.pointerId, key)
  })
  board.addEventListener('pointerover', (e) => {
    const key = held.has(e.pointerId) && e.target.closest('.key')
    if (key) press(e.pointerId, key)
  })
  // pointercancel: the browser took the gesture over (page scroll), so let the key up
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => release(e.pointerId))
  const rebuild = () => { [...held.keys()].forEach(release); buildKeyboard() }
  COMPACT.addEventListener('change', rebuild)
  NARROW.addEventListener('change', rebuild)
}

// Voice keycaps on recessed plates, one plate per family, like the app's bank.
function buildVoices() {
  const groups = Object.entries(FAMILIES).map(([family, f]) => {
    const ids = Object.keys(VOICES).filter((id) => VOICES[id].family === family)
    const group = document.createElement('div')
    group.className = 'fam'
    group.style.setProperty('--span', ids.length)
    group.style.setProperty('--n', ids.length)
    group.innerHTML = `<div class="fam-label"><span></span><svg viewBox="0 0 46 16" aria-hidden="true"><path d="${f.wave}"/></svg><i aria-hidden="true"></i><b></b></div><ul class="plate"></ul>`
    group.querySelector('span').textContent = f.title
    group.querySelector('b').textContent = ids.length
    group.querySelector('.plate').replaceChildren(...ids.map((id) => {
      const li = document.createElement('li')
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'cap'
      btn.dataset.id = id
      btn.innerHTML = `<span class="face"><span class="cap-name"></span><svg class="wv" viewBox="0 0 46 16" aria-hidden="true"><path d="${f.wave}"/></svg></span>`
      btn.querySelector('.cap-name').textContent = VOICES[id].name
      btn.setAttribute('aria-pressed', String(id === desk.voice))
      btn.addEventListener('click', (e) => { e.stopPropagation(); pickVoice(id) })
      li.append(btn)
      return li
    }))
    return group
  })
  $('#voices').replaceChildren(...groups)
}

let rippleFlip = false
function showVoice(id) {
  const v = VOICES[id]
  $('#voice-name').textContent = v.name
  $('#voice-family').textContent = `${v.family}, now playing`
  $('#voice-wave').setAttribute('d', FAMILIES[v.family].wave)
  const board = $('#keyboard')
  board.dataset.family = v.family
  board.dataset.voice = id
  if (calm) return
  rippleFlip = !rippleFlip
  board.classList.remove('recap-a', 'recap-b')
  board.classList.add(rippleFlip ? 'recap-a' : 'recap-b')
}

function pickVoice(id) {
  desk.voice = id
  unlock()
  for (const b of document.querySelectorAll('.cap')) b.setAttribute('aria-pressed', String(b.dataset.id === id))
  showVoice(id)
  ;[4, 34, 36].forEach((code, i) => { // "hi⏎": typewriter dings
    setTimeout(() => keyEvent(code, true), i * 140)
    setTimeout(() => keyEvent(code, false), i * 140 + 70)
  })
}

// ---------- key → everything ----------

function keyEvent(mac, isDown) {
  const els = desk.els.get(mac) ?? []
  els.forEach((el) => el.classList.toggle('down', isDown))
  const el = els[0]
  if (!desk.isMuted) Sound.key(desk.voice, mac, isDown, el ? panOf(el) : 0)
  if (!isDown) return

  const now = performance.now()
  desk.keys += 1
  desk.combo = now - desk.lastKeyAt < COMBO_GAP_MS ? desk.combo + 1 : 1
  desk.lastKeyAt = now
  desk.keyTimes = [...desk.keyTimes.filter((t) => now - t < WPM_WINDOW_MS), now]

  $('#keys').textContent = desk.keys.toLocaleString()
  renderCombo()
  mascotReact(el)
}

function panOf(el) {
  const k = el.getBoundingClientRect(), b = $('#keyboard').getBoundingClientRect()
  return ((k.left + k.width / 2 - b.left) / b.width) * 1.4 - 0.7
}

function renderCombo() {
  const el = $('#combo')
  clearTimeout(renderCombo.t)
  renderCombo.t = setTimeout(() => el.classList.remove('on'), COMBO_GAP_MS + 400)
  if (desk.combo < COMBO_SHOW_AT) return
  $('#combo-n').textContent = `x${desk.combo}`
  el.querySelector('small').textContent = desk.combo >= 50 ? 'legend' : desk.combo >= 25 ? 'on fire' : 'combo'
  el.classList.add('on')
  if (!calm) el.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.22,1,.36,1)' })
  const milestone = LINES.milestone[desk.combo]
  if (milestone) say(milestone, true)
}

function tickWpm() {
  const now = performance.now()
  desk.keyTimes = desk.keyTimes.filter((t) => now - t < WPM_WINDOW_MS)
  const wpm = Math.round((desk.keyTimes.length / 5) * (60_000 / WPM_WINDOW_MS))
  $('#wpm').textContent = wpm
  $('#wpm-bar').style.width = `${Math.min(wpm / WPM_FULL, 1) * 100}%`
}

// ---------- mouse ----------

function mouseEvent(button, isDown) {
  const el = $(`.mouse-btn[data-button="${button}"]`)
  el?.classList.toggle('down', isDown)
  if (!desk.isMuted) Sound.mouse(button, isDown)
  if (!isDown) return
  desk.clicks += 1
  $('#clicks').textContent = desk.clicks.toLocaleString()
  if (performance.now() - desk.lastLineAt > 4000 && Math.random() < 0.3) say(pick(LINES.click))
}

// ---------- Clacky ----------

function say(text, force = false) {
  const now = performance.now()
  if (!force && now - desk.lastLineAt < 2200) return
  desk.lastLineAt = now
  const b = $('#bubble')
  b.textContent = text
  b.classList.remove('hide')
  clearTimeout(say.t)
  say.t = setTimeout(() => b.classList.add('hide'), 4200)
}

function mascotReact(target) {
  const m = $('#mascot')
  if (target) {
    const r = m.getBoundingClientRect(), t = target.getBoundingClientRect()
    const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height * 0.4)
    const len = Math.hypot(dx, dy) || 1
    m.querySelector('.m-pupils').style.transform = `translate(${(dx / len) * 3.2}px,${(dy / len) * 3.2}px)`
  }
  if (!calm) m.querySelector('.m-body').animate([{ transform: 'none' }, { transform: 'scale(1.07,0.88)' }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
  const fast = desk.combo >= 18
  m.classList.toggle('is-dizzy', fast)
  m.classList.toggle('is-happy', !fast && desk.combo >= 4)
  if (fast) say(pick(LINES.fast))
  else if (desk.combo >= 4) say(pick(LINES.busy).replace('{voice}', VOICES[desk.voice].name.toLowerCase()))
  clearTimeout(mascotReact.t)
  mascotReact.t = setTimeout(() => { m.classList.remove('is-dizzy', 'is-happy'); m.querySelector('.m-pupils').style.transform = '' }, 1400)
}

function blink() {
  if (!calm) $('#mascot .m-eyes').animate([{ transform: 'none' }, { transform: 'scaleY(0.1)' }, { transform: 'none' }], { duration: 150 })
  setTimeout(blink, 2600 + Math.random() * 3600)
}

// ---------- power: browsers need a gesture before sound, so the switch is the gate ----------

function renderPower() {
  const isOn = $('#unit').classList.contains('is-on') && !desk.isMuted
  $('#power').setAttribute('aria-pressed', String(isOn))
  $('#power-word').textContent = isOn ? 'Sound on' : 'Sound off'
  $('#power-hint').textContent = isOn ? 'Flip it to hush the page' : desk.isMuted ? 'Flip it to hear the keys again' : 'Flip it, or just start typing'
  $('#unit').classList.toggle('is-muted', desk.isMuted)
  document.querySelector('.lcd-hint .when-on').textContent = desk.isMuted ? 'Sound off' : 'Sound on'
}

function unlock() {
  if (!Sound.unlock()) return
  const unit = $('#unit')
  if (unit.classList.contains('is-on')) return
  unit.classList.add('is-on')
  desk.soundOnAt = performance.now()
  renderPower()
}

function bootPower() {
  $('#power').addEventListener('click', () => {
    const wasJustTurnedOn = performance.now() - desk.soundOnAt < TURN_ON_GRACE_MS
    unlock()
    if (!wasJustTurnedOn) desk.isMuted = !desk.isMuted
    renderPower()
    if (!desk.isMuted) say(TAP_UI.matches ? 'sound on! go on, tap.' : 'sound on! go on, type.', true)
  })
}

// ---------- input ----------

let deskVisible = true
const SCROLL_KEYS = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'])

function bootInput() {
  new IntersectionObserver(([e]) => { deskVisible = e.isIntersecting }, { threshold: 0.25 }).observe($('#desk'))
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('input, textarea, [contenteditable]')) return
    unlock()
    const mac = desk.byDom.get(e.code)
    if (mac === undefined || e.repeat) return
    const isControl = e.target.closest?.('button, a, summary, video') // Space still presses a focused control
    if (deskVisible && SCROLL_KEYS.has(e.code) && !isControl && !e.metaKey && !e.ctrlKey) e.preventDefault() // play, don't scroll
    keyEvent(mac, true)
  })
  // macOS browsers swallow other keys' keyup while ⌘ is held, and blur drops them all: release what's still down.
  const releaseAll = () => desk.els.forEach((els, mac) => { if (els.some((el) => el.classList.contains('down'))) keyEvent(mac, false) })
  addEventListener('keyup', (e) => {
    const mac = desk.byDom.get(e.code)
    if (mac !== undefined) keyEvent(mac, false)
    if (e.key === 'Meta') releaseAll()
  })
  addEventListener('blur', releaseAll)
  const BUTTONS = ['left', 'middle', 'right']
  addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' && !e.target.closest('#mouse')) { unlock(); return }
    unlock()
    const part = e.target.closest('.mouse-btn')
    mouseEvent(part?.dataset.button ?? BUTTONS[e.button] ?? 'left', true)
  })
  addEventListener('pointerup', (e) => {
    const part = e.target.closest('.mouse-btn')
    if (e.pointerType === 'mouse' || part) mouseEvent(part?.dataset.button ?? BUTTONS[e.button] ?? 'left', false)
  })
  // iOS Safari only lets audio start inside touchend/click; pointerdown may be too early. Retry there (cheap no-op once running).
  for (const type of ['touchend', 'click']) addEventListener(type, () => Sound.unlock(), { capture: true, passive: true })
}

// ---------- decor + entrance ----------

/** Speaker grille: holes punched in a waveform envelope (same drawing as the app). */
function drawGrille() {
  const mid = (GRILLE.rows - 1) / 2
  const holes = []
  for (let c = 0; c < GRILLE.cols; c++) {
    const t = c / (GRILLE.cols - 1)
    const level = Math.abs(Math.sin(c * 0.53) * 0.62 + Math.sin(c * 0.19 + 1.3) * 0.38) * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15)))
    const half = Math.max(1, Math.round(level * mid))
    for (let r = mid - half; r <= mid + half; r++) {
      holes.push(`<use href="#hole" x="${(GRILLE.x0 + c * GRILLE.pitch).toFixed(1)}" y="${(GRILLE.y0 + r * GRILLE.pitch).toFixed(1)}"/>`)
    }
  }
  $('#grille').innerHTML = holes.join('')
}

function entrance() {
  if (calm) return
  const ease = 'cubic-bezier(.2,.8,.3,1)'
  const rise = (el, delay, dy = 18) => el?.animate([{ opacity: 0, transform: `translateY(${dy}px)` }, { opacity: 1, transform: 'none' }], { duration: 700, delay, easing: ease, fill: 'backwards' })
  rise($('.hero h1'), 60)
  rise($('.hero-side'), 180)
  rise($('#unit'), 280, 36)
  document.querySelectorAll('.row').forEach((row, i) => rise(row, 620 + i * 50, 10))
  document.querySelectorAll('.cap').forEach((cap, i) => rise(cap, 700 + i * 18, 6))
  $('.buddy').animate([{ opacity: 0, transform: 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 1100, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' })
}

if (TAP_UI.matches) $('#bubble').textContent = "psst. I'm Clacky. go on, tap a key."
buildKeyboard()
bootKeys()
buildVoices()
showVoice(desk.voice)
$('#keyboard').classList.remove('recap-a', 'recap-b') // no ripple on first paint
drawGrille()
bootPower()
bootInput()
entrance()
setInterval(tickWpm, 500)
setTimeout(blink, 2500)
