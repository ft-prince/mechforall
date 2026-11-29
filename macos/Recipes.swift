// Sound recipes. Each one is a few noise layers (freq Hz, Q, decay s, level, delay s) + tones.
// Tweak by ear: body freq = how deep, decay = how long it rings, lowpass = how muffled.

private func N(_ f: Double, _ q: Double, _ d: Double, _ l: Double, _ delay: Double = 0) -> NoiseLayer {
    NoiseLayer(freq: f, q: q, decay: d, level: l, delay: delay)
}
private func T(_ f: Double, _ d: Double, _ l: Double, sweep: Double = 1, _ wave: Wave = .sine) -> Tone {
    Tone(freq: f, decay: d, level: l, sweep: sweep, wave: wave)
}
private let PENTATONIC = [1, 9.0 / 8, 5.0 / 4, 3.0 / 2, 5.0 / 3, 2, 9.0 / 4, 5.0 / 2]

let RECIPES: [Recipe] = [
    // --- thocky ---
    Recipe(id: "thock", name: "Creamy Thock", family: "thocky",
           layers: [N(2200, 0.8, 0.0015, 0.45), N(260, 2.5, 0.022, 1.0, 0.001), N(700, 3, 0.010, 0.35, 0.001)],
           tones: [T(180, 0.018, 0.35), T(420, 0.012, 0.15)],
           upLevel: 0.35, upPitch: 1.5, lowpass: 4000),
    Recipe(id: "marble", name: "Marble Thock", family: "thocky", // hard stone caps on a deep case
           layers: [N(3200, 2, 0.002, 0.5), N(190, 4, 0.03, 1.0, 0.0008), N(900, 5, 0.006, 0.3, 0.0008)],
           tones: [T(140, 0.025, 0.4), T(1850, 0.008, 0.12)],
           upLevel: 0.3, upPitch: 1.6, lowpass: 5000, pitchSpread: 0.04),
    Recipe(id: "topre", name: "Topre Dome", family: "thocky", // rubber dome collapsing: soft, round, pitch drops
           layers: [N(1200, 1, 0.004, 0.2), N(330, 1.5, 0.02, 1.0, 0.002)],
           tones: [T(250, 0.025, 0.6, sweep: 0.85)],
           upLevel: 0.45, upPitch: 1.3, lowpass: 2800, pitchSpread: 0.05),
    Recipe(id: "silent", name: "Silent Linear", family: "thocky",
           layers: [N(1500, 0.7, 0.001, 0.2), N(300, 1.2, 0.008, 1.0)],
           tones: [],
           upLevel: 0.2, upPitch: 1.2, lowpass: 1500, pitchSpread: 0.05),
    Recipe(id: "holy", name: "Holy Bump", family: "thocky", // crisp tactile snap, then a deep bottom-out
           layers: [N(2800, 3, 0.0025, 0.7), N(280, 3, 0.02, 1.0, 0.006), N(1400, 4, 0.006, 0.3, 0.006)],
           tones: [T(210, 0.02, 0.3)],
           upLevel: 0.5, upPitch: 1.4, lowpass: 6000),
    // --- clacky ---
    Recipe(id: "tactile", name: "Tactile Bump", family: "clacky", // soft bump, then plate clack 10 ms later
           layers: [N(1800, 1.5, 0.002, 0.35), N(450, 2.5, 0.015, 1.0, 0.010), N(1600, 1, 0.0015, 0.4, 0.010)],
           tones: [T(300, 0.012, 0.2)],
           upLevel: 0.4, upPitch: 1.3, lowpass: 7000),
    Recipe(id: "clack", name: "Clacky ABS", family: "clacky",
           layers: [N(4200, 0.9, 0.0012, 0.9), N(1100, 4, 0.012, 1.0, 0.0008), N(2300, 5, 0.007, 0.4, 0.0008)],
           tones: [T(1350, 0.009, 0.2)],
           upLevel: 0.45, upPitch: 1.25, lowpass: 11000, pitchSpread: 0.08),
    Recipe(id: "laptop", name: "Laptop Scissor", family: "clacky", // short, thin, no case
           layers: [N(4500, 1.5, 0.0008, 1.0), N(2200, 4, 0.003, 0.4)],
           tones: [],
           upLevel: 0.3, upPitch: 1.15, lowpass: 12000, pitchSpread: 0.05),
    // --- clicky ---
    Recipe(id: "clicky", name: "Clicky Blue", family: "clicky",
           layers: [N(5200, 7, 0.0035, 1.0), N(3000, 1, 0.001, 0.5), N(800, 3, 0.012, 0.8, 0.016), N(3600, 1, 0.001, 0.4, 0.016)],
           tones: [T(5800, 0.004, 0.3)],
           upLevel: 0.55, upPitch: 1.1, lowpass: 12000, pitchSpread: 0.05),
    Recipe(id: "buckling", name: "Buckling Spring", family: "clicky", // spring buckles (ping), then heavy steel-plate clack
           layers: [N(3500, 1, 0.0015, 0.8), N(600, 2, 0.02, 1.0, 0.004), N(180, 2, 0.03, 0.5, 0.004)],
           tones: [T(2650, 0.06, 0.25), T(3900, 0.045, 0.12)],
           upLevel: 0.5, upPitch: 1.1, lowpass: 10000, pitchSpread: 0.04),
    Recipe(id: "typewriter", name: "Typewriter", family: "clicky",
           layers: [N(2600, 1.2, 0.003, 1.0), N(350, 2, 0.035, 0.8, 0.002), N(1200, 2, 0.015, 0.4, 0.004)],
           tones: [T(1870, 0.05, 0.22), T(2930, 0.04, 0.15), T(4470, 0.03, 0.08)],
           upLevel: 0.3, upPitch: 1.3, lowpass: 9000, pitchSpread: 0.07,
           enterBell: [T(2093, 0.45, 1.0), T(4186, 0.25, 0.3), T(6279, 0.15, 0.1)]),
    // --- silly ---
    Recipe(id: "bubble", name: "Bubble Pop", family: "silly",
           layers: [N(3000, 1, 0.0008, 0.25)],
           tones: [T(520, 0.045, 1.0, sweep: 1.8)],
           upLevel: 0.25, upPitch: 1.5, lowpass: 8000, scale: PENTATONIC),
    Recipe(id: "raindrop", name: "Raindrop", family: "silly", // upward "plip", random-ish pitch per key
           layers: [N(6000, 1, 0.0005, 0.15)],
           tones: [T(900, 0.03, 1.0, sweep: 2.2)],
           upLevel: 0.15, upPitch: 1.4, lowpass: 9000, pitchSpread: 0.25),
    Recipe(id: "xylophone", name: "Toy Xylophone", family: "silly", // wooden bar: partials 1 and 3.93, mallet tap
           layers: [N(2500, 1, 0.001, 0.3)],
           tones: [T(523, 0.18, 1.0), T(523 * 3.93, 0.05, 0.35)],
           upLevel: 0.15, upPitch: 1.2, lowpass: 9000, scale: PENTATONIC, upLayersOnly: true),
    Recipe(id: "blip", name: "8-bit Blip", family: "silly",
           layers: [],
           tones: [T(440, 0.04, 1.0, sweep: 1.5, .square)],
           upLevel: 0.2, upPitch: 2, lowpass: 6000, scale: PENTATONIC),
    Recipe(id: "cardboard", name: "Cardboard Box", family: "silly", // dull boxy thud + paper rustle
           layers: [N(150, 1.2, 0.03, 1.0), N(450, 0.8, 0.012, 0.6), N(1800, 0.6, 0.004, 0.3)],
           tones: [],
           upLevel: 0.25, upPitch: 1.3, lowpass: 2200, pitchSpread: 0.1),
]

let MOUSE_RECIPES: [Recipe] = [
    Recipe(id: "office", name: "Office Click",
           layers: [N(3800, 2, 0.0012, 1.0), N(1400, 3, 0.006, 0.6)],
           tones: [T(2100, 0.004, 0.2)],
           upLevel: 0.6, upPitch: 1.2, lowpass: 11000),
    Recipe(id: "gamer", name: "Gamer Optical", // crisp, sharp, high
           layers: [N(6000, 1.5, 0.0007, 1.0), N(2800, 5, 0.004, 0.5)],
           tones: [T(3300, 0.003, 0.25)],
           upLevel: 0.7, upPitch: 1.1, lowpass: 14000),
    Recipe(id: "silent", name: "Silent Click",
           layers: [N(900, 1, 0.003, 1.0)],
           tones: [],
           upLevel: 0.3, upPitch: 1.2, lowpass: 1800),
    Recipe(id: "bubble", name: "Bubble Mouse",
           layers: [N(3000, 1, 0.0008, 0.2)],
           tones: [T(700, 0.035, 1.0, sweep: 1.6)],
           upLevel: 0.3, upPitch: 1.4, lowpass: 8000),
]
