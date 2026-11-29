'use strict'
// Static data shared by the UI. Profile ids/names come from native; this only adds looks + words.

/** WebView2 (Windows shell) exposes window.chrome.webview; WKWebView (macOS) and plain browsers don't. */
const IS_WINDOWS = Boolean(window.chrome?.webview)

// [label, macOS key code, width in units]. ANSI Mac layout, 15u wide.
// Key codes stay macOS codes on every platform (the Windows shell translates); only labels change.
const F = (n, code) => [`F${n}`, code, 1.125]
const MAC_ROWS = [
  [['esc', 53, 1.5], F(1, 122), F(2, 120), F(3, 99), F(4, 118), F(5, 96), F(6, 97), F(7, 98), F(8, 100), F(9, 101), F(10, 109), F(11, 103), F(12, 111)],
  [['`', 50], ['1', 18], ['2', 19], ['3', 20], ['4', 21], ['5', 23], ['6', 22], ['7', 26], ['8', 28], ['9', 25], ['0', 29], ['-', 27], ['=', 24], ['delete', 51, 2]],
  [['tab', 48, 1.5], ['q', 12], ['w', 13], ['e', 14], ['r', 15], ['t', 17], ['y', 16], ['u', 32], ['i', 34], ['o', 31], ['p', 35], ['[', 33], [']', 30], ['\\', 42, 1.5]],
  [['caps', 57, 1.75], ['a', 0], ['s', 1], ['d', 2], ['f', 3], ['g', 5], ['h', 4], ['j', 38], ['k', 40], ['l', 37], [';', 41], ["'", 39], ['return', 36, 2.25]],
  [['shift', 56, 2.25], ['z', 6], ['x', 7], ['c', 8], ['v', 9], ['b', 11], ['n', 45], ['m', 46], [',', 43], ['.', 47], ['/', 44], ['shift', 60, 2.75]],
  [['fn', 63], ['⌃', 59], ['⌥', 58], ['⌘', 55, 1.25], ['', 49, 4.5], ['⌘', 54, 1.25], ['⌥', 61], ['←', 123], ['↑', 126], ['↓', 125], ['→', 124]],
]
// Windows board: same codes, PC legends. ctrl/win/alt sit where ⌃/⌘/⌥ live on the Mac (Win = cmd).
const WIN_LABELS = { 51: 'bksp', 36: 'enter' } // 'backspace' overflows the 2u key
const WIN_BOTTOM_ROW = [
  ['ctrl', 59, 1.25], ['win', 55, 1.25], ['alt', 58, 1.25], ['', 49, 4.75], ['alt', 61, 1.25], ['ctrl', 62, 1.25],
  ['←', 123], ['↑', 126], ['↓', 125], ['→', 124],
]
const KEY_ROWS = IS_WINDOWS
  ? [...MAC_ROWS.slice(0, -1).map((row) => row.map(([label, code, w]) => [WIN_LABELS[code] ?? label, code, w])), WIN_BOTTOM_ROW]
  : MAC_ROWS
const RETURN_KEY = 36

// ---------- board sizes: 60% · 75% (the rows above) · TKL · full ----------
// Bigger boards add clusters to the right of the 15u main block. [null, null, w] = empty space w units wide.
const GAP = (w) => [null, null, w]
const CLUSTER_GAP = GAP(0.25)
const W = (mac, win) => (IS_WINDOWS ? win : mac)
// Without the inline arrows the bottom row stretches back to 15u, like a real 60% / TKL board.
const BLOCK_BOTTOM = IS_WINDOWS
  ? [['ctrl', 59, 1.25], ['win', 55, 1.25], ['alt', 58, 1.25], ['', 49, 6.25], ['alt', 61, 1.25], ['win', 54, 1.25], ['menu', 110, 1.25], ['ctrl', 62, 1.25]]
  : [['⌃', 59, 1.5], ['⌥', 58, 1.25], ['⌘', 55, 1.5], ['', 49, 6.5], ['⌘', 54, 1.5], ['⌥', 61, 1.25], ['⌃', 62, 1.5]]
const MAIN_TOP = KEY_ROWS.slice(0, 5) // F-row + four letter rows, platform legends already applied
const NAV_CLUSTER = [
  [[W('F13', 'prt'), 105], [W('F14', 'scr'), 107], [W('F15', 'brk'), 113]],
  [[W('fn', 'ins'), W(63, 114)], ['home', 115], ['pgup', 116]],
  [[W('del→', 'del'), 117], ['end', 119], ['pgdn', 121]],
  [GAP(3)],
  [GAP(1), ['↑', 126], GAP(1)],
  [['←', 123], ['↓', 125], ['→', 124]],
]
const NUMPAD = IS_WINDOWS
  ? [[GAP(4)], [['num', 71], ['/', 75], ['*', 67], ['-', 78]], [['7', 89], ['8', 91], ['9', 92], ['+', 69]],
     [['4', 86], ['5', 87], ['6', 88], GAP(1)], [['1', 83], ['2', 84], ['3', 85], ['ent', 76]], [['0', 82, 2], ['.', 65], GAP(1)]]
  : [[GAP(4)], [['clr', 71], ['=', 81], ['/', 75], ['*', 67]], [['7', 89], ['8', 91], ['9', 92], ['-', 78]],
     [['4', 86], ['5', 87], ['6', 88], ['+', 69]], [['1', 83], ['2', 84], ['3', 85], ['ent', 76]], [['0', 82, 2], ['.', 65], GAP(1)]]
const TKL_ROWS = [...MAIN_TOP, BLOCK_BOTTOM].map((row, i) => [...row, CLUSTER_GAP, ...NAV_CLUSTER[i]])
const BOARD_LAYOUTS = {
  60: [...MAIN_TOP.slice(1), BLOCK_BOTTOM],
  75: KEY_ROWS,
  tkl: TKL_ROWS,
  full: TKL_ROWS.map((row, i) => [...row, CLUSTER_GAP, ...NUMPAD[i]]),
}
const BOARD_SIZES = [['60', '60'], ['75', '75'], ['tkl', 'tkl'], ['full', 'full']] // [id, label]
const NUMPAD_CODES = new Set([65, 67, 69, 71, 75, 76, 78, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92])
const NAV_CODES = new Set([114, 115, 116, 117, 119, 121])

// Keys that aren't on the drawn board but real boards have. They appear in "your board also has" once pressed.
const EXTRA_KEY_LABELS = {
  82: 'num0', 83: 'num1', 84: 'num2', 85: 'num3', 86: 'num4', 87: 'num5', 88: 'num6', 89: 'num7', 91: 'num8', 92: 'num9',
  65: 'num.', 67: 'num*', 69: 'num+', 75: 'num/', 78: 'num-', 81: 'num=', 71: IS_WINDOWS ? 'numlk' : 'clear', 76: 'n-enter',
  105: 'F13', 107: 'F14', 113: 'F15', 106: 'F16', 64: 'F17', 79: 'F18', 80: 'F19', 90: 'F20',
  114: IS_WINDOWS ? 'ins' : 'help', 115: 'home', 116: 'pgup', 117: IS_WINDOWS ? 'del' : 'del→', 119: 'end', 121: 'pgdn',
  10: '§', 110: 'menu', 62: IS_WINDOWS ? 'ctrl' : 'r-ctrl', 63: 'fn', 54: IS_WINDOWS ? 'r-win' : '⌘', 102: 'eisu', 104: 'kana', 93: '¥', 94: '_',
}
// Browser demo only: DOM KeyboardEvent.code → macOS key code for keys beyond the drawn board.
const DOM_EXTRA_CODES = {
  Numpad0: 82, Numpad1: 83, Numpad2: 84, Numpad3: 85, Numpad4: 86, Numpad5: 87, Numpad6: 88, Numpad7: 89, Numpad8: 91, Numpad9: 92,
  NumpadDecimal: 65, NumpadMultiply: 67, NumpadAdd: 69, NumpadDivide: 75, NumpadSubtract: 78, NumpadEqual: 81, NumLock: 71, NumpadEnter: 76,
  F13: 105, F14: 107, F15: 113, F16: 106, F17: 64, F18: 79, F19: 80, F20: 90,
  Insert: 114, Home: 115, PageUp: 116, Delete: 117, End: 119, PageDown: 121, IntlBackslash: 10, ContextMenu: 110,
}

const FAMILIES = {
  thocky: { label: 'thocky', chip: 'var(--mint-soft)', words: ['THOCK', 'tok', 'dunk', 'bonk'], wave: 'M2 10 C 8 -2, 14 -2, 20 10 S 34 18, 44 10' },
  clacky: { label: 'clacky', chip: 'var(--butter)', words: ['CLACK!', 'tak', 'klak', 'tk!'], wave: 'M2 12 L8 2 L12 14 L18 4 L24 12 L30 6 L36 12 L44 10' },
  clicky: { label: 'clicky', chip: 'var(--sky)', words: ['CLICK!', 'tik', 'klik', 'CLIK'], wave: 'M2 10 L10 10 L12 0 L14 16 L16 10 L28 10 L30 2 L32 14 L34 10 L44 10' },
  silly: { label: 'silly', chip: 'var(--pink)', words: ['POP!', 'blip', 'boing', 'plip'], wave: 'M2 10 C 6 0, 10 0, 12 10 C 14 18, 20 18, 22 8 C 24 0, 32 2, 34 10 C 36 16, 42 16, 44 8' },
  custom: { label: 'yours', chip: 'var(--cream)', words: ['tok', 'tik', 'clk'], wave: 'M2 10 C 10 10, 10 2, 16 2 S 22 16, 28 16 S 36 6, 44 8' },
  mouse: { label: 'mouse', chip: 'var(--lilac)', words: ['CLICK!', 'clk', 'tk'], wave: 'M2 10 L14 10 L16 2 L18 14 L20 10 L44 10' },
}

const WORDS_BY_ID = {
  typewriter: { words: ['clak', 'chk', 'TAK'], enter: 'DING!' },
  raindrop: { words: ['plip', 'drip', 'plop'] },
  xylophone: { words: ['ting', 'tong', 'tang'] },
  blip: { words: ['bleep', 'blip', 'bloop'] },
  cardboard: { words: ['bmp', 'THUD', 'dub'] },
  bubble: { words: ['POP!', 'blub', 'plop'] },
  buckling: { words: ['CLANK', 'klak', 'ping!'] },
  laptop: { words: ['tk', 'tik', 'tp'] },
  silent: { words: ['shh', 'tf', 'pf'] },
}

const STAR_COLORS = ['var(--butter)', 'var(--pink)', 'var(--sky)', 'var(--mint-soft)']

// In-app ticker: live bits (voice, keys, quiet apps) come from app.js renderTicker; these are the brand items around them.
const TICKER_BRAND = ['mech for all', 'made at ftprince.in']

// Used only when opened in a plain browser (no native shell): mirrors the native list.
const DEMO_STATE = {
  detectedKeys: [],
  detectedButtons: [],
  keyboardProfiles: [
    ['thock', 'Creamy Thock', 'thocky'], ['marble', 'Marble Thock', 'thocky'], ['topre', 'Topre Dome', 'thocky'],
    ['silent', 'Silent Linear', 'thocky'], ['holy', 'Holy Bump', 'thocky'], ['tactile', 'Tactile Bump', 'clacky'],
    ['clack', 'Clacky ABS', 'clacky'], ['laptop', 'Laptop Scissor', 'clacky'], ['clicky', 'Clicky Blue', 'clicky'],
    ['buckling', 'Buckling Spring', 'clicky'], ['typewriter', 'Typewriter', 'clicky'], ['bubble', 'Bubble Pop', 'silly'],
    ['raindrop', 'Raindrop', 'silly'], ['xylophone', 'Toy Xylophone', 'silly'], ['blip', '8-bit Blip', 'silly'],
    ['cardboard', 'Cardboard Box', 'silly'],
  ].map(([id, name, family]) => ({ id, name, family })),
  mouseProfiles: [['office', 'Office Click'], ['gamer', 'Gamer Optical'], ['silent', 'Silent Click'], ['bubble', 'Bubble Mouse']]
    .map(([id, name]) => ({ id, name })),
  tricks: [],
  tricksEnabled: true,
  room: 0.25,
  deckEnabled: true,
  moments: [
    { id: 'm-copy', keyCode: 8, modifiers: ['cmd'], caption: 'copied!', enabled: true, soundName: '', imageName: '', imagePreview: '' },
    { id: 'm-paste', keyCode: 9, modifiers: ['cmd'], caption: 'pasted!', enabled: true, soundName: '', imageName: '', imagePreview: '' },
    { id: 'm-undo', keyCode: 6, modifiers: ['cmd'], caption: 'oops, undo', enabled: true, soundName: '', imageName: '', imagePreview: '' },
    { id: 'm-save', keyCode: 1, modifiers: ['cmd'], caption: 'saved ✦', enabled: true, soundName: '', imageName: '', imagePreview: '' },
  ],
  accessibility: true,
  trickTriggers: [
    ['mouse.middle', 'Middle button', 'mouse', ['click', 'double', 'hold']], ['mouse.back', 'Back button', 'mouse', ['click', 'double', 'hold']],
    ['mouse.forward', 'Forward button', 'mouse', ['click', 'double', 'hold']], ['mouse.right', 'Right button', 'mouse', ['hold']],
    ['key.54', 'Right ⌘', 'key', ['double', 'hold']], ['key.61', 'Right ⌥', 'key', ['double', 'hold']], ['key.60', 'Right ⇧', 'key', ['double', 'hold']],
    ['key.62', 'Right ⌃', 'key', ['double', 'hold']], ['key.63', 'fn', 'key', ['double']],
  ].map(([id, name, device, gestures]) => ({ id, name, device, gestures })),
  trickActions: [
    ['missionControl', 'Mission Control', 'windows'], ['appExpose', 'App Exposé', 'windows'], ['showDesktop', 'Show Desktop', 'windows'],
    ['back', 'Back (⌘[)', 'navigate'], ['forward', 'Forward (⌘])', 'navigate'], ['zoomIn', 'Zoom In (⌘+)', 'view'], ['zoomOut', 'Zoom Out (⌘−)', 'view'], ['zoomReset', 'Actual Size (⌘0)', 'view'], ['playPause', 'Play / Pause', 'media'],
    ['nextTrack', 'Next Track', 'media'], ['prevTrack', 'Previous Track', 'media'], ['volumeUp', 'Volume Up', 'media'],
    ['volumeDown', 'Volume Down', 'media'], ['mute', 'Mute', 'media'], ['copy', 'Copy', 'edit'], ['paste', 'Paste', 'edit'],
    ['undo', 'Undo', 'edit'], ['screenshot', 'Screenshot (⇧⌘5)', 'edit'], ['lockScreen', 'Lock Screen (⌃⌘Q)', 'system'],
    ['toggleSounds', 'Toggle MechForAll sounds', 'system'], ['openApp', 'Open App…', 'apps'], ['shortcut', 'Keyboard Shortcut…', 'apps'],
  ].map(([kind, name, group]) => ({ kind, name, group })),
}
