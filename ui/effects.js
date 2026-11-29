'use strict'
// Comic starburst pops ("CLACK!") that fly off whatever was pressed, plus a tiny rect cache so a key press never
// has to measure the page (every getBoundingClientRect after a DOM write forces a synchronous layout).

const POP_THROTTLE_MS = 80
const POP_POOL_SIZE = 10
const BURST_SHAPES = 6 // pre-drawn wobbly bursts, picked at random, instead of a fresh polygon per key
const POP_MS = 780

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

/** Wobbly 12-point burst, so no two pops look stamped from the same mould. */
function starburstPoints() {
  const points = []
  for (let i = 0; i < 24; i++) {
    const angle = (i / 24) * Math.PI * 2
    const outer = i % 2 === 0
    const jitter = 0.85 + Math.random() * 0.3
    const rx = (outer ? 38 : 25) * jitter
    const ry = (outer ? 26 : 16) * jitter
    points.push(`${(37 + Math.cos(angle) * rx).toFixed(1)},${(25 + Math.sin(angle) * ry).toFixed(1)}`)
  }
  return points.join(' ')
}

const pops = (() => {
  const shapes = Array.from({ length: BURST_SHAPES }, starburstPoints)
  const pool = []
  let lastAt = 0

  /** Lazily builds the pool inside `layer`; a pop element is reused once its animation ends. */
  function freePop(layer) {
    if (!pool.length) {
      for (let i = 0; i < POP_POOL_SIZE; i++) {
        const el = document.createElement('span')
        el.className = 'pop'
        el.hidden = true
        el.innerHTML = '<svg viewBox="0 0 74 50" aria-hidden="true"><polygon/></svg><b></b>'
        layer.append(el)
        pool.push({ el, poly: el.querySelector('polygon'), word: el.querySelector('b'), busy: false })
      }
    }
    return pool.find((p) => !p.busy)
  }

  /**
   * @param {HTMLElement} layer   positioned container for pops
   * @param {Element} target      element the pop flies off
   * @param {string} word
   * @param {{ plain?: boolean, color?: string, scale?: number }} opts  scale follows the volume
   */
  function burst(layer, target, word, opts = {}) {
    const now = performance.now()
    if (prefersCalm || now - lastAt < POP_THROTTLE_MS) return
    const pop = freePop(layer)
    if (!pop) return
    lastAt = now
    pop.busy = true

    const box = rects.of(layer)
    const t = rects.of(target)
    const { el } = pop
    el.className = opts.plain ? 'pop plain' : 'pop'
    el.style.left = `${t.left - box.left + t.width / 2}px`
    el.style.top = `${t.top - box.top + 4}px`
    pop.poly.setAttribute('points', pick(shapes))
    pop.poly.setAttribute('fill', opts.color ?? STAR_COLORS[0])
    pop.word.textContent = word
    el.hidden = false

    const k = opts.scale ?? 1
    const tilt = Math.random() * 30 - 15
    const drift = Math.random() * 40 - 20
    el.animate(
      [
        { transform: `rotate(${tilt}deg) scale(${0.2 * k})`, opacity: 0 },
        { transform: `translate(${drift * 0.3}px, -16px) rotate(${tilt}deg) scale(${1.15 * k})`, opacity: 1, offset: 0.22 },
        { transform: `translate(${drift * 0.6}px, -24px) rotate(${tilt * 0.6}deg) scale(${k})`, opacity: 1, offset: 0.6 },
        { transform: `translate(${drift}px, -40px) rotate(${tilt}deg) scale(${0.85 * k})`, opacity: 0 },
      ],
      { duration: POP_MS, easing: 'cubic-bezier(.2,.8,.3,1)' },
    ).onfinish = () => { el.hidden = true; pop.busy = false }
  }

  return { burst }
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
    el.innerHTML = `x${count}<small>${count >= 40 ? 'unstoppable' : count >= 20 ? 'on fire' : 'combo'}</small>`
    el.classList.add('is-on')
    el.animate([{ transform: 'scale(1.35) rotate(-6deg)' }, { transform: 'scale(1) rotate(-3deg)' }], { duration: 180, easing: 'ease-out', fill: 'forwards' })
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
