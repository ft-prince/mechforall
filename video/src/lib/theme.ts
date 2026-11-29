// Brand tokens, mirrored from ui/style.css (the Desk Unit).
export const C = {
  paper: '#d9d8d3', // the desk ground
  paper2: '#cfcdc7',
  cream: '#f4f1e2', // the LCD screen
  ink: '#1b1b1b',
  inkSoft: '#5d5c56',
  tomato: '#ff4a1c', // signal orange: only what is live
  redInk: '#d23a12',
  mustard: '#d99a12',
  butter: '#e6e2cf',
  pink: '#e9e8e3', // the aluminium face
  sky: '#e9e8e3',
  lilac: '#e9e8e3',
  mint: '#46a35e', // status LED
  mintSoft: '#e9e8e3',
  mat: '#2a2926',
} as const

export const F = {
  display: '"Bricolage Grotesque", "Geist", sans-serif',
  ui: '"Geist", system-ui, sans-serif',
  hand: '"Geist", system-ui, sans-serif',
  tech: '"Geist Mono", ui-monospace, monospace',
} as const

export const LINE = `1.5px solid rgba(27,27,27,0.28)`
export const POP = (n = 6) => `0 ${n}px ${n * 3}px -${n}px rgba(40,30,20,0.35), inset 0 1px 0 rgba(255,255,255,0.9)`

/** The warm grey desk the unit sits on (dot grid kept faint). */
export const paperBackground = (dot = 15) =>
  `radial-gradient(circle, rgba(30,27,24,0.05) 1.4px, transparent 2px) 0 0 / ${dot}px ${dot}px, ${C.paper}`
