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
const keyTimes = [] // key-down times in the WPM window, oldest first: pushed per key, trimmed in tickWpm (never rebuilt)
let previewTimers = []
let wheelOffset = 0
let mascot
const MOUSE_NAME_MAX = 14 // the drawn mouse's label; longer pack names get an ellipsis

/** Real input happened: blink the status light. */
function heartbeat() {
  if (prefersCalm) return
  $('.ticket-dot').animate([{ transform: 'scale(1.6)', filter: 'brightness(1.3)' }, { transform: 'none' }], { duration: 220 })
}

// ---------- desk: keyboard + mouse drawing ----------

// ---------- board size: 60 · 75 · TKL · full ----------

const BOARD_KEY = 'mfa.board' // a size the user picked by hand; absent = follow the detected keys
let drawnSize = null
let drawnCodeSet = new Set() // codes on the drawn board (devices.js: everything else goes to the extra strip)

const storage = {
  get(key) { try { return localStorage.getItem(key) } catch { return null } }, // storage can be off (private mode, file://)
  set(key, value) { try { localStorage.setItem(key, value) } catch { /* not persisted: still works this session */ } },
}

/** Numpad seen → full; nav cluster seen → TKL; otherwise the compact 75% the app always drew. */
function autoBoardSize(detected) {
  if (detected.some((c) => NUMPAD_CODES.has(c))) return 'full'
  if (detected.some((c) => NAV_CODES.has(c))) return 'tkl'
  return '75'
}

function boardSize() {
  const picked = storage.get(BOARD_KEY)
  return BOARD_LAYOUTS[picked] ? picked : autoBoardSize(state.detectedKeys ?? [])
}

function renderBoard() {
  const size = boardSize()
  if (size !== drawnSize) drawKeyboard(size)
  for (const btn of document.querySelectorAll('#board-size button')) btn.setAttribute('aria-pressed', String(btn.dataset.size === size))
}

/** Redraws the keycaps for `size`. Codes stay macOS codes, so echo, previews and tricks keep working on every size. */
function drawKeyboard(size) {
  const board = $('#keyboard')
  for (const code of drawnCodeSet) keyEls.delete(code)
  for (const [, code] of BOARD_LAYOUTS[size].flat()) keyEls.delete(code) // a key moving from the extra strip onto the board
  drawnCodeSet = new Set()
  if (drawnSize !== null && ui.mode === 'tricks') zoomOut()
  board.replaceChildren(...BOARD_LAYOUTS[size].map(rowEl))
  board.dataset.size = size
  drawnSize = size
  shownKeys = null // devices.js: re-sort the extra strip quietly (no "new key!" cheer for a board change)
  renderDevices()
  fitBoard()
}

// ---------- fit: the drawn board grows with the window ----------

const FIT = { minU: 14, maxU: 48, mouseU: 2.1, gapU: 0.9, rowU: 0.9, padU: 0.35 } // in key units
let fitFrame = 0

/** Board width in key units (widest row) and its row count. */
function boardUnits(size) {
  const rows = BOARD_LAYOUTS[size]
  return { wide: Math.max(...rows.map((row) => row.reduce((sum, [, , w = 1]) => sum + w, 0))), tall: rows.length }
}

/** One key unit (--u) from the stage's free space, so the board, mouse and pops scale together. */
function fitBoard() {
  const stage = $('.stage')
  if (!drawnSize || !stage.clientWidth) return
  const { wide, tall } = boardUnits(drawnSize)
  const byWidth = stage.clientWidth / (wide + FIT.mouseU + FIT.gapU)
  const byHeight = stage.clientHeight / (tall * FIT.rowU + FIT.padU)
  const u = Math.max(FIT.minU, Math.min(FIT.maxU, byWidth, byHeight))
  $('.desk').style.setProperty('--u', `${u.toFixed(2)}px`)
  rects.invalidate()
  if ($('.desk').classList.contains('is-zoomed') && ui.trigger) zoomTo(ui.trigger) // keep the camera on the picked button
}

function watchStage() {
  new ResizeObserver(() => {
    cancelAnimationFrame(fitFrame)
    fitFrame = requestAnimationFrame(fitBoard)
  }).observe($('.stage'))
}

function rowEl(row) {
  const el = document.createElement('div')
  el.className = 'row'
  let x = 0 // left edge in key units: drives the left-to-right waves (--col)
  for (const [label, code, w = 1] of row) {
    el.append(code === null ? gapEl(w) : keyEl(label, code, w, x))
    x += w
  }
  return el
}

function gapEl(w) {
  const gap = document.createElement('span')
  gap.className = 'key-gap'
  gap.style.setProperty('--w', w)
  return gap
}

function keyEl(label, code, w, x) {
  const key = document.createElement('button')
  key.type = 'button'
  key.tabIndex = -1
  key.className = `key${w >= 1.25 ? ' mod' : ''}${label.length > 2 && w < 1.25 ? ' tight' : ''}`
  key.textContent = label
  key.dataset.code = code
  key.style.setProperty('--w', w)
  key.style.setProperty('--col', Math.round(x + w / 2))
  key.setAttribute('aria-label', `play ${label || 'space'}`)
  keyEls.set(code, [...(keyEls.get(code) ?? []), key])
  drawnCodeSet.add(code)
  return key
}

/** Pointer + board-size listeners, bound once; the keycaps themselves are redrawn by drawKeyboard. */
function bootKeyboard() {
  const board = $('#keyboard')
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
  $('#board-size').replaceChildren(...BOARD_SIZES.map(([size, label, spoken]) => {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.dataset.size = size
    btn.textContent = label
    btn.setAttribute('aria-label', `${spoken} board`)
    btn.addEventListener('click', () => {
      storage.set(BOARD_KEY, size)
      renderBoard()
      renderTricks() // re-mark trick keys on the new caps
      wave('recap')
    })
    return btn
  }))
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
  keyTimes.push(performance.now())
  tour.notify('key')
  mascot.onKey({ target: els[0], name: keyboardProfile()?.name ?? '', word: wordFor(code) })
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
  if (!prefersCalm) $('#mouse').animate([{ transform: 'none' }, { transform: 'scale(0.95, 0.92) translateY(3px)', offset: 0.4 }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })
  mascot.onMouse(el, 'click')
}

function animateScroll(direction) {
  wheelOffset = (wheelOffset + direction * SCROLL_STEP_PX) % 16
  $('#wheel').style.transform = `translateY(${wheelOffset}px)`
  const wheel = $('.mouse-wheel')
  mascot.onMouse(wheel, 'scroll')
}

// ---------- voice bank: keycaps on family plates ----------

const OWN_COLS_WITH_PACKS = 2 // "Yours" widens to two grid columns of wide caps once it holds packs

function profilesForTab() {
  if (ui.tab === 'mouse') return state.mouseProfiles.map((p) => ({ ...p, family: p.custom ? 'custom' : 'mouse' }))
  return state.keyboardProfiles
}

const isOwn = (p) => Boolean(p.custom) || p.family === 'custom'
const familyRank = (family) => (FAMILY_ORDER.includes(family) ? FAMILY_ORDER.indexOf(family) : FAMILY_ORDER.length)

let shopSignature = ''
function renderShop() {
  for (const tab of document.querySelectorAll('.seg [role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.tab === ui.tab))
  $('#kb-n').textContent = state.keyboardProfiles.length
  $('#ms-n').textContent = state.mouseProfiles.length

  const list = profilesForTab()
  const signature = `${ui.tab}|${list.map((p) => p.id + p.name + p.family).join()}`
  if (signature !== shopSignature) {
    shopSignature = signature
    $('#cards').replaceChildren(...bankFor(list))
  }
  const selected = ui.tab === 'mouse' ? state.mouseProfile : state.keyboardProfile
  for (const card of document.querySelectorAll('.card')) card.setAttribute('aria-pressed', String(card.dataset.id === selected))
}

/** Stock voices grouped by family (thocky, clacky, clicky, silly…), plus the "Yours" plate with the import slot. */
function bankFor(list) {
  const own = list.filter(isOwn)
  const stock = list.filter((p) => !isOwn(p))
  const families = [...new Set(stock.map((p) => p.family))].sort((a, b) => familyRank(a) - familyRank(b))
  let i = 0
  const plates = families.map((family) => {
    const voices = stock.filter((p) => p.family === family)
    const plate = plateEl(family, voices.map((p) => cardFor(p, i++)))
    plate.style.setProperty('--span', Math.min(voices.length, 8))
    return plate
  })
  const yours = plateEl('custom', [...own.map((p) => cardFor(p, i++)), importCard(i)], own.length)
  const ownCols = own.length ? OWN_COLS_WITH_PACKS : 1
  yours.classList.add('fam--own')
  yours.classList.toggle('has-packs', own.length > 0)
  $('#cards').style.setProperty('--own-cols', ownCols)
  if (ui.tab !== 'mouse') return [...plates, yours]
  // Mouse: one short row of voices, so "Yours" stands right beside it and the tip sits underneath.
  const used = Math.min(8, stock.length)
  yours.style.gridColumn = `${used + 1} / span ${ownCols}`
  const tip = tipEl()
  tip.style.gridColumn = `1 / span ${Math.max(used, 1)}`
  return [...plates, yours, tip]
}

function plateEl(family, items, count = items.length) {
  const group = document.createElement('div')
  group.className = `fam fam--${family}`
  const wave = family === 'custom' ? null : FAMILIES[family]?.wave
  group.innerHTML = `<div class="fam-label"><span></span>${wave ? `<svg viewBox="0 0 46 16" aria-hidden="true"><path d="${wave}"/></svg>` : ''}<i aria-hidden="true"></i><b></b></div><ul class="plate"></ul>`
  group.querySelector('.fam-label span').textContent = FAMILIES[family]?.title ?? family
  group.querySelector('.fam-label b').textContent = count || '' // an empty "Yours" plate needs no 0
  group.querySelector('.plate').append(...items)
  return group
}

function tipEl() {
  const tip = document.createElement('p')
  tip.className = 'bank-tip'
  tip.textContent = 'Scroll a notched wheel to hear it tick. Side buttons get their own clicks.'
  return tip
}

function cardFor(profile, i) {
  const family = FAMILIES[profile.family] ?? FAMILIES.custom
  const li = document.createElement('li')
  li.style.setProperty('--i', i)
  const card = document.createElement('button')
  card.type = 'button'
  card.className = `card card--${profile.family}`
  card.dataset.id = profile.id
  card.innerHTML = `<span class="face"><span class="card-name"></span><svg class="wv" viewBox="0 0 46 16" aria-hidden="true"><path d="${family.wave}"/></svg></span>`
  card.querySelector('.card-name').textContent = profile.name // names come from native: never innerHTML
  card.title = profile.name // long pack names are clipped on the cap
  card.addEventListener('click', () => pickProfile(profile.id))
  li.append(card)
  if (profile.custom) li.append(removeButton(profile))
  return li
}

const REMOVE_ICON = '<svg aria-hidden="true"><use href="#i-x"/></svg>'
const REMOVE_ARM_MS = 2500

/** Two-step delete so a stray click can't nuke a pack. */
function removeButton(profile) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.className = 'card-remove'
  btn.innerHTML = REMOVE_ICON
  btn.setAttribute('aria-label', `Remove ${profile.name}`)
  btn.addEventListener('click', (e) => {
    e.stopPropagation()
    if (!btn.classList.contains('is-armed')) {
      btn.classList.add('is-armed')
      btn.textContent = 'Sure?'
      btn.setAttribute('aria-label', `Sure? Remove ${profile.name}`)
      setTimeout(() => {
        btn.classList.remove('is-armed')
        btn.innerHTML = REMOVE_ICON
        btn.setAttribute('aria-label', `Remove ${profile.name}`)
      }, REMOVE_ARM_MS)
      return
    }
    send('removePack', { id: profile.id })
  })
  return btn
}

function importCard(i) {
  const li = document.createElement('li')
  li.className = 'import-slot'
  li.style.setProperty('--i', i)
  li.innerHTML = `<button class="import-card" type="button" title="WAV, MP3, M4A or FLAC files, or a Mechvibes pack">
    <svg aria-hidden="true"><use href="#i-plus"/></svg><span>Your own sounds</span><small>Files or a Mechvibes pack</small></button>`
  li.querySelector('button').addEventListener('click', () => send('importPack', { device: ui.tab }))
  return li
}

function pickProfile(id) {
  if (ui.tab === 'mouse') {
    state = { ...state, mouseProfile: id }
    send('setMouseProfile', { value: id })
    renderShop()
    renderMouseName()
    previewMouse()
  } else {
    state = { ...state, keyboardProfile: id }
    send('setKeyboardProfile', { value: id })
    renderShop()
    renderDeskVoice()
    previewKeys()
    tour.notify('voice')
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

// ---------- top strip: status ticket + power ----------

/** [lead, bold, action, class] for the status ticket, most urgent first. */
function statusLine() {
  const front = state.frontApp
  if (!state.permission) return IS_WINDOWS ? ['Not hearing', 'keys', '', 'is-blocked'] : ['Waiting for', 'Input Monitoring', '', 'is-blocked']
  if (state.audioProblem) return ['No sound', 'coming out', '', 'is-blocked']
  if (!state.enabled) return ['Sounds', 'off', '', 'is-off']
  if (front?.muted) return ['Hushed in', front.name, 'Unhush', 'is-hushed']
  if (front) return ['Clacking in', front.name, 'Hush here', '']
  return ['Clacking', 'everywhere', '', '']
}

function renderHeader() {
  const power = $('#power')
  power.setAttribute('aria-pressed', String(state.enabled))
  power.setAttribute('aria-label', state.enabled ? 'All sounds on' : 'All sounds off')
  $('#power-word').textContent = state.enabled ? 'Sounds on' : 'Sounds off'

  const front = state.frontApp
  const [lead, bold, action, cls] = statusLine()
  $('#status').textContent = lead
  $('#here-label').textContent = bold
  $('#here-act').textContent = action
  $('#here-act').hidden = !action
  $('#here').className = `ticket ${cls}`
  $('#here').title = front && state.permission ? `${front.muted ? 'Unhush' : 'Hush'} MechForAll while ${front.name} is in front` : ''

  mascot.setQuiet(
    !state.permission ? mascot.lines.blocked
    : state.audioProblem ? mascot.lines.noAudio
    : !state.enabled ? mascot.lines.off
    : front?.muted ? mascot.lines.quiet.replace('{app}', front.name)
    : null,
  )
  renderDeskPower()
  renderMuteHint()
}

// ---------- the desk wears your voice ----------

let waveFlip = false
/** Left-to-right wave over the keycaps ('recap' = pop up, 'sink' = power down). Alternating names restart it without a reflow. */
function wave(kind) {
  if (prefersCalm) return
  const board = $('#keyboard')
  waveFlip = !waveFlip
  board.classList.remove('recap-a', 'recap-b', 'sink-a', 'sink-b')
  board.classList.add(`${kind}-${waveFlip ? 'a' : 'b'}`)
}

/** "thocky, now playing" under the voice name; says so when the sounds are off. */
function renderVoiceLine() {
  const family = (FAMILIES[keyboardProfile()?.family] ?? FAMILIES.custom).title.toLowerCase()
  $('#voice-family').textContent = `${family}, ${state.enabled ? 'now playing' : 'sounds off'}`
}

let shownVoice = null
function renderDeskVoice() {
  const profile = keyboardProfile()
  const voice = profile?.id ?? ''
  renderVoiceLine()
  if (voice === shownVoice) return
  const board = $('#keyboard')
  board.dataset.voice = voice
  board.dataset.family = profile?.family ?? ''
  const family = FAMILIES[profile?.family] ?? FAMILIES.custom
  $('#voice-name').textContent = profile?.name ?? ''
  $('#voice-wave').setAttribute('d', family.wave)
  if (shownVoice !== null) wave('recap')
  shownVoice = voice
}

function renderMouseName() {
  const name = mouseProfile()?.name ?? ''
  $('#mouse-name').textContent = name.length > MOUSE_NAME_MAX ? `${name.slice(0, MOUSE_NAME_MAX - 1)}…` : name
}

let shownPower = null
function renderDeskPower() {
  if (state.enabled === shownPower) return
  $('#keyboard').classList.toggle('is-off', !state.enabled)
  renderVoiceLine()
  if (shownPower !== null) wave(state.enabled ? 'recap' : 'sink')
  shownPower = state.enabled
}

function renderMuteHint() {
  const hint = $('#mute-hint')
  const hotkey = state.muteHotkey
  hint.hidden = !Number.isInteger(hotkey?.keyCode)
  if (!hint.hidden) hint.textContent = comboText(hotkey.keyCode, hotkey.modifiers)
  $('#hotkey-text').textContent = hint.hidden ? 'Turns every sound on or off' : 'hushes everything'
}

function togglePower() {
  state = { ...state, enabled: !state.enabled }
  send('setEnabled', { value: state.enabled })
  renderHeader()
  if (state.enabled) setTimeout(() => { pressKey(49, true); setTimeout(() => pressKey(49, false), 90) }, 120)
}

function toggleHere() {
  const front = state.frontApp
  if (!state.permission) { mascot.say(mascot.lines.blocked, { force: true }); return }
  if (!front) { mascot.say(mascot.lines.noFront, { force: true }); return }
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
  $('#login-on').addEventListener('change', (e) => {
    state = { ...state, launchAtLogin: e.target.checked }
    send('setLaunchAtLogin', { value: state.launchAtLogin })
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
  $('#mouse-on-word').textContent = state.mouseEnabled ? 'Mouse on' : 'Mouse off'
  $('#mv').disabled = !state.mouseEnabled
  $('#quiet-n').textContent = state.mutedApps.length
  renderQuietSummary()
  const hasLogin = typeof state.launchAtLogin === 'boolean' // native only; the browser demo has no login item
  $('#login-wrap').hidden = !hasLogin
  if (hasLogin) $('#login-on').checked = state.launchAtLogin
}

// ---------- stats ----------

function renderCounts(next) {
  const prev = state
  state = { ...state, ...next }
  for (const [key, id] of [['keyCount', 'key-count'], ['clickCount', 'click-count']]) {
    const el = $(`#${id}`)
    el.textContent = state[key].toLocaleString()
    if (state[key] !== prev[key] && !prefersCalm) el.animate([{ transform: 'translateY(-2px)' }, { transform: 'none' }], { duration: 160 })
  }
}

function tickWpm() {
  const now = performance.now()
  while (keyTimes.length && now - keyTimes[0] >= WPM_WINDOW_MS) keyTimes.shift()
  const wpm = Math.round((keyTimes.length / 5) * (60_000 / WPM_WINDOW_MS))
  $('#wpm').textContent = wpm
  $('#wpm-bar').style.width = `${Math.min(wpm / WPM_FULL_BAR, 1) * 100}%`
}

// ---------- render all ----------

function render() {
  renderBoard() // first: the drawn board decides which keys go to the extra strip
  renderDevices() // then: registers the extra keys tricks/animations look up
  rects.invalidate() // a state push may move things (extra keys strip, sticker): re-measure on the next pop
  renderDeskVoice()
  renderMouseName()
  if (state.frontApp) rememberAppNames([state.frontApp])
  renderHeader()
  renderShop()
  renderTricks()
  renderMixer()
  renderCounts({})
  renderPermission()
  renderAudioProblem()
}

let heard = null
/** Sticker while we can't hear keys; a little party the moment we can. */
function renderPermission() {
  $('#permission').hidden = state.permission
  if (heard === false && state.permission) celebrateHearing()
  if (heard !== true && state.permission) tour.maybeStart() // first run: after we can hear keys
  heard = state.permission
}

/** Speakers missing or busy (Windows): said plainly on the screen, never silent. Permission comes first. */
function renderAudioProblem() {
  const problem = state.permission && typeof state.audioProblem === 'string' ? state.audioProblem.trim() : ''
  $('#audio-problem').hidden = !problem
  if (!problem) return
  const text = problem.replace(/\s+·\s+/g, ', ')
  $('#audio-problem-text').textContent = `${text.charAt(0).toUpperCase()}${text.slice(1)}${/[.!?]$/.test(text) ? '' : '.'}`
}

function celebrateHearing() {
  mascot.hop()
  mascot.say(mascot.lines.heard, { force: true })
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
  apps(list) {
    if (!Array.isArray(list)) return
    rememberAppNames(list)
    renderApps(list)
    renderQuietSummary()
  },
  toast(t) { if (t?.text) toast(t.kind, String(t.text)) },
}

// ---------- boot ----------

const GRILLE = { cols: 40, rows: 17, pitch: 8.6, x0: 4.3, y0: 6.2 }

/** Speaker grille: holes punched in a waveform envelope (decor, drawn once). */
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

function bootDecor() {
  document.documentElement.classList.toggle('win', IS_WINDOWS)
  drawGrille()
  watchStage()
  document.fonts?.ready.then(fitBoard)
}

function bootInput() {
  $('#power').addEventListener('click', togglePower)
  $('#here').addEventListener('click', toggleHere)
  $('#grant').addEventListener('click', () => send('openPermissions'))
  $('#tips').addEventListener('click', () => tour.start())
  $('#restart-input').addEventListener('click', () => { send('restartInput'); mascot.say('trying again…', { force: true }) })
  $('#open-quiet').addEventListener('click', openQuiet)
  $('#open-quiet-tray').addEventListener('click', openQuiet)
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
  const byLabel = new Map(KEY_ROWS.flat().map(([label, code]) => [label, code])) // letters/symbols: same on every size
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
bootKeyboard()
buildMixer()
bootDecor()
bootInput()
bootTricks()
bootDeck()
bootDevices()
render()
setInterval(tickWpm, 500)
send('ready')
