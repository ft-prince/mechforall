'use strict'
// Shared effects: a tiny rect cache so a key press never has to measure the page (every getBoundingClientRect
// after a DOM write forces a synchronous layout), plus toasts and the combo counter.

const calmQuery = matchMedia('(prefers-reduced-motion: reduce)')
let prefersCalm = calmQuery.matches
calmQuery.addEventListener('change', (e) => { prefersCalm = e.matches }) // flipping the OS setting applies right away

// ---------- rect cache ----------

/** Element → its viewport rect, measured at most once until something moves (resize, zoom, new keys, fonts). */
const rects = (() => {
  let cache = new WeakMap()
  const of = (el) => {
    let r = cache.get(el)
    if (!r) { r = el.getBoundingClientRect(); cache.set(el, r) }
    return r
  }
  const invalidate = () => { cache = new WeakMap() }
  addEventListener('resize', invalidate)
  document.fonts?.ready.then(invalidate)
  return { of, invalidate }
})()

const pick = (list) => list[Math.floor(Math.random() * list.length)]

// ---------- toast ----------

const TOAST_MS = 3200
let toastTimer = 0
function toast(kind, text) {
  const el = document.querySelector('#toast')
  el.textContent = text
  el.className = `toast is-on is-${kind === 'error' ? 'error' : 'ok'}`
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('is-on'), TOAST_MS)
}

// ---------- game feel: combo counter + tiny shake ----------

const COMBO_GAP_MS = 450   // keep pressing within this to grow the combo
const COMBO_SHOW_AT = 8
const SHAKE_PX = 1.5

const combo = (() => {
  let count = 0
  let lastAt = 0
  let endTimer = 0

  function hit() {
    const el = document.querySelector('#combo')
    const now = performance.now()
    count = now - lastAt < COMBO_GAP_MS ? count + 1 : 1
    lastAt = now
    clearTimeout(endTimer)
    endTimer = setTimeout(() => el.classList.remove('is-on'), COMBO_GAP_MS + 250)
    if (count < COMBO_SHOW_AT || prefersCalm) return
    el.innerHTML = `${count}<small>${count >= 40 ? 'unstoppable' : count >= 20 ? 'on fire' : 'in a row'}</small>`
    el.classList.add('is-on')
    el.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'forwards' })
  }
  return { hit }
})()

function shake(el) {
  if (prefersCalm) return
  el.animate(
    [{ translate: '0 0' }, { translate: `${SHAKE_PX}px -${SHAKE_PX}px` }, { translate: `-${SHAKE_PX}px ${SHAKE_PX}px` }, { translate: '0 0' }],
    { duration: 140 },
  )
}
