'use strict'
// Page-level bits: conveyor text, scroll reveals, the meme deck.

const BELT_ITEMS = ['mech for all', '<b>any</b> keyboard', '<b>any</b> mouse', '16 + 4 voices', 'wheel ticks', 'tricks', 'meme deck', '0 samples', 'made at ftprince.in']
const MEME_CAPTIONS = [
  ['ba-dum-tss', 'copied. now paste it like you wrote it.'],
  ['ctrl+c', 'certified copy-paste engineer™'],
  ['yoink', 'stack overflow thanks you for your service.'],
  ['ditto', "it's not stealing, it's \"reuse\"."],
]
const MEME_MS = 3800
const MAX_MEMES = 3
const BELT_COPIES = 4 // desk.js loops the belt by a quarter; the CSS idle roll moves exactly one copy
const STACKED = matchMedia('(max-width: 599px)') // phones: cards rise from the bottom and stack
const calmMode = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const MEME_MOVES = {
  side: { in: [{ transform: 'translateX(130%) rotate(12deg)' }, { transform: 'translateX(-6%) rotate(-3deg)', offset: 0.7 }, { transform: 'rotate(-1.5deg)' }], out: [{ transform: 'rotate(-1.5deg)' }, { transform: 'translateX(130%) rotate(10deg)', opacity: 0 }] },
  up: { in: [{ transform: 'translateY(160%) rotate(-7deg)' }, { transform: 'translateY(-9%) rotate(2deg)', offset: 0.68 }, { transform: 'rotate(-1deg)' }], out: [{ transform: 'rotate(-1deg)' }, { transform: 'translateY(170%) rotate(6deg)', opacity: 0 }] },
}
const WOBBLY = '.st, .notes .note, .copy-me, .fig, .slips tbody tr, .packing, .foot-big'

function bootBelt() {
  const items = BELT_ITEMS.map((t) => `<span>✦ ${t}</span>`).join('')
  document.querySelector('#belt').innerHTML = items.repeat(BELT_COPIES)
}

function bootReveals() {
  const groups = document.querySelectorAll('.sec-head, .what-grid, .stickers, .deck-sec, .figs, .notes, .slips tbody')
  const items = []
  for (const g of groups) { g.classList.add('reveal'); items.push(...g.children) }
  // each item rises as it arrives, so a tall phone column doesn't animate offscreen; ones arriving together stagger
  const io = new IntersectionObserver((entries) => {
    entries.filter((e) => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--i', i)
      e.target.classList.add('in')
      io.unobserve(e.target)
    })
  }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
  items.forEach((el) => io.observe(el))
}

// a quick sticker wobble under a finger: rotate/scale only, layered on top of whatever tilt the element already has
function bootTapWobble() {
  addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || calmMode()) return
    const el = e.target.closest?.(WOBBLY)
    if (!el || el.getAnimations().some((a) => a.id === 'wobble')) return
    const base = parseFloat(getComputedStyle(el).rotate) || 0
    el.animate([
      { rotate: `${base}deg`, scale: '1' },
      { rotate: `${base - 2.2}deg`, scale: '0.975' },
      { rotate: `${base + 1.4}deg`, scale: '1.015' },
      { rotate: `${base}deg`, scale: '1' },
    ], { duration: 420, easing: 'cubic-bezier(.3,1.4,.5,1)', id: 'wobble' })
  }, { passive: true })
}

// ---------- demo reel ----------

// Until the video file is deployed, keep the drawn placeholder and hide the dead player instead of showing a broken one.
function bootReel() {
  const reel = document.querySelector('#reel')
  const video = reel?.querySelector('video')
  const source = video?.querySelector('source')
  if (!source) return
  const missing = () => reel.classList.add('is-missing')
  source.addEventListener('error', missing)
  video.addEventListener('error', missing)
  fetch(source.getAttribute('src'), { method: 'HEAD' })
    .then((res) => { if (!res.ok) missing() })
    .catch(missing)
}

// ---------- meme deck ----------

let memeIndex = 0
function showMeme() {
  Sound.unlock()
  Sound.rimshot()
  const deck = document.querySelector('#meme-deck')
  const [art, caption] = MEME_CAPTIONS[memeIndex++ % MEME_CAPTIONS.length]
  const card = document.createElement('div')
  card.className = 'meme'
  card.setAttribute('role', 'status')
  card.title = 'dismiss'
  card.innerHTML = `
    <div class="meme-top"><kbd>⌘C</kbd><span class="mono fine">meme deck</span></div>
    <div class="meme-art"><span></span></div>
    <p></p>`
  card.querySelector('.meme-art span').textContent = art
  card.querySelector('p').textContent = caption
  card.addEventListener('click', () => dismissMeme(card))
  deck.prepend(card)
  while (deck.childElementCount > MAX_MEMES) deck.lastElementChild.remove()

  if (!calmMode()) card.animate(MEME_MOVES[STACKED.matches ? 'up' : 'side'].in, { duration: 540, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'forwards' })
  setTimeout(() => dismissMeme(card), MEME_MS)
}

function dismissMeme(card) {
  if (!card.isConnected || card.dataset.leaving) return
  card.dataset.leaving = 'true'
  if (calmMode()) { card.remove(); return }
  card.animate(MEME_MOVES[STACKED.matches ? 'up' : 'side'].out, { duration: 380, easing: 'ease-in', fill: 'forwards' }).onfinish = () => card.remove()
}

function bootMemeDeck() {
  let lastAt = 0
  const trigger = () => {
    const now = performance.now()
    if (now - lastAt < 250) return // keydown and the copy event both fire for one ⌘C
    lastAt = now
    showMeme()
  }
  addEventListener('keydown', (e) => { if (!e.repeat && (e.metaKey || e.ctrlKey) && e.code === 'KeyC') trigger() })
  addEventListener('copy', trigger)
  for (const id of ['#fake-copy', '#try-meme']) document.querySelector(id).addEventListener('click', (e) => { e.stopPropagation(); trigger() })
}

bootBelt()
bootReveals()
bootTapWobble()
bootReel()
bootMemeDeck()
