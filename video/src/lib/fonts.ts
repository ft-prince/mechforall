// Loads the four brand fonts from public/fonts before any frame renders.
import { continueRender, delayRender, staticFile } from 'remotion'

const FONTS: [family: string, file: string, weight: string][] = [
  ['Bagel Fat One', 'fonts/bagel.woff2', '400'],
  ['Fredoka', 'fonts/fredoka.woff2', '300 700'],
  ['Caveat', 'fonts/caveat.woff2', '400 700'],
  ['JetBrains Mono', 'fonts/jetbrains-mono.woff2', '100 800'],
]

let started = false

export function loadBrandFonts() {
  if (started || typeof document === 'undefined') return
  started = true
  const handle = delayRender('brand fonts')
  Promise.all(
    FONTS.map(([family, file, weight]) => {
      const face = new FontFace(family, `url(${staticFile(file)}) format("woff2")`, { weight })
      document.fonts.add(face)
      return face.load()
    }),
  )
    .then(() => continueRender(handle))
    .catch((err) => {
      console.error('font load failed', err)
      continueRender(handle) // render with fallbacks rather than hang; the failure is logged
    })
}
