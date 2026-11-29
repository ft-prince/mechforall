// Small "director" API for the walkthrough: moves a real Playwright mouse along eased paths, types like a
// person, and logs everything Remotion needs (cursor path, clicks, camera cues, beats) with wall-clock times.

const MOVE_FRAME_MS = 16
const VO_LEAD_S = 0.25 // VO starts this long after its beat begins
const VO_TAIL_S = 0.35 // breathing room after a line before the next beat may start

const easeInOut = (p) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Deterministic jitter so re-captures type with the same rhythm. */
function seeded(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createDirector(page, { voDurations, viewport }) {
  const events = []
  const rand = seeded(7)
  let cursor = { x: viewport.width * 0.62, y: viewport.height * 0.55 }
  let beatStart = 0
  let currentBeat = null
  const now = () => Date.now() / 1000
  const log = (e) => events.push({ t: now(), ...e })

  async function rectOf(selector) {
    const box = await page.locator(selector).first().boundingBox()
    if (!box) throw new Error(`not visible: ${selector}`)
    return { x: box.x, y: box.y, w: box.width, h: box.height }
  }

  async function pointOf(target) {
    if (typeof target !== 'string') return target
    const r = await rectOf(target)
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 }
  }

  /** Eased glide to a selector or point. Logged as one segment; Remotion redraws it with the same easing. */
  async function moveTo(target, ms = 650, { dx = 0, dy = 0 } = {}) {
    const p = await pointOf(target)
    const to = { x: p.x + dx, y: p.y + dy }
    const from = cursor
    const t0 = now()
    const steps = Math.max(2, Math.round(ms / MOVE_FRAME_MS))
    for (let i = 1; i <= steps; i++) {
      const e = easeInOut(i / steps)
      await page.mouse.move(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e)
      const wait = t0 * 1000 + (ms * i) / steps - Date.now()
      if (wait > 0) await sleep(wait)
    }
    events.push({ t: t0, type: 'move', t1: t0 + ms / 1000, from, to })
    cursor = to
  }

  async function click(target, { moveMs = 650, holdMs = 90, after = 250, dx = 0, dy = 0 } = {}) {
    if (target) await moveTo(target, moveMs, { dx, dy })
    log({ type: 'down', x: cursor.x, y: cursor.y })
    await page.mouse.down()
    await sleep(holdMs)
    await page.mouse.up()
    log({ type: 'up', x: cursor.x, y: cursor.y })
    await sleep(after)
  }

  /** Press, glide, release: for sliders. */
  async function drag(fromTarget, to, { moveMs = 550, dragMs = 900 } = {}) {
    await moveTo(fromTarget, moveMs)
    log({ type: 'down', x: cursor.x, y: cursor.y, drag: true })
    await page.mouse.down()
    await sleep(80)
    await moveTo(to, dragMs)
    await page.mouse.up()
    log({ type: 'up', x: cursor.x, y: cursor.y })
  }

  async function wheel(ticks, { gapMs = 85, dir = 1 } = {}) {
    for (let i = 0; i < ticks; i++) {
      log({ type: 'wheel', dir, x: cursor.x, y: cursor.y })
      await page.mouse.wheel(0, 100 * dir)
      await sleep(gapMs)
    }
  }

  /** Human-ish typing: uneven gaps, short holds, a little extra pause after spaces. */
  async function type(text, { cps = 8, hold = [45, 75] } = {}) {
    for (const ch of text) {
      const key = ch === ' ' ? 'Space' : ch === '\n' ? 'Enter' : ch
      await page.keyboard.down(key)
      await sleep(hold[0] + rand() * (hold[1] - hold[0]))
      await page.keyboard.up(key)
      const gap = 1000 / cps
      await sleep(gap * (0.55 + rand() * 0.7) + (ch === ' ' ? gap * 0.4 : 0))
    }
  }

  async function chord(mods, key) {
    log({ type: 'chord', keys: [...mods, key] })
    for (const m of mods) { await page.keyboard.down(m); await sleep(60) }
    await page.keyboard.down(key)
    await sleep(110)
    await page.keyboard.up(key)
    for (const m of [...mods].reverse()) { await sleep(40); await page.keyboard.up(m) }
  }

  /**
   * Camera cue. `frame` = selector or rect to fit; `follow` lets the camera drift toward the cursor.
   * `zoom` overrides the fitted scale (1 = whole window). `pad` adds breathing room around the rect.
   */
  async function camera(frame, { zoom, follow = false, pad = 40, maxZoom } = {}) {
    if (frame === 'full') { log({ type: 'cam', full: true }); return }
    const r = typeof frame === 'string' ? await rectOf(frame) : frame
    log({ type: 'cam', rect: { x: r.x - pad, y: r.y - pad, w: r.w + pad * 2, h: r.h + pad * 2 }, zoom, follow, maxZoom })
  }

  async function caption(lines, opts = {}) { log({ type: 'caption', lines, ...opts }) }

  function beat(id) {
    if (!(id in voDurations)) throw new Error(`no VO for beat ${id}`)
    currentBeat = id
    beatStart = now()
    log({ type: 'beat', id, vo: VO_LEAD_S })
  }

  /** Seconds since the current beat started. */
  const elapsed = () => now() - beatStart

  /** Wait until the current beat's line has been spoken (+ tail), or at least `minS` into the beat. */
  async function finishBeat(minS = 0) {
    const need = Math.max(minS, VO_LEAD_S + voDurations[currentBeat] + VO_TAIL_S)
    const wait = (beatStart + need - now()) * 1000
    if (wait > 0) await sleep(wait)
  }

  /** Wait until the line of the current beat has just finished (for punchlines that land after the VO). */
  async function afterLine(extraS = 0) {
    const wait = (beatStart + VO_LEAD_S + voDurations[currentBeat] + extraS - now()) * 1000
    if (wait > 0) await sleep(wait)
  }

  return {
    page, events, log, rectOf, moveTo, click, drag, wheel, type, chord, camera, caption, beat, finishBeat, afterLine, elapsed,
    sleep, get cursor() { return cursor },
  }
}
