'use strict'
// Meme deck: shortcut → your sound + a card sliding in at the screen's right edge (native draws the real one).
// Uses globals from app.js / tricks.js (state, ui, send, $, keyLabel, MOD_SYMBOLS, COMBO_JOIN) at call time.

const CAPTION_MAX = 60
const MINI_CARD_MS = 2200
let draft = null // moment being edited, or null

const comboKeys = (m) => [
  ...Object.keys(MOD_SYMBOLS).filter((k) => m.modifiers?.includes(k)).map((k) => MOD_SYMBOLS[k]),
  Number.isInteger(m.keyCode) && m.keyCode >= 0 ? keyLabel(m.keyCode) : '?',
]

function keycapsEl(m) {
  const span = document.createElement('span')
  span.className = 'keycaps'
  comboKeys(m).forEach((k, i) => {
    if (i > 0 && COMBO_JOIN) span.append(COMBO_JOIN)
    const cap = document.createElement('kbd')
    cap.textContent = k
    span.append(cap)
  })
  return span
}

function renderDeck() {
  if (ui.mode !== 'deck') return
  if (draft && document.activeElement?.classList.contains('ed-caption')) return // don't steal focus mid-typing
  $('#deck-on').checked = state.deckEnabled
  const list = $('#moments')
  const rows = state.moments.map((m) => (draft?.id === m.id ? editorEl() : momentEl(m)))
  if (draft && !draft.id) rows.unshift(editorEl())
  if (!rows.length) rows.push(emptyMomentsEl())
  list.replaceChildren(...rows)
  $('#add-moment').hidden = Boolean(draft)
}

function emptyMomentsEl() {
  const li = document.createElement('li')
  li.className = 'moments-empty'
  li.textContent = 'No moments yet. Add one with New moment.'
  return li
}

function momentEl(m) {
  const li = document.createElement('li')
  li.className = `moment${m.enabled ? '' : ' is-off'}`
  li.innerHTML = `
    <div class="moment-thumb"></div>
    <div class="moment-text"><b class="moment-caption"></b><span class="moment-sound"></span></div>
    <div class="moment-actions">
      <button type="button" class="mini-btn icon-btn" data-act="test"><svg aria-hidden="true"><use href="#i-play"/></svg></button>
      <button type="button" class="mini-btn" data-act="edit">Edit</button>
      <label class="switch"><input type="checkbox" role="switch"><i aria-hidden="true"></i></label>
    </div>`
  li.querySelector('.moment-text').prepend(keycapsEl(m))
  li.querySelector('.moment-caption').textContent = m.caption
  li.querySelector('.moment-sound').textContent = m.soundName || 'Built-in ta-da'
  li.querySelector('[data-act="test"]').setAttribute('aria-label', `Test ${m.caption}`)
  li.querySelector('.moment-thumb').replaceChildren(thumbEl(m.imagePreview, m.caption))
  const toggle = li.querySelector('input')
  toggle.checked = m.enabled
  toggle.setAttribute('aria-label', `${m.caption} on`)
  toggle.addEventListener('change', () => {
    state = { ...state, moments: state.moments.map((x) => (x.id === m.id ? { ...x, enabled: toggle.checked } : x)) }
    send('setMomentEnabled', { id: m.id, value: toggle.checked })
    li.classList.toggle('is-off', !toggle.checked)
  })
  li.querySelector('[data-act="test"]').addEventListener('click', () => { send('testMoment', { id: m.id }); if (!isApp) window.mech.momentFired(m.id) })
  li.querySelector('[data-act="edit"]').addEventListener('click', () => { draft = { ...m }; renderDeck() })
  return li
}

function thumbEl(preview, caption) {
  if (preview?.startsWith('data:image/')) {
    const img = document.createElement('img')
    img.src = preview
    img.alt = ''
    return img
  }
  const sticker = document.createElement('span')
  sticker.className = 'thumb-sticker'
  sticker.textContent = (caption || '?').split(' ')[0]
  return sticker
}

function editorEl() {
  const li = document.createElement('li')
  li.className = 'moment-editor'
  li.innerHTML = `
    <div class="ed-row"><span class="ed-label">Shortcut</span><button type="button" class="ed-record"></button></div>
    <div class="ed-row"><label class="ed-label" for="ed-caption">Caption</label><input type="text" class="ed-caption" id="ed-caption" maxlength="${CAPTION_MAX}" placeholder="copied!"></div>
    <div class="ed-row"><span class="ed-label">Sound</span><button type="button" class="mini-btn ed-sound"></button><button type="button" class="mini-btn icon-btn ed-clear-sound" aria-label="Use built-in sound"><svg aria-hidden="true"><use href="#i-x"/></svg></button></div>
    <div class="ed-row"><span class="ed-label">Card</span><span class="ed-thumb"></span><button type="button" class="mini-btn ed-image">Pick image or GIF</button><button type="button" class="mini-btn icon-btn ed-clear-image" aria-label="No image"><svg aria-hidden="true"><use href="#i-x"/></svg></button></div>
    <div class="ed-actions">
      ${draft.id ? '<button type="button" class="mini-btn ed-delete">Delete</button>' : ''}
      <button type="button" class="mini-btn ed-cancel">Cancel</button>
      <button type="button" class="btn btn-ink ed-save">Save</button>
    </div>`
  const record = li.querySelector('.ed-record')
  if (ui.recordingMoment) record.textContent = 'Press it now…'
  else if (Number.isInteger(draft.keyCode)) record.replaceChildren(keycapsEl(draft))
  else record.textContent = 'Click, then press the keys'
  record.classList.toggle('is-recording', Boolean(ui.recordingMoment))
  record.addEventListener('click', () => {
    ui = { ...ui, recordingMoment: true }
    send('recordShortcut')
    renderDeck()
    if (!isApp) setTimeout(() => window.mech.recorded({ keyCode: 8, modifiers: ['cmd'] }), 700) // browser demo
  })

  const caption = li.querySelector('.ed-caption')
  caption.value = draft.caption ?? ''
  caption.addEventListener('input', () => { draft = { ...draft, caption: caption.value.slice(0, CAPTION_MAX) } })

  li.querySelector('.ed-sound').textContent = draft.soundName || 'Pick a sound'
  li.querySelector('.ed-thumb').replaceChildren(thumbEl(draft.imagePreview, draft.caption))
  li.querySelector('.ed-sound').addEventListener('click', () => send('pickMomentFile', { kind: 'sound' }))
  li.querySelector('.ed-image').addEventListener('click', () => send('pickMomentFile', { kind: 'image' }))
  li.querySelector('.ed-clear-sound').addEventListener('click', () => { draft = { ...draft, soundPath: '', soundName: '' }; renderDeck() })
  li.querySelector('.ed-clear-image').addEventListener('click', () => { draft = { ...draft, imagePath: '', imageName: '', imagePreview: '' }; renderDeck() })
  li.querySelector('.ed-cancel').addEventListener('click', closeEditor)
  li.querySelector('.ed-save').addEventListener('click', saveDraft)
  li.querySelector('.ed-delete')?.addEventListener('click', () => {
    send('removeMoment', { id: draft.id })
    state = { ...state, moments: state.moments.filter((m) => m.id !== draft.id) }
    closeEditor()
  })
  return li
}

function closeEditor() {
  stopRecording()
  draft = null
  renderDeck()
}

function saveDraft() {
  const caption = (draft.caption ?? '').trim()
  if (!Number.isInteger(draft.keyCode) || draft.keyCode < 0) { toast('error', 'Record a shortcut first'); return }
  if (!caption) { toast('error', 'Give it a caption'); return }
  const moment = { keyCode: draft.keyCode, modifiers: draft.modifiers ?? [], caption, enabled: draft.enabled ?? true }
  if (draft.id) moment.id = draft.id
  if ('soundPath' in draft) moment.soundPath = draft.soundPath // absent = keep, "" = built-in
  if ('imagePath' in draft) moment.imagePath = draft.imagePath
  send('saveMoment', { moment })
  const shown = { ...draft, ...moment, id: draft.id ?? `local-${Date.now()}` }
  state = { ...state, moments: draft.id ? state.moments.map((m) => (m.id === draft.id ? shown : m)) : [...state.moments, shown] }
  draft = null
  renderDeck()
  window.mech.momentFired(shown.id)
}

/** In-window echo of the real deck card, so you can see what fires. */
function flyMiniCard(m) {
  const deck = $('#mini-deck')
  const card = document.createElement('div')
  card.className = 'mini-card'
  if (m.imagePreview?.startsWith('data:image/')) card.append(thumbEl(m.imagePreview, m.caption))
  const cap = document.createElement('b')
  cap.textContent = m.caption
  card.append(cap)
  deck.prepend(card)
  while (deck.childElementCount > 3) deck.lastElementChild.remove()
  const tilt = Math.random() * 8 - 4
  card.animate(
    [
      { transform: `translateX(140%) rotate(${tilt + 12}deg)` },
      { transform: `translateX(-6%) rotate(${tilt - 2}deg)`, offset: 0.7 },
      { transform: `translateX(0) rotate(${tilt}deg)` },
    ],
    { duration: prefersCalm ? 1 : 520, easing: 'cubic-bezier(.2,.9,.3,1.2)', fill: 'forwards' },
  )
  setTimeout(() => {
    card.animate([{ transform: `rotate(${tilt}deg)`, opacity: 1 }, { transform: `translateX(140%) rotate(${tilt + 16}deg)`, opacity: 0 }],
      { duration: prefersCalm ? 1 : 380, easing: 'cubic-bezier(.6,0,.8,.4)', fill: 'forwards' }).onfinish = () => card.remove()
  }, MINI_CARD_MS)
}

function bootDeck() {
  $('#deck-on').addEventListener('change', (e) => {
    state = { ...state, deckEnabled: e.target.checked }
    send('setDeckEnabled', { value: state.deckEnabled })
  })
  $('#add-moment').addEventListener('click', () => { draft = { keyCode: null, modifiers: [], caption: '', enabled: true }; renderDeck() })

  const trickRecorded = window.mech.recorded
  Object.assign(window.mech, {
    recorded(rec) {
      if (!ui.recordingMoment) { trickRecorded(rec); return }
      ui = { ...ui, recordingMoment: false }
      if (!rec || rec.keyCode < 0) toast('error', 'Turn on Accessibility to record shortcuts')
      else if (draft) draft = { ...draft, keyCode: rec.keyCode, modifiers: rec.modifiers ?? [] }
      renderDeck()
    },
    pickedMomentFile(file) {
      if (!draft || !file?.path) return
      draft = file.kind === 'image'
        ? { ...draft, imagePath: file.path, imageName: file.name, imagePreview: file.preview }
        : { ...draft, soundPath: file.path, soundName: file.name }
      renderDeck()
    },
    momentFired(id) {
      const m = state.moments.find((x) => x.id === id)
      if (m) flyMiniCard(m)
      tour.notify('deck')
    },
  })
}
