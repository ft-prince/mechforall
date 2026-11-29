// The scripted walkthrough, one block per story beat (see story/story.mjs for the matching VO lines).
import { MEMES } from '../story/story.mjs'

const FAKE_APPS = [
  { bundleId: 'us.zoom.xos', name: 'zoom.us', muted: false },
  { bundleId: 'com.tinyspeck.slackmacgap', name: 'Slack', muted: false },
  { bundleId: 'com.microsoft.VSCode', name: 'Visual Studio Code', muted: false },
  { bundleId: 'com.figma.Desktop', name: 'Figma', muted: false },
  { bundleId: 'com.spotify.client', name: 'Spotify', muted: false },
]

const clipSeconds = (id) => {
  const m = MEMES.find((x) => x.id === id)
  return m.clip.end - m.clip.start
}

/** Slider thumb centre for a value (range inputs keep the thumb inside the track). */
async function sliderPoint(d, selector, fraction, thumbPx = 22) {
  const r = await d.rectOf(selector)
  return { x: r.x + thumbPx / 2 + fraction * (r.w - thumbPx), y: r.y + r.h / 2 }
}

async function typing(d) {
  d.beat('type')
  await d.camera('full')
  await d.sleep(600)
  await d.camera('#keyboard', { pad: 26 })
  await d.sleep(650)
  await d.type('hello thock', { cps: 7 })
  await d.sleep(300)
  await d.type(' any keyboard works', { cps: 9 })
  await d.camera('.left', { pad: 8 })
  await d.type(' ok', { cps: 8 })
  await d.finishBeat()
}

async function soundShop(d) {
  d.beat('shop')
  await d.camera('.shop-wrap', { zoom: 1.5, follow: true })
  await d.click('#chips .chip:text-is("clicky")', { moveMs: 800 })
  await d.click('.card[data-id="typewriter"]', { after: 900 }) // preview ends on return: ding!
  await d.click('#chips .chip:text-is("silly")')
  await d.click('.card[data-id="bubble"]', { after: 700 })
  await d.click('.card[data-id="xylophone"]', { after: 600 })
  await d.finishBeat()
}

async function mouse(d) {
  d.beat('mouse')
  await d.click('.seg [data-tab="mouse"]', { after: 350 })
  await d.click('.card[data-id="gamer"]', { after: 300 })
  await d.camera('#mouse', { zoom: 2.3 })
  await d.moveTo('#mouse', 750, { dx: 140, dy: 40 })
  await d.wheel(7, { gapMs: 95 })
  await d.click(null, { after: 160 })
  await d.click(null, { after: 160 })
  await d.finishBeat()
}

async function mixer(d) {
  d.beat('mixer')
  await d.camera('.mixer', { follow: true, zoom: 1.75 })
  // newer UI tucks pitch wobble + room into a "fine-tune ▾" drawer
  if (await d.page.locator('#fine-toggle').isVisible().catch(() => false) && !(await d.page.locator('#rm').isVisible())) {
    await d.click('#fine-toggle', { after: 450 })
  }
  await d.drag(await sliderPoint(d, '#rm', 0.25), await sliderPoint(d, '#rm', 0.72), { moveMs: 750 })
  await d.sleep(250)
  await d.drag(await sliderPoint(d, '#pw', 0.2), await sliderPoint(d, '#pw', 0.62))
  await d.sleep(200)
  await d.camera('.shop-wrap', { zoom: 1.5, follow: true })
  await d.click('.seg [data-tab="keyboard"]', { after: 200 })
  await d.moveTo('#cards', 600, { dy: 80 })
  await d.wheel(9, { gapMs: 70 })
  await d.moveTo('.import-card', 550)
  await d.finishBeat()
}

async function tricks(d) {
  d.beat('tricks')
  await d.camera('full')
  await d.click('.folder-tabs [data-mode="tricks"]', { moveMs: 750, after: 600 })
  await d.camera({ x: 380, y: 200, w: 900, h: 560 }, { follow: true, zoom: 1.3 })
  await d.click('.mouse-wheel', { moveMs: 800, after: 900 }) // the app flies its own camera to the mouse
  await d.click('#slots .slot:nth-child(2) .slot-main', { after: 450 })
  await d.click('#picker .pill:text-is("Mission Control")', { after: 800 })
  await d.click('#slots .slot:nth-child(2) .slot-test', { after: 300 })
  await d.finishBeat()
}

async function memeDeck(d) {
  const { page } = d
  d.beat('deck')
  await d.camera('full')
  await d.click('.folder-tabs [data-mode="deck"]', { moveMs: 700, after: 350 })
  await d.camera('#deck-pane', { zoom: 1.7 })
  await d.moveTo('#moments .moment:nth-child(1) .moment-thumb', 700)
  await d.afterLine(0.05)
  await d.camera('full')
  await d.sleep(250)
  await fireMoment(d, page, 'c', 'm-copy')
  await d.sleep(clipSeconds('m-copy') * 1000 + 150)

  d.beat('paste')
  await d.afterLine(0.05)
  await fireMoment(d, page, 'v', 'm-paste')
  await d.sleep(clipSeconds('m-paste') * 1000 + 250)
}

async function fireMoment(d, page, key, id) {
  await d.chord(['Meta'], key)
  d.log({ type: 'moment', id })
  await page.evaluate((momentId) => window.mech.momentFired(momentId), id)
}

async function statsAndQuiet(d) {
  const { page } = d
  d.beat('stats')
  await d.camera('.left', { pad: 8 })
  await d.type('asdf jkl qwerty uiop zxcv', { cps: 15, hold: [35, 55] })
  await d.click('#open-quiet', { moveMs: 700, after: 150 })
  await page.evaluate((apps) => window.mech.apps(apps), FAKE_APPS)
  await d.camera('#quiet', { pad: 30, maxZoom: 1.8 })
  await d.click('#apps .app-row:has-text("zoom.us") .switch', { moveMs: 700, after: 500 })
  await d.click('#quiet form button', { after: 200 })
  await page.evaluate(() => window.mech.state({ frontApp: { bundleId: 'us.zoom.xos', name: 'zoom.us', muted: true } }))
  await d.camera({ x: 560, y: 30, w: 720, h: 190 }, { zoom: 1.9 })
  await d.moveTo({ x: 1000, y: 300 }, 600)
  await d.sleep(1600) // let the hushed ticket + Clacky's "shh" read
  await d.finishBeat()
  await d.camera('full')
  await d.sleep(1300)
}

export async function runScript(d) {
  await typing(d)
  await soundShop(d)
  await mouse(d)
  await mixer(d)
  await tricks(d)
  await memeDeck(d)
  await statsAndQuiet(d)
}
