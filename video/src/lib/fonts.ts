// Loads the app fonts from public/fonts before any frame renders.
import { continueRender, delayRender, staticFile } from 'remotion'

const FONTS: [family: string, file: string, weight: string][] = [
  ['Bricolage Grotesque', 'fonts/bricolage-grotesque-latin.woff2', '200 800'],
  ['Geist', 'fonts/geist-latin.woff2', '100 900'],
  ['Geist Mono', 'fonts/geist-mono-latin.woff2', '100 900'],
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
