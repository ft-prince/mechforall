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

function bootBelt() {
  const items = BELT_ITEMS.map((t) => `<span>✦ ${t}</span>`).join('')
  document.querySelector('#belt').innerHTML = items + items + items
}

function bootReveals() {
  const groups = document.querySelectorAll('.stickers, .figs, .notes, .slips tbody')
  for (const g of groups) {
    g.classList.add('reveal')
    ;[...g.children].forEach((c, i) => c.style.setProperty('--i', i))
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
  }, { threshold: 0.15 })
  groups.forEach((g) => io.observe(g))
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
  card.innerHTML = `
    <div class="meme-top"><kbd>⌘C</kbd><span class="mono fine">meme deck</span></div>
    <div class="meme-art"><span></span></div>
    <p></p>`
  card.querySelector('.meme-art span').textContent = art
  card.querySelector('p').textContent = caption
  deck.prepend(card)
  while (deck.childElementCount > MAX_MEMES) deck.lastElementChild.remove()

  const calmMode = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!calmMode) {
    card.animate([
      { transform: 'translateX(130%) rotate(12deg)' },
      { transform: 'translateX(-6%) rotate(-3deg)', offset: 0.7 },
      { transform: 'rotate(-1.5deg)' },
    ], { duration: 520, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'forwards' })
  }
  setTimeout(() => {
    const out = calmMode ? null : card.animate([{ transform: 'rotate(-1.5deg)' }, { transform: 'translateX(130%) rotate(10deg)', opacity: 0 }], { duration: 380, easing: 'ease-in', fill: 'forwards' })
    if (out) out.onfinish = () => card.remove()
    else card.remove()
  }, MEME_MS)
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
  document.querySelector('#fake-copy').addEventListener('click', (e) => { e.stopPropagation(); trigger() })
}

bootBelt()
bootReveals()
bootMemeDeck()
