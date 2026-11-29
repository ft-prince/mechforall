'use strict'
// Talks to the native shell via window.webkit.messageHandlers.mech (macOS) or window.chrome.webview (Windows),
// same commands either way (contract: see README). Opened in a plain browser it runs as a silent visual demo.

const bridge = window.webkit?.messageHandlers?.mech
  ?? (IS_WINDOWS ? { postMessage: (message) => window.chrome.webview.postMessage(message) } : undefined)
const isApp = Boolean(bridge)
const send = (cmd, data = {}) => bridge?.postMessage({ cmd, ...data })
const $ = (sel) => document.querySelector(sel)

const PREVIEW_KEYS = [4, 34, RETURN_KEY] // h, i, return. Typewriter gets its ding.
const PREVIEW_GAP_MS = 150
const PREVIEW_HOLD_MS = 70
const WPM_WINDOW_MS = 10_000
const WPM_FULL_BAR = 120
const SCROLL_STEP_PX = 4

let state = {
  enabled: true,
  mouseEnabled: true,
  keyboardProfile: 'thock',
  mouseProfile: 'office',
  keyboardVolume: 0.7,
  mouseVolume: 0.6,
  pitchWobble: 0.04,
  permission: true,
  keyCount: 0,
  clickCount: 0,
  mutedApps: [],
  frontApp: null,
  ...DEMO_STATE,
}
let ui = { tab: 'keyboard', filter: 'all', mode: 'sounds', trigger: null, gesture: null, recording: false }
const keyEls = new Map()
let keyTimes = []
let previewTimers = []
let wheelOffset = 0
let mascot
let beltOffset = 0
const BELT_STEP_PX = 7

/** Real input happened: blink the status dot and nudge the ticker belt. */
function heartbeat() {
  if (prefersCalm) return
  $('.ticket-dot').animate([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 220 })
  const track = $('#ticker')
  beltOffset = (beltOffset - BELT_STEP_PX) % (track.scrollWidth / 2)
  track.style.setProperty('--belt', `${beltOffset}px`)
}

// ---------- desk: keyboard + mouse drawing ----------

function buildKeyboard() {
  const board = $('#keyboard')
  KEY_ROWS.forEach((row) => {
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
    if (ui.mode === 'tricks') {
      if (key.classList.contains('trickable')) selectTrigger(`key.${key.dataset.code}`)
      return
    }
    held = Number(key.dataset.code)
    pressKey(held, true)
  })
  window.addEventListener('pointerup', () => {
    if (held === null) return
    pressKey(held, false)
    held = null
  })
}

const keyboardProfile = () => state.keyboardProfiles.find((p) => p.id === state.keyboardProfile) ?? state.keyboardProfiles[0]
const mouseProfile = () => state.mouseProfiles.find((p) => p.id === state.mouseProfile) ?? state.mouseProfiles[0]

function wordFor(code) {
  const profile = keyboardProfile()
  const special = WORDS_BY_ID[profile?.id]
  if (code === RETURN_KEY && special?.enter) return special.enter
  return pick(special?.words ?? FAMILIES[profile?.family]?.words ?? FAMILIES.clacky.words)
}

function animateKey(code, isDown) {
  const els = keyEls.get(code) ?? []
  els.forEach((el) => el.classList.toggle('down', isDown))
  if (!isDown) return
  heartbeat()
  combo.hit()
  if (code === 49 || code === RETURN_KEY) shake($('.desk'))
  const now = performance.now()
  keyTimes = [...keyTimes.filter((t) => now - t < WPM_WINDOW_MS), now]
  const word = wordFor(code)
  if (isAudible('keyboard') && els[0]) pops.burst($('#pops'), els[0], word, { color: pick(STAR_COLORS) })
  mascot.onKey({ target: els[0], name: keyboardProfile()?.name ?? '', word })
}

/** Pressed from inside the UI (mouse on a drawn key, or a preview): animate + ask native to play it. */
function pressKey(code, isDown) {
  animateKey(code, isDown)
  send('press', { code, down: isDown })
  if (isDown) renderCounts({ keyCount: state.keyCount + 1 })
}

function animateMouse(button, isDown) {
  const el = button === 'middle' ? $('.mouse-wheel') : $(`.mouse-btn[data-button="${button}"]`)
  el?.classList.toggle('down', isDown)
  if (!isDown || !el) return
  heartbeat()
  const mouse = $('#mouse')
  mouse.classList.remove('click')
  void mouse.getBoundingClientRect() // restart the squish animation
  mouse.classList.add('click')
  if (isAudible('mouse')) pops.burst($('#pops'), el, pick(FAMILIES.mouse.words), { color: 'var(--lilac)' })
  mascot.onMouse(el, 'click')
}

function animateScroll(direction) {
  wheelOffset = (wheelOffset + direction * SCROLL_STEP_PX) % 16
  $('#wheel').style.transform = `translateY(${wheelOffset}px)`
  const wheel = $('.mouse-wheel')
  if (isAudible('mouse')) pops.burst($('#pops'), wheel, 'tik', { plain: true })
  mascot.onMouse(wheel, 'scroll')
}

function isAudible(device) {
  if (!state.enabled || state.frontApp?.muted) return false
  return device === 'mouse' ? state.mouseEnabled : true
}

// ---------- sound shop ----------

function profilesForTab() {
  if (ui.tab === 'mouse') return state.mouseProfiles.map((p) => ({ ...p, family: p.custom ? 'custom' : 'mouse' }))
  return state.keyboardProfiles.filter((p) => ui.filter === 'all' || p.family === ui.filter)
}

let shopSignature = ''
function renderShop() {
  for (const tab of document.querySelectorAll('.seg [role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.tab === ui.tab))
  $('#kb-n').textContent = state.keyboardProfiles.length
  $('#ms-n').textContent = state.mouseProfiles.length

  const families = new Set(state.keyboardProfiles.map((p) => p.family))
  if (ui.filter !== 'all' && !families.has(ui.filter)) ui = { ...ui, filter: 'all' }
  const selectedFamily = state.keyboardProfiles.find((p) => p.id === state.keyboardProfile)?.family
  if (ui.tab === 'keyboard' && ui.filter !== 'all' && selectedFamily === 'custom' && ui.filter !== 'custom') ui = { ...ui, filter: 'all' }
  const list = profilesForTab()
  const signature = `${ui.tab}|${ui.filter}|${list.map((p) => p.id + p.name).join()}`
  if (signature !== shopSignature) {
    shopSignature = signature
    renderChips()
    $('#cards').replaceChildren(...list.map(cardFor), importCard(list.length))
  }
  const selected = ui.tab === 'mouse' ? state.mouseProfile : state.keyboardProfile
  for (const card of document.querySelectorAll('.card')) card.setAttribute('aria-pressed', String(card.dataset.id === selected))
}

function renderChips() {
  const chips = $('#chips')
  if (ui.tab === 'mouse') {
    chips.innerHTML = '<span class="hand" style="font-size:18px;color:var(--ink-soft)">tip: scroll a notched wheel for ticks</span>'
    return
  }
  const hasCustom = state.keyboardProfiles.some((p) => p.family === 'custom')
  const families = Object.keys(FAMILIES).filter((f) => f !== 'mouse' && (f !== 'custom' || hasCustom))
  chips.replaceChildren(...['all', ...families].map((family) => {
    const chip = document.createElement('button')
    chip.type = 'button'
    chip.className = 'chip'
    chip.textContent = FAMILIES[family]?.label ?? family
    chip.style.setProperty('--chip', FAMILIES[family]?.chip ?? 'var(--butter)')
    chip.setAttribute('aria-pressed', String(ui.filter === family))
    chip.addEventListener('click', () => { ui = { ...ui, filter: family }; renderShop() })
    return chip
  }))
}

function cardFor(profile, i) {
  const family = FAMILIES[profile.family] ?? FAMILIES.clacky
  const li = document.createElement('li')
  li.style.setProperty('--i', i)
  const card = document.createElement('button')
  card.type = 'button'
  card.className = `card card--${profile.family}`
  card.dataset.id = profile.id
  card.innerHTML = `
    <span class="card-badge" aria-hidden="true">on!</span>
    <span class="card-name"></span>
    <span class="card-meta"><span class="card-family">${family.label}</span><svg viewBox="0 0 46 16" aria-hidden="true"><path d="${family.wave}"/></svg></span>`
  card.querySelector('.card-name').textContent = profile.name // names come from native: never innerHTML
  card.addEventListener('click', () => pickProfile(profile.id))
  li.append(card)
  if (profile.custom) li.append(removeButton(profile))
  return li
}

/** Two-step delete so a stray click can't nuke a pack. */
function removeButton(profile) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'card-remove'
  btn.textContent = 'remove'
  btn.setAttribute('aria-label', `Remove ${profile.name}`)
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    if (!btn.classList.contains('is-armed')) {
      btn.classList.add('is-armed')
      btn.textContent = 'sure?'
      setTimeout(() => { btn.classList.remove('is-armed'); btn.textContent = 'remove' }, 2500)
      return
    }
    send('removePack', { id: profile.id })
  })
  return btn
}

function importCard(i) {
  const li = document.createElement('li')
  li.style.setProperty('--i', i)
  li.innerHTML = '<button class="import-card" type="button">+ your own sounds<small>.wav .mp3 .m4a .flac · mechvibes packs</small></button>'
  li.querySelector('button').addEventListener('click', () => send('importPack', { device: ui.tab }))
  return li
}

function pickProfile(id) {
  if (ui.tab === 'mouse') {
    state = { ...state, mouseProfile: id }
    send('setMouseProfile', { value: id })
    renderShop()
    previewMouse()
  } else {
    state = { ...state, keyboardProfile: id }
    send('setKeyboardProfile', { value: id })
    renderShop()
    previewKeys()
  }
}

function schedule(steps) {
  previewTimers.forEach(clearTimeout)
  previewTimers = steps.map(([ms, fn]) => setTimeout(fn, ms))
}

function previewKeys() {
  schedule(PREVIEW_KEYS.flatMap((code, i) => [
    [i * PREVIEW_GAP_MS, () => pressKey(code, true)],
    [i * PREVIEW_GAP_MS + PREVIEW_HOLD_MS, () => pressKey(code, false)],
  ]))
}

function previewMouse() {
  const click = (button, at) => [
    [at, () => { animateMouse(button, true); send('mousePress', { button, down: true }) }],
    [at + PREVIEW_HOLD_MS, () => { animateMouse(button, false); send('mousePress', { button, down: false }) }],
  ]
  const tick = (at) => [at, () => { animateScroll(1); send('mouseScroll') }]
  schedule([...click('left', 200), ...click('right', 420), tick(640), tick(700), tick(760)])
}

// ---------- header: status ticket + power ----------

function renderHeader() {
  const power = $('#power')
  power.setAttribute('aria-pressed', String(state.enabled))
  power.setAttribute('aria-label', state.enabled ? 'All sounds on' : 'All sounds off')
  $('#power-word').textContent = state.enabled ? 'ON' : 'OFF'

  const front = state.frontApp
  const [main, sub, cls] =
    !state.permission ? ['needs your ok', 'click the sticker below', 'is-blocked']
    : !state.enabled ? ['muted', 'press the big button', 'is-off']
    : front?.muted ? ['hushed', `quiet in ${front.name} · tap to unhush`, 'is-hushed']
    : front ? ['listening', `in ${front.name} · tap to hush`, '']
    : ['listening', 'everywhere', '']
  $('#status').textContent = main
  $('#here-label').textContent = sub
  $('#here').className = `ticket ${cls}`

  mascot.setQuiet(
    !state.permission ? mascot.lines.blocked
    : !state.enabled ? mascot.lines.off
    : front?.muted ? mascot.lines.quiet.replace('{app}', front.name)
    : null,
  )
}

function togglePower() {
  state = { ...state, enabled: !state.enabled }
  send('setEnabled', { value: state.enabled })
  renderHeader()
  if (state.enabled) setTimeout(() => { pressKey(49, true); setTimeout(() => pressKey(49, false), 90) }, 120)
}

function toggleHere() {
  const front = state.frontApp
  if (!front || !state.permission) return
  send('setAppMuted', { bundleId: front.bundleId, muted: !front.muted })
  state = { ...state, frontApp: { ...front, muted: !front.muted } }
  renderHeader()
}

// ---------- mixer ----------

const SLIDERS = [
  { id: 'kv', key: 'keyboardVolume', cmd: 'setKeyboardVolume', max: 1, show: (v) => Math.round(v * 100) },
  { id: 'mv', key: 'mouseVolume', cmd: 'setMouseVolume', max: 1, show: (v) => Math.round(v * 100) },
  { id: 'pw', key: 'pitchWobble', cmd: 'setPitchWobble', max: 0.2, show: (v) => `±${Math.round(v * 100)}%` },
  { id: 'rm', key: 'room', cmd: 'setRoom', max: 1, show: (v) => Math.round(v * 100) },
]

function buildMixer() {
  for (const s of SLIDERS) {
    const input = $(`#${s.id}`)
    input.addEventListener('input', () => {
      state = { ...state, [s.key]: Number(input.value) }
      send(s.cmd, { value: state[s.key] })
      renderMixer()
    })
  }
  $('#kv').addEventListener('change', previewKeys)
  $('#pw').addEventListener('change', previewKeys)
  $('#rm').addEventListener('change', previewKeys)
  $('#mv').addEventListener('change', previewMouse)
  $('#mouse-on').addEventListener('change', (e) => {
    state = { ...state, mouseEnabled: e.target.checked }
    send('setMouseEnabled', { value: state.mouseEnabled })
    renderMixer()
  })
}

function renderMixer() {
  for (const s of SLIDERS) {
    const input = $(`#${s.id}`)
    if (document.activeElement !== input) input.value = state[s.key]
    input.style.setProperty('--v', state[s.key] / s.max)
    $(`#${s.id}-out`).textContent = s.show(state[s.key])
  }
  $('#mouse-on').checked = state.mouseEnabled
  $('#mv').disabled = !state.mouseEnabled
  $('#quiet-n').textContent = state.mutedApps.length
}

// ---------- quiet apps dialog ----------

function renderApps(apps) {
  const list = $('#apps')
  const focusedId = document.activeElement?.closest?.('.app-row')?.dataset.bundleId
  if (!apps.length) {
    list.innerHTML = '<li class="apps-empty hand">no apps running? suspicious.</li>'
    return
  }
  list.replaceChildren(...apps.map((app) => {
    const li = document.createElement('li')
    li.className = `app-row${app.muted ? ' is-muted' : ''}`
    li.dataset.bundleId = app.bundleId
    const icon = app.icon?.startsWith('data:image/png;base64,') ? document.createElement('img') : document.createElement('i')
    if (icon.tagName === 'IMG') { icon.src = app.icon; icon.alt = '' } else { icon.className = 'app-initial'; icon.textContent = (app.name[0] ?? '?').toUpperCase() }
    const name = document.createElement('span')
    name.textContent = app.name
    const toggle = document.createElement('label')
    toggle.className = 'switch'
    toggle.innerHTML = '<input type="checkbox" role="switch"><i aria-hidden="true"></i>'
    const box = toggle.querySelector('input')
    box.checked = app.muted
    box.setAttribute('aria-label', `Quiet in ${app.name}`)
    box.addEventListener('change', () => {
      li.classList.toggle('is-muted', box.checked)
      send('setAppMuted', { bundleId: app.bundleId, muted: box.checked })
    })
    li.append(icon, name, toggle)
    return li
  }))
  if (focusedId) [...list.querySelectorAll('.app-row')].find((r) => r.dataset.bundleId === focusedId)?.querySelector('input')?.focus()
}

// ---------- stats ----------

function renderCounts(next) {
  const prev = state
  state = { ...state, ...next }
  for (const [key, id] of [['keyCount', 'key-count'], ['clickCount', 'click-count']]) {
    const el = $(`#${id}`)
    el.textContent = state[key].toLocaleString()
    if (state[key] !== prev[key] && !prefersCalm) el.animate([{ transform: 'translateY(-4px) rotate(-4deg)' }, { transform: 'none' }], { duration: 180 })
  }
}

function tickWpm() {
  const now = performance.now()
  keyTimes = keyTimes.filter((t) => now - t < WPM_WINDOW_MS)
  const wpm = Math.round((keyTimes.length / 5) * (60_000 / WPM_WINDOW_MS))
  $('#wpm').textContent = wpm
  $('#wpm-bar').style.width = `${Math.min(wpm / WPM_FULL_BAR, 1) * 100}%`
}

// ---------- render all ----------

function render() {
  renderDevices() // first: registers the extra keys tricks/animations look up
  renderHeader()
  renderShop()
  renderTricks()
  renderMixer()
  renderCounts({})
  $('#permission').hidden = state.permission
}

// ---------- native -> JS ----------

window.mech = {
  state(next) { state = { ...state, ...next }; render() },
  key(code, isDown, keyCount) {
    animateKey(code, isDown)
    if (isDown && Number.isFinite(keyCount)) renderCounts({ keyCount })
  },
  mouse(button, isDown, clickCount) {
    animateMouse(button, isDown)
    if (isDown && Number.isFinite(clickCount)) renderCounts({ clickCount })
  },
  scroll(direction) { animateScroll(direction > 0 ? 1 : -1) },
  apps(list) { if (Array.isArray(list)) renderApps(list) },
  toast(t) { if (t?.text) toast(t.kind, String(t.text)) },
}

// ---------- boot ----------

function bootDecor() {
  document.documentElement.classList.toggle('win', IS_WINDOWS)
  const items = TICKER_TEXT.map((t) => `<span>✦ ${t}</span>`).join('')
  $('#ticker').innerHTML = items + items // doubled so the loop is seamless
}

function bootInput() {
  $('#power').addEventListener('click', togglePower)
  $('#here').addEventListener('click', toggleHere)
  $('#grant').addEventListener('click', () => send('openPermissions'))
  $('#open-quiet').addEventListener('click', () => { $('#quiet').showModal(); send('listApps') })
  for (const tab of document.querySelectorAll('.seg [role="tab"]')) {
    tab.addEventListener('click', () => { ui = { ...ui, tab: tab.dataset.tab }; renderShop() })
  }
  $('#portfolio').addEventListener('click', (e) => {
    if (!isApp) return
    e.preventDefault()
    send('openPortfolio')
  })

  if (isApp) {
    // Native already hears every key; stop the web view beeping at unhandled ones. Keep ⌘ / Ctrl shortcuts.
    document.addEventListener('keydown', (e) => {
      if (e.metaKey || (IS_WINDOWS && e.ctrlKey) || e.key === 'Tab' || e.key === 'Escape' || e.target.closest?.('button, [role="button"], input, label, dialog')) return
      e.preventDefault()
    })
    return
  }
  bootBrowserDemo()
}

/** Plain-browser demo: DOM events stand in for the native taps. */
function bootBrowserDemo() {
  const byLabel = new Map(KEY_ROWS.flat().map(([label, code]) => [label, code]))
  const named = { ' ': 49, Enter: 36, Backspace: 51, Tab: 48, Shift: 56, Escape: 53, CapsLock: 57, Meta: 55, Alt: 58, Control: 59, ArrowLeft: 123, ArrowUp: 126, ArrowDown: 125, ArrowRight: 124 }
  const codeOf = (e) => DOM_EXTRA_CODES[e.code] ?? named[e.key] ?? byLabel.get(e.key.toLowerCase())
  document.addEventListener('keydown', (e) => {
    const code = codeOf(e)
    if (code === undefined || e.repeat) return
    e.preventDefault()
    learnKey(code)
    window.mech.key(code, true, state.keyCount + 1)
  })
  document.addEventListener('keyup', (e) => {
    const code = codeOf(e)
    if (code !== undefined) window.mech.key(code, false)
  })
  const buttonOf = (e) => ['left', 'middle', 'right', 'back', 'forward'][e.button] ?? `b${e.button}`
  document.addEventListener('mousedown', (e) => {
    learnButton(e.button)
    window.mech.mouse(buttonOf(e), true, state.clickCount + 1)
  })
  document.addEventListener('mouseup', (e) => window.mech.mouse(buttonOf(e), false))
  document.addEventListener('wheel', (e) => window.mech.scroll(e.deltaY > 0 ? 1 : -1), { passive: true })
}

mascot = createMascot($('#mascot'), $('#bubble'))
buildKeyboard()
buildMixer()
bootDecor()
bootInput()
bootTricks()
bootDeck()
bootDevices()
render()
setInterval(tickWpm, 500)
send('ready')
