// Sound recipes, copied from macos/Recipes.swift. Keep the two in sync when tweaking a voice.
// Each one is a few noise layers (freq Hz, Q, decay s, level, delay s) + tones.
namespace MechForAll;

public static class Recipes
{
    static NoiseLayer N(double f, double q, double d, double l, double delay = 0) => new(f, q, d, l, delay);
    static Tone T(double f, double d, double l, double sweep = 1, Wave wave = Wave.Sine) => new(f, d, l, sweep, wave);
    static readonly double[] PENTATONIC = [1, 9.0 / 8, 5.0 / 4, 3.0 / 2, 5.0 / 3, 2, 9.0 / 4, 5.0 / 2];

    public static readonly Recipe[] KEYBOARD =
    [
        // --- thocky ---
        new("thock", "Creamy Thock", "thocky", [N(2200, 0.8, 0.0015, 0.45), N(260, 2.5, 0.022, 1.0, 0.001), N(700, 3, 0.010, 0.35, 0.001)],
            [T(180, 0.018, 0.35), T(420, 0.012, 0.15)], 0.35, 1.5, 4000),
        new("marble", "Marble Thock", "thocky", [N(3200, 2, 0.002, 0.5), N(190, 4, 0.03, 1.0, 0.0008), N(900, 5, 0.006, 0.3, 0.0008)],
            [T(140, 0.025, 0.4), T(1850, 0.008, 0.12)], 0.3, 1.6, 5000, PitchSpread: 0.04),
        new("topre", "Topre Dome", "thocky", [N(1200, 1, 0.004, 0.2), N(330, 1.5, 0.02, 1.0, 0.002)],
            [T(250, 0.025, 0.6, sweep: 0.85)], 0.45, 1.3, 2800, PitchSpread: 0.05),
        new("silent", "Silent Linear", "thocky", [N(1500, 0.7, 0.001, 0.2), N(300, 1.2, 0.008, 1.0)],
            [], 0.2, 1.2, 1500, PitchSpread: 0.05),
        new("holy", "Holy Bump", "thocky", [N(2800, 3, 0.0025, 0.7), N(280, 3, 0.02, 1.0, 0.006), N(1400, 4, 0.006, 0.3, 0.006)],
            [T(210, 0.02, 0.3)], 0.5, 1.4, 6000),
        // --- clacky ---
        new("tactile", "Tactile Bump", "clacky", [N(1800, 1.5, 0.002, 0.35), N(450, 2.5, 0.015, 1.0, 0.010), N(1600, 1, 0.0015, 0.4, 0.010)],
            [T(300, 0.012, 0.2)], 0.4, 1.3, 7000),
        new("clack", "Clacky ABS", "clacky", [N(4200, 0.9, 0.0012, 0.9), N(1100, 4, 0.012, 1.0, 0.0008), N(2300, 5, 0.007, 0.4, 0.0008)],
            [T(1350, 0.009, 0.2)], 0.45, 1.25, 11000, PitchSpread: 0.08),
        new("laptop", "Laptop Scissor", "clacky", [N(4500, 1.5, 0.0008, 1.0), N(2200, 4, 0.003, 0.4)],
            [], 0.3, 1.15, 12000, PitchSpread: 0.05),
        // --- clicky ---
        new("clicky", "Clicky Blue", "clicky", [N(5200, 7, 0.0035, 1.0), N(3000, 1, 0.001, 0.5), N(800, 3, 0.012, 0.8, 0.016), N(3600, 1, 0.001, 0.4, 0.016)],
            [T(5800, 0.004, 0.3)], 0.55, 1.1, 12000, PitchSpread: 0.05),
        new("buckling", "Buckling Spring", "clicky", [N(3500, 1, 0.0015, 0.8), N(600, 2, 0.02, 1.0, 0.004), N(180, 2, 0.03, 0.5, 0.004)],
            [T(2650, 0.06, 0.25), T(3900, 0.045, 0.12)], 0.5, 1.1, 10000, PitchSpread: 0.04),
        new("typewriter", "Typewriter", "clicky", [N(2600, 1.2, 0.003, 1.0), N(350, 2, 0.035, 0.8, 0.002), N(1200, 2, 0.015, 0.4, 0.004)],
            [T(1870, 0.05, 0.22), T(2930, 0.04, 0.15), T(4470, 0.03, 0.08)], 0.3, 1.3, 9000, PitchSpread: 0.07,
            EnterBell: [T(2093, 0.45, 1.0), T(4186, 0.25, 0.3), T(6279, 0.15, 0.1)]),
        // --- silly ---
        new("bubble", "Bubble Pop", "silly", [N(3000, 1, 0.0008, 0.25)],
            [T(520, 0.045, 1.0, sweep: 1.8)], 0.25, 1.5, 8000, Scale: PENTATONIC),
        new("raindrop", "Raindrop", "silly", [N(6000, 1, 0.0005, 0.15)],
            [T(900, 0.03, 1.0, sweep: 2.2)], 0.15, 1.4, 9000, PitchSpread: 0.25),
        new("xylophone", "Toy Xylophone", "silly", [N(2500, 1, 0.001, 0.3)],
            [T(523, 0.18, 1.0), T(523 * 3.93, 0.05, 0.35)], 0.15, 1.2, 9000, Scale: PENTATONIC, UpLayersOnly: true),
        new("blip", "8-bit Blip", "silly", [],
            [T(440, 0.04, 1.0, sweep: 1.5, Wave.Square)], 0.2, 2, 6000, Scale: PENTATONIC),
        new("cardboard", "Cardboard Box", "silly", [N(150, 1.2, 0.03, 1.0), N(450, 0.8, 0.012, 0.6), N(1800, 0.6, 0.004, 0.3)],
            [], 0.25, 1.3, 2200, PitchSpread: 0.1),
    ];

    public static readonly Recipe[] MOUSE =
    [
        new("office", "Office Click", "", [N(3800, 2, 0.0012, 1.0), N(1400, 3, 0.006, 0.6)], [T(2100, 0.004, 0.2)], 0.6, 1.2, 11000),
        new("gamer", "Gamer Optical", "", [N(6000, 1.5, 0.0007, 1.0), N(2800, 5, 0.004, 0.5)], [T(3300, 0.003, 0.25)], 0.7, 1.1, 14000),
        new("silent", "Silent Click", "", [N(900, 1, 0.003, 1.0)], [], 0.3, 1.2, 1800),
        new("bubble", "Bubble Mouse", "", [N(3000, 1, 0.0008, 0.2)], [T(700, 0.035, 1.0, sweep: 1.6)], 0.3, 1.4, 8000),
    ];
}
