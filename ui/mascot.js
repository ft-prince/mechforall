'use strict'
// Clacky, the keycap mascot: watches your keys, cheers, gets dizzy, falls asleep.

const SLEEP_AFTER_MS = 25_000
const BUBBLE_MIN_GAP_MS = 2200
const BUBBLE_HIDE_AFTER_MS = 4000
const HELLO_MS = 9000
const FAST_KEYS_PER_2S = 17 // 100 wpm ≈ 500 keys/min ≈ 17 keys per 2 s
const ACTIVITY_WINDOW_MS = 2000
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
  noAudio: "I'm clacking but your speakers aren't answering.",
  heard: 'I can hear you! ✦',
  noFront: 'tap me while another app is in front to hush it there',
}

function createMascot(svg, bubble) {
  const body = svg.querySelector('.m-body')
  const eyes = svg.querySelector('.m-eyes')
  const pupils = svg.querySelector('.m-pupils')
  const recent = [] // key/click times inside the activity window, oldest first (pushed + trimmed, never rebuilt)
  let lastEventAt = performance.now()
  let lastLineAt = 0
  let hideTimer = 0
  let quietLine = null
  let guiding = false // the tour owns the bubble: chatter waits

  function say(text, { sticky = false, force = false, ms = BUBBLE_HIDE_AFTER_MS } = {}) {
    const now = performance.now()
    if (guiding || (!force && now - lastLineAt < BUBBLE_MIN_GAP_MS)) return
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
    const m = rects.of(svg)
    const t = rects.of(el)
    const dx = t.left + t.width / 2 - (m.left + m.width / 2)
    const dy = t.top + t.height / 2 - (m.top + m.height * 0.4)
    const len = Math.hypot(dx, dy) || 1
    pupils.style.transform = `translate(${(dx / len) * PUPIL_REACH}px, ${(dy / len) * PUPIL_REACH}px)`
  }

  function activity() {
    const now = performance.now()
    lastEventAt = now
    recent.push(now)
    while (now - recent[0] >= ACTIVITY_WINDOW_MS) recent.shift()
    return recent.length
  }

  /** A happy little jump (permission granted, new device…). */
  function hop() {
    if (prefersCalm) return
    body.animate(
      [{ transform: 'none' }, { transform: 'translateY(-16px) scale(1.04, 0.96)', offset: 0.4 }, { transform: 'scale(1.08, 0.9)', offset: 0.75 }, { transform: 'none' }],
      { duration: 560, easing: 'cubic-bezier(.3,1.5,.5,1)' },
    )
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
    if (guiding) return // the face changes; the tour keeps its line
    if (line) { setMood(null); say(line, { sticky: true, force: true }) } else bubble.classList.add('is-hidden')
  }

  /** Tour line + its controls (next / skip) in the bubble, until release(). */
  function guide(text, controls) {
    guiding = true
    clearTimeout(hideTimer)
    bubble.replaceChildren(text, controls)
    bubble.classList.add('is-guiding')
    bubble.classList.remove('is-hidden')
    hop()
  }

  function release() {
    guiding = false
    bubble.classList.remove('is-guiding')
    bubble.classList.add('is-hidden')
    if (quietLine) say(quietLine, { sticky: true, force: true })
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
  return { onKey, onMouse, setQuiet, say, hop, guide, release, lines: LINES }
}
