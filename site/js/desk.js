'use strict'
// The hero desk: type anywhere on the page → keys press, sound plays, the whole page reacts.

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
const SHOWN_VOICES = ['thock', 'clack', 'clicky', 'buckling', 'typewriter', 'bubble', 'raindrop', 'blip']
const FAMILY_COLOR = { thocky: 'var(--mint-soft)', clacky: 'var(--butter)', clicky: 'var(--sky)', silly: 'var(--pink)' }
const WORDS = { thocky: ['THOCK', 'tok', 'dunk'], clacky: ['CLACK!', 'tak', 'klak'], clicky: ['CLICK!', 'tik', 'klik'], silly: ['POP!', 'blip', 'boing'] }
const STAR_FILLS = ['var(--butter)', 'var(--pink)', 'var(--sky)', 'var(--mint-soft)']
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
const SHAKE_PX = 2
const POP_GAP_MS = 70
const JIGGLE_GAP_MS = 110

const desk = {
  voice: 'thock',
  keys: 0,
  combo: 0,
  lastKeyAt: 0,
  keyTimes: [],
  lastPopAt: 0,
  lastJiggleAt: 0,
  lastLineAt: 0,
  belt: 0,
  els: new Map(),
  byDom: new Map(),
}

// ---------- build ----------

function buildKeyboard() {
  const board = $('#keyboard')
  LAYOUT.forEach((row, r) => {
    const rowEl = document.createElement('div')
    rowEl.className = 'row'
    rowEl.style.setProperty('--row', r)
    for (const [label, mac, w, dom] of row) {
      const key = document.createElement('button')
      key.type = 'button'
      key.className = 'key'
      key.tabIndex = -1
      key.textContent = label
      key.dataset.mac = mac
      key.style.setProperty('--w', w)
      key.setAttribute('aria-label', `play ${label || 'space'}`)
      rowEl.append(key)
      desk.els.set(mac, [...(desk.els.get(mac) ?? []), key])
      if (dom) desk.byDom.set(dom, mac)
    }
    board.append(rowEl)
  })
  let held = null
  board.addEventListener('pointerdown', (e) => {
    const key = e.target.closest('.key')
    if (!key) return
    e.stopPropagation() // a key, not a mouse click
    held = Number(key.dataset.mac)
    keyEvent(held, true)
  })
  addEventListener('pointerup', () => { if (held !== null) { keyEvent(held, false); held = null } })
}

function buildVoices() {
  $('#voices').replaceChildren(...SHOWN_VOICES.map((id) => {
    const v = VOICES[id]
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'voice'
    btn.dataset.id = id
    btn.style.setProperty('--c', FAMILY_COLOR[v.family])
    btn.innerHTML = '<b></b><span></span>'
    btn.querySelector('b').textContent = v.name
    btn.querySelector('span').textContent = v.family
    btn.setAttribute('aria-pressed', String(id === desk.voice))
    btn.addEventListener('click', (e) => { e.stopPropagation(); pickVoice(id) })
    return btn
  }))
}

function pickVoice(id) {
  desk.voice = id
  unlock()
  for (const b of document.querySelectorAll('.voice')) b.setAttribute('aria-pressed', String(b.dataset.id === id))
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
  const pan = el ? panOf(el) : 0
  Sound.key(desk.voice, mac, isDown, pan)
  if (!isDown) return

  const now = performance.now()
  desk.keys += 1
  desk.combo = now - desk.lastKeyAt < COMBO_GAP_MS ? desk.combo + 1 : 1
  desk.lastKeyAt = now
  desk.keyTimes = [...desk.keyTimes.filter((t) => now - t < WPM_WINDOW_MS), now]

  $('#keys').textContent = desk.keys.toLocaleString()
  renderCombo()
  moveBelts()
  jiggleStickers(now)
  if (mac === 49 || mac === 36) shake()
  if (el) burst(el, mac === 36 && desk.voice === 'typewriter' ? 'DING!' : pick(WORDS[VOICES[desk.voice].family]))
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
  el.querySelector('span').textContent = desk.combo >= 50 ? 'legend!' : desk.combo >= 25 ? 'on fire!' : 'combo!'
  el.classList.add('on')
  if (!calm) el.animate([{ transform: 'scale(1.3) rotate(-5deg)' }, { transform: 'scale(1) rotate(-2deg)' }], { duration: 200, easing: 'cubic-bezier(.3,1.6,.5,1)', fill: 'forwards' })
  const milestone = LINES.milestone[desk.combo]
  if (milestone) { say(milestone, true); burst($('#combo'), `x${desk.combo}!`, 'var(--tomato)') }
}

function tickWpm() {
  const now = performance.now()
  desk.keyTimes = desk.keyTimes.filter((t) => now - t < WPM_WINDOW_MS)
  const wpm = Math.round((desk.keyTimes.length / 5) * (60_000 / WPM_WINDOW_MS))
  $('#wpm').textContent = wpm
  $('#needle').style.transform = `rotate(${-80 + Math.min(wpm / WPM_FULL, 1) * 160}deg)`
}

function moveBelts() {
  desk.belt -= 8
  for (const el of document.querySelectorAll('#belt, .hazard-text')) {
    const half = el.scrollWidth / 2
    el.style.setProperty('--belt', `${half ? desk.belt % half : 0}px`)
  }
}

function jiggleStickers(now) {
  if (calm || now - desk.lastJiggleAt < JIGGLE_GAP_MS) return
  desk.lastJiggleAt = now
  for (const s of document.querySelectorAll('.sticker')) {
    const a = (Math.random() * 2 - 1) * 5
    s.animate([{ transform: 'none' }, { transform: `rotate(${a}deg) scale(1.06)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.3,1.6,.5,1)' })
  }
}

function shake() {
  if (calm) return
  $('#page').animate([{ translate: '0 0' }, { translate: `${SHAKE_PX}px -${SHAKE_PX / 2}px` }, { translate: `-${SHAKE_PX}px ${SHAKE_PX / 2}px` }, { translate: '0 0' }], { duration: 130 })
}

function burst(target, word, fill) {
  const now = performance.now()
  const layer = $('#pops')
  if (calm || now - desk.lastPopAt < POP_GAP_MS || layer.childElementCount > 10) return
  desk.lastPopAt = now
  const box = layer.getBoundingClientRect(), t = target.getBoundingClientRect()
  const pts = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2, j = 0.85 + Math.random() * 0.3, o = i % 2 === 0
    return `${(46 + Math.cos(a) * (o ? 46 : 30) * j).toFixed(1)},${(31 + Math.sin(a) * (o ? 31 : 19) * j).toFixed(1)}`
  }).join(' ')
  const pop = document.createElement('span')
  pop.className = 'pop'
  pop.style.left = `${t.left - box.left + t.width / 2}px`
  pop.style.top = `${t.top - box.top + 4}px`
  pop.innerHTML = `<svg viewBox="0 0 92 62"><polygon points="${pts}" fill="${fill ?? pick(STAR_FILLS)}"/></svg><b></b>`
  pop.querySelector('b').textContent = word
  layer.append(pop)
  const tilt = Math.random() * 30 - 15, drift = Math.random() * 44 - 22
  pop.animate([
    { transform: `rotate(${tilt}deg) scale(0.2)`, opacity: 0 },
    { transform: `translate(${drift * 0.3}px,-18px) rotate(${tilt}deg) scale(1.18)`, opacity: 1, offset: 0.22 },
    { transform: `translate(${drift * 0.6}px,-28px) rotate(${tilt * 0.6}deg) scale(1)`, opacity: 1, offset: 0.6 },
    { transform: `translate(${drift}px,-46px) rotate(${tilt}deg) scale(0.85)`, opacity: 0 },
  ], { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => pop.remove()
}

// ---------- mouse ----------

function mouseEvent(button, isDown, target) {
  const el = $(`.mouse-btn[data-button="${button}"]`)
  el?.classList.toggle('down', isDown)
  Sound.mouse(button, isDown)
  if (!isDown) return
  if (el && !calm) $('#mouse').animate([{ transform: 'none' }, { transform: 'scale(0.96, 0.92) translateY(3px)' }, { transform: 'none' }], { duration: 180 })
  if (target?.closest?.('#desk')) burst(el ?? target, 'click!', 'var(--lilac)')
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

// ---------- sound gate ----------

function unlock() {
  if (!Sound.unlock()) return
  $('#desk').classList.add('on')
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
    if (deskVisible && SCROLL_KEYS.has(e.code) && !e.metaKey && !e.ctrlKey) e.preventDefault() // play, don't scroll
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
    mouseEvent(part?.dataset.button ?? BUTTONS[e.button] ?? 'left', true, e.target)
  })
  addEventListener('pointerup', (e) => {
    const part = e.target.closest('.mouse-btn')
    if (e.pointerType === 'mouse' || part) mouseEvent(part?.dataset.button ?? BUTTONS[e.button] ?? 'left', false)
  })
  $('#gate').addEventListener('click', () => { unlock(); say('sound on! go on, type.', true) })
}

// ---------- entrance choreography ----------

function entrance() {
  const title = $('.hero h1')
  for (const word of title.querySelectorAll('.word')) {
    const text = word.textContent
    word.textContent = ''
    for (const ch of text) {
      const span = document.createElement('span')
      span.className = 'char'
      span.textContent = ch
      span.setAttribute('aria-hidden', 'true')
      word.append(span)
    }
  }
  if (calm) return
  const ease = 'cubic-bezier(.3,1.5,.5,1)'
  title.querySelectorAll('.char, .for').forEach((el, i) => {
    el.animate([{ transform: 'translateY(-70%) rotate(-14deg) scale(0.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 650, delay: 80 + i * 45, easing: ease, fill: 'backwards' })
  })
  title.animate([{ '--mis-x': '16px', '--mis-y': '12px' }, { '--mis-x': '5px', '--mis-y': '4px' }], { duration: 1100, delay: 300, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'backwards' })
  $('.tagline').animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 600, delay: 620, easing: 'ease-out', fill: 'backwards' })
  $('.hero-side').animate([{ opacity: 0, transform: 'translateX(30px)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 520, easing: ease, fill: 'backwards' })
  $('#desk').animate([{ opacity: 0, transform: 'translateY(60px) rotate(1.5deg)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: 420, easing: ease, fill: 'backwards' })
  document.querySelectorAll('.row').forEach((row, i) => {
    row.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 760 + i * 60, easing: ease, fill: 'backwards' })
  })
  document.querySelectorAll('.voice').forEach((v, i) => {
    v.animate([{ opacity: 0, transform: 'translateX(24px) rotate(6deg)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: 1000 + i * 50, easing: ease, fill: 'backwards' })
  })
  document.querySelectorAll('.sticker').forEach((s, i) => {
    s.animate([{ opacity: 0, transform: 'scale(1.8) rotate(-20deg)' }, { opacity: 1, transform: 'none' }], { duration: 480, delay: 1250 + i * 120, easing: ease, fill: 'backwards' })
  })
  $('.buddy').animate([{ opacity: 0, transform: 'translateY(50px) scale(0.6)' }, { opacity: 1, transform: 'none' }], { duration: 700, delay: 1450, easing: ease, fill: 'backwards' })
}

buildKeyboard()
buildVoices()
bootInput()
entrance()
setInterval(tickWpm, 500)
setTimeout(blink, 2500)
