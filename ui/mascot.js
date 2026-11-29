'use strict'
// Clacky, the keycap mascot: watches your keys, cheers, gets dizzy, falls asleep.

const SLEEP_AFTER_MS = 25_000
const BUBBLE_MIN_GAP_MS = 2200
const BUBBLE_HIDE_AFTER_MS = 4000
const HELLO_MS = 9000
const FAST_KEYS_PER_2S = 14
const BUSY_KEYS_PER_2S = 4
const PUPIL_REACH = 3.2

const LINES = {
  hello: "hi! I'm Clacky. type anything, anywhere.",
  busy: ['ooh, {name}!', 'nice rhythm', 'keep going~', 'that sounds tasty', '{word}!'],
  fast: ['WHOA. speedy!', 'my ears!!', '100 wpm club?', 'slow down, legend'],
  click: ['click click', 'mouse too? fancy', 'nice aim'],
  scroll: ['wheee', 'tick tick tick', 'scrolly!'],
  off: "shh… I'm on mute",
  quiet: 'shh… quiet in {app}',
  blocked: "I can't hear you yet!",
}

function createMascot(svg, bubble) {
  const body = svg.querySelector('.m-body')
  const eyes = svg.querySelector('.m-eyes')
  const pupils = svg.querySelector('.m-pupils')
  let recent = []
  let lastEventAt = performance.now()
  let lastLineAt = 0
  let hideTimer = 0
  let quietLine = null

  function say(text, { sticky = false, force = false, ms = BUBBLE_HIDE_AFTER_MS } = {}) {
    const now = performance.now()
    if (!force && now - lastLineAt < BUBBLE_MIN_GAP_MS) return
    lastLineAt = now
    bubble.textContent = text
    bubble.classList.remove('is-hidden')
    clearTimeout(hideTimer)
    if (!sticky) hideTimer = setTimeout(() => bubble.classList.add('is-hidden'), ms)
  }

  function setMood(mood) {
    svg.classList.remove('is-happy', 'is-dizzy', 'is-sleep')
    if (mood) svg.classList.add(`is-${mood}`)
  }

  function squash(amount = 1) {
    if (prefersCalm) return
    body.animate(
      [{ transform: 'none' }, { transform: `scale(${1 + 0.08 * amount}, ${1 - 0.14 * amount})` }, { transform: 'none' }],
      { duration: 160, easing: 'ease-out' },
    )
  }

  function lookAt(el) {
    if (!el) return
    const m = svg.getBoundingClientRect()
    const t = el.getBoundingClientRect()
    const dx = t.left + t.width / 2 - (m.left + m.width / 2)
    const dy = t.top + t.height / 2 - (m.top + m.height * 0.4)
    const len = Math.hypot(dx, dy) || 1
    pupils.style.transform = `translate(${(dx / len) * PUPIL_REACH}px, ${(dy / len) * PUPIL_REACH}px)`
  }

  function activity() {
    const now = performance.now()
    lastEventAt = now
    recent = [...recent.filter((t) => now - t < 2000), now]
    return recent.length
  }

  /** @param {{ target?: Element, name: string, word: string }} info */
  function onKey({ target, name, word }) {
    lookAt(target)
    squash(0.7)
    if (quietLine) return
    const rate = activity()
    if (rate >= FAST_KEYS_PER_2S) {
      setMood('dizzy')
      say(pick(LINES.fast))
    } else if (rate >= BUSY_KEYS_PER_2S) {
      setMood('happy')
      say(pick(LINES.busy).replace('{name}', name.toLowerCase()).replace('{word}', word.toLowerCase()))
    } else {
      setMood(null)
    }
  }

  function onMouse(target, kind) {
    lookAt(target)
    squash(kind === 'scroll' ? 0.3 : 1)
    activity()
    if (!quietLine) { setMood('happy'); say(pick(LINES[kind])) }
  }

  /** Persistent reason to be quiet (muted, hushed app, no permission), or null. */
  function setQuiet(line) {
    if (line === quietLine) return
    quietLine = line
    svg.classList.toggle('is-quiet', Boolean(line))
    if (line) { setMood(null); say(line, { sticky: true, force: true }) } else bubble.classList.add('is-hidden')
  }

  function blinkLoop() {
    if (!prefersCalm && !svg.classList.contains('is-sleep')) {
      eyes.animate([{ transform: 'none' }, { transform: 'scaleY(0.1)' }, { transform: 'none' }], { duration: 160 })
    }
    setTimeout(blinkLoop, 2500 + Math.random() * 3500)
  }

  function idleLoop() {
    const idle = performance.now() - lastEventAt
    if (idle > SLEEP_AFTER_MS && !quietLine) setMood('sleep')
    else if (idle > 1500 && !svg.classList.contains('is-sleep')) { setMood(null); pupils.style.transform = '' }
    setTimeout(idleLoop, 700)
  }

  say(LINES.hello, { force: true, ms: HELLO_MS })
  blinkLoop()
  idleLoop()
  return { onKey, onMouse, setQuiet, say, lines: LINES }
}
