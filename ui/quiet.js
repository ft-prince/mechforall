'use strict'
// Quiet apps: the tray's "Quiet in Zoom, Valorant" summary and the dialog that picks them.
// Uses globals from app.js (state, send, $, storage) at call time.

const APP_NAMES_KEY = 'mfa.appNames' // bundle id / exe → display name, so the tray can say "Quiet in Zoom"
const QUIET_NAMES_SHOWN = 2
let appNames = null // read from storage on first use (storage lives in app.js, loaded after this file)
const knownNames = () => (appNames ??= readAppNames())

function readAppNames() {
  try {
    const parsed = JSON.parse(storage.get(APP_NAMES_KEY) ?? '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    return {} // corrupt entry: names come back the next time the list loads
  }
}

function rememberAppNames(apps) {
  const fresh = apps.filter((a) => typeof a?.bundleId === 'string' && typeof a?.name === 'string' && knownNames()[a.bundleId] !== a.name)
  if (!fresh.length) return
  appNames = { ...knownNames(), ...Object.fromEntries(fresh.map((a) => [a.bundleId, a.name])) }
  storage.set(APP_NAMES_KEY, JSON.stringify(appNames))
}

/** Known display name, or the exe name on Windows ("zoom.exe" → "Zoom"); null when unknown. */
function appName(id) {
  const known = knownNames()[id]
  if (known) return known
  if (!/\.exe$/i.test(id)) return null
  const base = id.slice(0, -4)
  return base.charAt(0).toUpperCase() + base.slice(1)
}

function renderQuietSummary() {
  const ids = state.mutedApps
  const summary = $('#quiet-summary')
  $('#open-quiet-tray').textContent = ids.length ? 'Edit apps' : 'Add an app'
  if (!ids.length) { summary.textContent = 'No quiet apps yet'; return }
  const names = ids.map(appName)
  const bold = document.createElement('b')
  bold.textContent = names.every(Boolean)
    ? names.slice(0, QUIET_NAMES_SHOWN).join(', ') + (names.length > QUIET_NAMES_SHOWN ? ` +${names.length - QUIET_NAMES_SHOWN}` : '')
    : `${ids.length} app${ids.length === 1 ? '' : 's'}`
  summary.replaceChildren('Quiet in ', bold)
}

function openQuiet() {
  $('#quiet').showModal()
  send('listApps')
}

function renderApps(apps) {
  const list = $('#apps')
  const focusedId = document.activeElement?.closest?.('.app-row')?.dataset.bundleId
  if (!apps.length) {
    list.innerHTML = '<li class="apps-empty">No apps running right now.</li>'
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

