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

const TICKER_TEXT = ['MECH FOR ALL', '<b>ANY</b> KEYBOARD', '<b>ANY</b> MOUSE', '16 VOICES', 'YOUR OWN SOUNDS', 'TRICKS', 'MEME DECK', 'QUIET APPS', 'MADE AT FTPRINCE.IN']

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
