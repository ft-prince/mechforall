// Brand tokens, mirrored from site/css/base.css and ui/style.css.
export const C = {
  paper: '#f4ecdc',
  paper2: '#ebe0c8',
  cream: '#fffaf0',
  ink: '#1e1b18',
  inkSoft: '#4a4239',
  tomato: '#d9573a',
  redInk: '#b8402a',
  mustard: '#e3a92b',
  butter: '#f8e08e',
  pink: '#f6b8c8',
  sky: '#9fd3ec',
  lilac: '#c9b8f2',
  mint: '#4fb286',
  mintSoft: '#c6e39a',
  mat: '#1d4a42',
} as const

export const F = {
  display: '"Bagel Fat One", "Fredoka", sans-serif',
  ui: '"Fredoka", ui-rounded, system-ui, sans-serif',
  hand: '"Caveat", cursive',
  tech: '"JetBrains Mono", ui-monospace, monospace',
} as const

export const LINE = `4px solid ${C.ink}`
export const POP = (n = 6) => `${n}px ${n}px 0 ${C.ink}`

/** Paper with the site's dot grid. */
export const paperBackground = (dot = 15) =>
  `radial-gradient(circle, rgba(30,27,24,0.08) 1.4px, transparent 2px) 0 0 / ${dot}px ${dot}px, ${C.paper}`
