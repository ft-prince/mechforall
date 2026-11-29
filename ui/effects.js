'use strict'
// Comic starburst pops ("CLACK!") that fly off whatever was pressed.

const POP_THROTTLE_MS = 80
const MAX_POPS = 10
const prefersCalm = matchMedia('(prefers-reduced-motion: reduce)').matches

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
  let lastAt = 0

  /**
   * @param {HTMLElement} layer   positioned container for pops
   * @param {Element} target      element the pop flies off
   * @param {string} word
   * @param {{ plain?: boolean, color?: string }} opts
   */
  function burst(layer, target, word, opts = {}) {
    const now = performance.now()
    if (prefersCalm || now - lastAt < POP_THROTTLE_MS || layer.childElementCount >= MAX_POPS) return
    lastAt = now

    const box = layer.getBoundingClientRect()
    const t = target.getBoundingClientRect()
    const pop = document.createElement('span')
    pop.className = opts.plain ? 'pop plain' : 'pop'
    pop.style.left = `${t.left - box.left + t.width / 2}px`
    pop.style.top = `${t.top - box.top + 4}px`
    pop.innerHTML = `<svg viewBox="0 0 74 50" aria-hidden="true"><polygon points="${starburstPoints()}" fill="${opts.color ?? STAR_COLORS[0]}"/></svg><b></b>`
    pop.querySelector('b').textContent = word
    layer.append(pop)

    const tilt = Math.random() * 30 - 15
    const drift = Math.random() * 40 - 20
    pop.animate(
      [
        { transform: `rotate(${tilt}deg) scale(0.2)`, opacity: 0 },
        { transform: `translate(${drift * 0.3}px, -16px) rotate(${tilt}deg) scale(1.15)`, opacity: 1, offset: 0.22 },
        { transform: `translate(${drift * 0.6}px, -24px) rotate(${tilt * 0.6}deg) scale(1)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${drift}px, -40px) rotate(${tilt}deg) scale(0.85)`, opacity: 0 },
      ],
      { duration: 780, easing: 'cubic-bezier(.2,.8,.3,1)' },
    ).onfinish = () => pop.remove()
  }

  return { burst }
})()

const pick = (list) => list[Math.floor(Math.random() * list.length)]
