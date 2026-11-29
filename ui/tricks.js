'use strict'
// Tricks: teach mouse buttons + modifier keys custom actions. Pick on the desk, choose in the trick shop.
// Uses globals from app.js (state, ui, send, $, keyEls, mascot) at call time.

const GESTURE_NAMES = { click: 'click', double: 'double click', hold: 'long press' }
const KEY_GESTURE_NAMES = { double: 'double tap', hold: 'hold alone' }
const GROUP_ORDER = ['windows', 'navigate', 'view', 'media', 'edit', 'system', 'apps']
// Display order Ctrl, Alt, Shift, Win/⌘. Windows spells them out and joins with '+' (Ctrl+C); macOS uses glyphs (⌘C).
const MOD_SYMBOLS = IS_WINDOWS
  ? { ctrl: 'Ctrl', opt: 'Alt', shift: 'Shift', cmd: 'Win' }
  : { ctrl: '⌃', opt: '⌥', shift: '⇧', cmd: '⌘' }
const COMBO_JOIN = IS_WINDOWS ? '+' : ''
const GESTURE_ICONS = {
  click: '<circle cx="15" cy="10" r="4"/>',
  double: '<circle cx="9" cy="10" r="4"/><circle cx="21" cy="10" r="4"/>',
  hold: '<circle cx="7" cy="10" r="4"/><rect x="11" y="8" width="17" height="4" rx="2"/>',
}

/** Leave any shortcut recording, in the UI *and* natively (native would otherwise eat the next key). */
function stopRecording() {
  if (ui.recording || ui.recordingMoment) send('cancelRecord')
  ui = { ...ui, recording: false, recordingMoment: false }
}

function triggerEl(id) {
  if (id.startsWith('key.')) return keyEls.get(Number(id.slice(4)))?.[0] ?? null
  const button = id.slice('mouse.'.length)
  return button === 'middle' ? $('.mouse-wheel') : $(`.mouse-btn[data-button="${button}"]`)
}

const triggerById = (id) => state.trickTriggers.find((t) => t.id === id)
const trickFor = (trigger, gesture) => state.tricks.find((t) => t.trigger === trigger && t.gesture === gesture)
const hasTrick = (trigger) => state.tricks.some((t) => t.trigger === trigger)
const gestureName = (trigger, g) => (trigger?.device === 'key' ? KEY_GESTURE_NAMES : GESTURE_NAMES)[g] ?? g

function keyLabel(code) {
  const label = (BOARD_LAYOUTS.full.flat().find(([, c]) => c === code) ?? KEY_ROWS.flat().find(([, c]) => c === code))?.[0] ?? EXTRA_KEY_LABELS[code]
  if (label === '') return 'Space'
  return label?.length === 1 ? label.toUpperCase() : label ?? `key ${code}`
}

/** ⌘⇧K on macOS, Ctrl+Shift+K on Windows: modifiers in Ctrl, Alt, Shift, Win/⌘ order, then the key. */
function comboText(keyCode, modifiers) {
  const mods = Object.keys(MOD_SYMBOLS).filter((m) => modifiers?.includes(m)).map((m) => MOD_SYMBOLS[m])
  return [...mods, keyLabel(keyCode)].join(COMBO_JOIN)
}

function actionLabel(action) {
  if (!action) return 'nothing yet'
  if (action.kind === 'shortcut') return comboText(action.keyCode, action.modifiers)
  if (action.kind === 'openApp') return `open ${action.name ?? 'app'}`
  return state.trickActions.find((a) => a.kind === action.kind)?.name ?? action.kind
}

// ---------- render ----------

function renderTricks() {
  const isTricks = ui.mode === 'tricks'
  for (const tab of document.querySelectorAll('.folder-tabs [role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.mode === ui.mode))
  $('#sound-pane').hidden = ui.mode !== 'sounds'
  $('#trick-pane').hidden = ui.mode !== 'tricks'
  $('#deck-pane').hidden = ui.mode !== 'deck'
  renderDeck()
  $('.desk').classList.toggle('is-tricks', isTricks)
  renderDeskMarks()
  if (!isTricks) return

  $('#trick-perm').hidden = state.accessibility
  $('#tricks-on').checked = state.tricksEnabled
  $('#trick-empty').hidden = Boolean(ui.trigger)
  renderTriggerChips()
  renderSlots()
  renderPicker()
}

function renderDeskMarks() {
  for (const el of document.querySelectorAll('.trickable, .has-trick')) el.classList.remove('trickable', 'has-trick', 'is-picked')
  if (ui.mode !== 'tricks') return
  for (const t of state.trickTriggers) {
    const el = triggerEl(t.id)
    if (!el) continue
    el.classList.add('trickable')
    el.classList.toggle('has-trick', hasTrick(t.id))
    el.classList.toggle('is-picked', t.id === ui.trigger)
  }
}

function renderTriggerChips() {
  $('#trigger-chips').replaceChildren(...state.trickTriggers.map((t) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = `chip${hasTrick(t.id) ? ' has-trick' : ''}`
    chip.textContent = t.name
    chip.style.setProperty('--chip', 'var(--lilac)')
    chip.setAttribute('aria-pressed', String(t.id === ui.trigger))
    chip.addEventListener('click', () => selectTrigger(t.id))
    return chip
  }))
}

function renderSlots() {
  const trigger = triggerById(ui.trigger)
  $('#slots').replaceChildren(...(trigger?.gestures ?? []).map((g) => {
    const trick = trickFor(trigger.id, g)
    const li = document.createElement('li')
    li.className = `slot${g === ui.gesture ? ' is-active' : ''}`
    li.innerHTML = `
      <button class="slot-main" type="button">
        <svg viewBox="0 0 30 20" aria-hidden="true">${GESTURE_ICONS[g] ?? ''}</svg>
        <span class="slot-text"><span class="slot-gesture"></span><span class="slot-action"></span></span>
      </button>
      <button class="slot-test" type="button">test ▶</button>`
    li.querySelector('.slot-gesture').textContent = gestureName(trigger, g)
    const action = li.querySelector('.slot-action')
    action.textContent = actionLabel(trick?.action)
    action.classList.toggle('is-empty', !trick)
    li.querySelector('.slot-main').addEventListener('click', () => { stopRecording(); ui = { ...ui, gesture: g }; renderTricks() })
    const test = li.querySelector('.slot-test')
    test.hidden = !trick
    test.addEventListener('click', () => { send('testTrick', { trigger: trigger.id, gesture: g }); if (!isApp) window.mech.trickFired(trigger.id, g) })
    return li
  }))
}

function renderPicker() {
  const picker = $('#picker')
  if (!ui.trigger || !ui.gesture) { picker.replaceChildren(); return }
  if (ui.recording) {
    picker.innerHTML = '<div class="recording">press your shortcut… <button type="button">cancel</button></div>'
    picker.querySelector('button').addEventListener('click', () => { stopRecording(); renderTricks() })
    return
  }
  const current = trickFor(ui.trigger, ui.gesture)?.action.kind ?? 'none'
  const groups = GROUP_ORDER.map((group) => [group, state.trickActions.filter((a) => a.group === group)]).filter(([, list]) => list.length)
  const none = pill({ kind: 'none', name: 'nothing' }, current)
  none.classList.add('is-none')
  picker.replaceChildren(
    groupEl('', [none]),
    ...groups.map(([group, list]) => groupEl(group, list.map((a) => pill(a, current)))),
  )
}

function groupEl(title, pills) {
  const div = document.createElement('div')
  div.className = 'picker-group'
  if (title) {
    const label = document.createElement('span')
    label.className = 'fig'
    label.textContent = title
    div.append(label)
  }
  div.append(...pills)
  return div
}

function pill(action, current) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'pill'
  btn.textContent = action.name
  btn.setAttribute('aria-pressed', String(action.kind === current))
  btn.addEventListener('click', () => chooseAction(action.kind))
  return btn
}

// ---------- actions ----------

// ---------- camera: zoom the desk onto the picked button ----------

const ZOOM = { mouse: 2.3, key: 1.75 }

function zoomTo(id) {
  const rig = $('.rig')
  const el = id && triggerEl(id)
  if (!el) { zoomOut(); return }
  // Work in the rig's un-zoomed space using its *current* (possibly mid-flight) matrix,
  // so hopping between buttons flies directly from wherever the camera is now.
  const m = new DOMMatrix(getComputedStyle(rig).transform === 'none' ? undefined : getComputedStyle(rig).transform)
  const desk = $('.desk').getBoundingClientRect()
  const r = rig.getBoundingClientRect()
  const t = el.getBoundingClientRect()
  const restLeft = r.left - m.e
  const restTop = r.top - m.f
  const cx = (t.left + t.width / 2 - r.left) / m.a
  const cy = (t.top + t.height / 2 - r.top) / m.d
  const scale = id.startsWith('mouse.') ? ZOOM.mouse : ZOOM.key
  const dx = desk.left + desk.width / 2 - restLeft - cx * scale
  const dy = desk.top + desk.height * 0.46 - restTop - cy * scale
  rig.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`
  $('.desk').classList.add('is-zoomed')
  rects.invalidate()
}

function zoomOut() {
  $('.rig').style.transform = ''
  $('.desk').classList.remove('is-zoomed')
  rects.invalidate()
}

/** Folder tabs slide like pages where view transitions exist (WebView2, recent WebKit); instant elsewhere. */
function withPageTurn(update) {
  if (prefersCalm || !document.startViewTransition) { update(); return }
  document.startViewTransition(update)
}

function selectTrigger(id) {
  const trigger = triggerById(id)
  if (!trigger) return
  stopRecording()
  ui = { ...ui, mode: 'tricks', trigger: id, gesture: trigger.gestures[0] }
  renderTricks()
  zoomTo(id)
  mascot.say(`what should ${trigger.name.toLowerCase()} do?`, { force: true })
}

function chooseAction(kind) {
  if (kind === 'openApp') { send('pickApp'); return }
  if (kind === 'shortcut') {
    ui = { ...ui, recording: true }
    send('recordShortcut')
    renderTricks()
    if (!isApp) setTimeout(() => window.mech.recorded({ keyCode: 40, modifiers: ['cmd', 'shift'] }), 900) // browser demo
    return
  }
  saveTrick({ kind })
}

function saveTrick(action) {
  const { trigger, gesture } = ui
  if (!trigger || !gesture) return
  send('setTrick', { trigger, gesture, action })
  const others = state.tricks.filter((t) => !(t.trigger === trigger && t.gesture === gesture))
  state = { ...state, tricks: action.kind === 'none' ? others : [...others, { trigger, gesture, action }] }
  renderTricks()
  if (action.kind !== 'none') celebrate(trigger, '✦ learned!')
}

function celebrate(trigger, word) {
  const el = triggerEl(trigger)
  if (!el) return
  el.classList.remove('is-picked')
  void el.getBoundingClientRect() // restart the pop animation
  el.classList.add('is-picked')
  pops.burst($('#pops'), el, word, { color: 'var(--lilac)' })
}

function bootTricks() {
  for (const tab of document.querySelectorAll('.folder-tabs [role="tab"]')) {
    tab.addEventListener('click', () => {
      const mode = tab.dataset.mode
      if (mode === ui.mode) return
      stopRecording()
      ui = { ...ui, mode } // set now: the page-turn callback runs a frame later
      withPageTurn(renderTricks)
      if (mode === 'tricks' && ui.trigger) zoomTo(ui.trigger); else zoomOut()
      if (mode === 'tricks' && !ui.trigger) mascot.say('click a lilac button ✦', { force: true })
      tour.notify(mode)
    })
  }
  $('#mouse').addEventListener('click', (e) => {
    const part = e.target.closest('[data-button]')
    if (ui.mode === 'tricks' && part?.classList.contains('trickable')) selectTrigger(`mouse.${part.dataset.button}`)
  })
  $('#tricks-on').addEventListener('change', (e) => {
    state = { ...state, tricksEnabled: e.target.checked }
    send('setTricksEnabled', { value: state.tricksEnabled })
  })
  $('#grant-ax').addEventListener('click', () => send('openAccessibility'))
  $('.rig').addEventListener('transitionend', (e) => { // camera landed (keycap transitions bubble here too: ignore them)
    if (e.target === e.currentTarget && e.propertyName === 'transform') rects.invalidate()
  })
  $('#zoom-out').addEventListener('click', () => { stopRecording(); ui = { ...ui, trigger: null, gesture: null }; zoomOut(); renderTricks() })
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !$('.desk').classList.contains('is-zoomed')) return
    stopRecording()
    ui = { ...ui, trigger: null, gesture: null }
    zoomOut()
    renderTricks()
  })

  Object.assign(window.mech, {
    trickFired(trigger, gesture) {
      const trick = trickFor(trigger, gesture)
      celebrate(trigger, trick ? actionLabel(trick.action) : '✦')
    },
    pickedApp(app) {
      if (app?.path) saveTrick({ kind: 'openApp', path: app.path, name: app.name })
    },
    recorded(rec) {
      ui = { ...ui, recording: false }
      if (!rec || rec.keyCode < 0) {
        renderTricks()
        mascot.say('I need Accessibility on to record that', { force: true })
        return
      }
      saveTrick({ kind: 'shortcut', keyCode: rec.keyCode, modifiers: rec.modifiers ?? [] })
    },
  })
}
