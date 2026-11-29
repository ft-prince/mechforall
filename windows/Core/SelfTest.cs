// `MechForAll.exe --selftest` (and windows/SelfTest on any OS): every sound renders, is audible,
// finite and never clips; gestures, validation, packs, moments and key mapping behave like macOS.
using System.Text.Json;

namespace MechForAll;

public static class SelfTest
{
    static void Check(bool ok, string label) { if (!ok) throw new InvalidOperationException("selftest failed: " + label); }

    static void Audible(float[] s, string label)
    {
        float peak = s.Select(Math.Abs).DefaultIfEmpty(0).Max();
        Check(s.Length > 0 && s.All(float.IsFinite), label + " not finite");
        Check(peak <= Synth.OUTPUT_PEAK + 1e-4 && peak > 0.05, $"{label} peak {peak}");
    }

    public static string Run()
    {
        foreach (var r in Recipes.KEYBOARD)
            foreach (var cls in Enum.GetValues<KeyClass>())
                foreach (var down in new[] { true, false })
                    for (int v = 0; v < Synth.VARIANTS_PER_CLASS; v++) Audible(Synth.Key(r, cls, down, v), $"{r.Id}/{cls}/{down}/{v}");
        foreach (var r in Recipes.MOUSE)
            for (int v = 0; v < Synth.MOUSE_VARIANTS; v++)
            {
                Audible(Synth.Mouse(r, MouseSound.Scroll, v), $"mouse {r.Id}/scroll/{v}");
                foreach (var b in Enum.GetValues<MouseButton>())
                    foreach (var down in new[] { true, false }) Audible(Synth.Mouse(r, MouseSound.Click(b, down), v), $"mouse {r.Id}/{b}/{down}/{v}");
            }
        Check(Recipes.KEYBOARD.Select(r => r.Id).Distinct().Count() == Recipes.KEYBOARD.Length, "keyboard ids unique");
        Check(Recipes.MOUSE.Select(r => r.Id).Distinct().Count() == Recipes.MOUSE.Length, "mouse ids unique");
        Check(Enumerable.Range(0, 128).All(c => Synth.Variant(c) is >= 0 and < Synth.VARIANTS_PER_CLASS), "variant range");
        Check(Enumerable.Range(0, 51).Select(Synth.Variant).Distinct().Count() > 4, "key voices vary");
        Check(Synth.KeyClassFor(49) == KeyClass.Space && Synth.KeyClassFor(36) == KeyClass.Enter && Synth.KeyClassFor(0) == KeyClass.Normal, "key classes");
        Audible(Synth.Jingle(), "moment jingle");

        Check(Realism.KeyPan(53) < -0.25 && Realism.KeyPan(124) > 0.25, "esc left, arrows right");
        Check(Math.Abs(Realism.KeyPan(200)) < 1e-4 && Math.Abs(Realism.KeyPan(49)) < 0.1, "unknown + space centred");

        KeyMapTest();
        GestureTest();
        TrickTest();
        MomentTest();
        PackTest();
        return $"selftest ok: {Recipes.KEYBOARD.Length} keyboard + {Recipes.MOUSE.Length} mouse profiles, keymap, gestures, packs, moments";
    }

    static void KeyMapTest()
    {
        Check(KeyMap.ToMac(0x43, false) == 8 && KeyMap.ToMac(0x20, false) == 49, "C and space");
        Check(KeyMap.ToMac(0x0D, false) == 36 && KeyMap.ToMac(0x0D, true) == 76, "return vs keypad enter");
        Check(KeyMap.ToMac(0xA3, false) == 62 && KeyMap.ToMac(0xA5, false) == 61 && KeyMap.ToMac(0xA1, false) == 60, "right modifiers");
        Check(KeyMap.ToMac(0x5B, false) == 55 && KeyMap.ToMac(0x7B, false) == 111, "win = cmd position, F12");
        Check(KeyMap.ToMac(0xFF, false) == KeyMap.UNKNOWN, "unknown vk");
        Check(KeyMap.ToMac(0x7F, false) == 106 && KeyMap.ToMac(0x83, false) == 90, "F16 and F20 (macro keys of big mice/boards)");
        Check(KeyMap.ToMac(0x60, false) == 82 && KeyMap.ToMac(0x5D, false) == 110, "numpad 0, menu key");
        Check(KeyMap.ToVk(8) == 0x43 && KeyMap.ToVk(56) == 0xA0 && KeyMap.ToVk(59) == 0xA2, "reverse map prefers sided modifiers");
        Check(Enumerable.Range(0x41, 26).Select(vk => KeyMap.ToMac(vk, false)).Distinct().Count() == 26, "letters unique");
    }

    static GestureOutput[] Mouse(Gesture[] bound, params (string Kind, double T)[] steps)
    {
        var d = new MouseGestureDetector(bound.ToHashSet());
        return steps.SelectMany(s => s.Kind switch { "down" => d.Down(s.T), "up" => d.Up(s.T), _ => d.Timeout(s.T) }).ToArray();
    }

    static GestureOutput[] Key(Gesture[] bound, params (string Kind, double T)[] steps)
    {
        var d = new KeyGestureDetector(bound.ToHashSet());
        var out_ = new List<GestureOutput>();
        foreach (var (kind, t) in steps)
        {
            if (kind == "other") { d.Cancel(); continue; }
            out_.AddRange(kind switch { "down" => d.Down(t), "up" => d.Up(t), _ => d.Timeout(t) });
        }
        return out_.ToArray();
    }

    static bool Is(GestureOutput[] o, params GestureOutput[] expected) => o.SequenceEqual(expected);

    static void GestureTest()
    {
        var click = GestureOutput.Fire(Gesture.Click); var dbl = GestureOutput.Fire(Gesture.Double); var hold = GestureOutput.Fire(Gesture.Hold);
        Check(Is(Mouse([Gesture.Click], ("down", 0), ("up", 0.1)), click), "mouse click");
        Check(Is(Mouse([Gesture.Hold], ("down", 0), ("up", 0.1)), GestureOutput.Replay), "unbound click replays");
        Check(Is(Mouse([Gesture.Hold], ("down", 0), ("tick", 0.46), ("up", 0.9)), hold), "mouse hold");
        Check(Is(Mouse([Gesture.Hold], ("down", 0), ("tick", 0.3), ("up", 0.35)), GestureOutput.Replay), "early tick ignored");
        Check(Is(Mouse([Gesture.Click, Gesture.Double], ("down", 0), ("up", 0.05), ("down", 0.15), ("up", 0.2)), dbl), "mouse double");
        Check(Is(Mouse([Gesture.Click, Gesture.Double], ("down", 0), ("up", 0.05), ("tick", 0.34)), click), "click after double window");
        Check(Is(Mouse([Gesture.Double], ("down", 0), ("up", 0.05), ("tick", 0.34)), GestureOutput.Replay), "single replays when only double bound");
        Check(new MouseGestureDetector(new HashSet<Gesture>(), 2).DoubleWindow == 0.35, "double window clamped high");
        Check(new MouseGestureDetector(new HashSet<Gesture>(), 0.01).DoubleWindow == 0.2, "double window clamped low");
        var dragged = new MouseGestureDetector(new HashSet<Gesture> { Gesture.Hold });
        dragged.Down(0);
        Check(dragged.IsUndecided, "pressed = undecided");
        dragged.Cancel();
        Check(!dragged.IsUndecided && dragged.Deadline is null && dragged.Up(0.1).Length == 0, "cancelled drag lets the up through");
        Check(!GestureTiming.IsDrag(0, 0, 5, 3) && GestureTiming.IsDrag(0, 0, 5, 5), "drag threshold");

        Check(Is(Key([Gesture.Double], ("down", 0), ("up", 0.08), ("down", 0.2), ("up", 0.27)), dbl), "key double");
        Check(Is(Key([Gesture.Double], ("down", 0), ("up", 0.08), ("tick", 0.5), ("down", 0.6), ("up", 0.65))), "key taps too far apart");
        Check(Is(Key([Gesture.Double], ("down", 0), ("other", 0.05), ("up", 0.08), ("down", 0.2), ("up", 0.27))), "Ctrl-C is not a tap");
        Check(Is(Key([Gesture.Hold], ("down", 0), ("tick", 0.5), ("tick", 0.9), ("up", 1.0)), hold), "key hold fires once");
        Check(Is(Key([Gesture.Hold], ("down", 0), ("other", 0.2), ("tick", 0.5))), "hold cancelled by other key");
    }

    static void TrickTest()
    {
        JsonElement A(string json) => Json.Parse(json);
        Check(TrickCatalog.Validate("mouse.middle", "click", A("{\"kind\":\"missionControl\"}")) is not null, "valid trick");
        Check(TrickCatalog.Validate("mouse.right", "click", A("{\"kind\":\"copy\"}")) is null, "right click is hold-only");
        Check(TrickCatalog.Validate("mouse.left", "hold", A("{\"kind\":\"copy\"}")) is null, "left is never remappable");
        Check(TrickCatalog.Validate("key.62", "click", A("{\"kind\":\"copy\"}")) is null, "keys have no click");
        Check(TrickCatalog.Validate("key.62", "double", A("{\"kind\":\"rm -rf\"}")) is null, "unknown kind");
        Check(TrickCatalog.Validate("key.62", "double", A("{\"kind\":\"shortcut\",\"keyCode\":200}")) is null, "keyCode range");
        Check(TrickCatalog.Validate("key.62", "double", A("{\"kind\":\"shortcut\",\"keyCode\":8,\"modifiers\":[\"hyper\"]}")) is null, "bad modifier");
        Check(TrickCatalog.Validate("key.62", "hold", A("{\"kind\":\"shortcut\",\"keyCode\":8,\"modifiers\":[\"ctrl\",\"ctrl\"]}"))?.Action.Modifiers?.SequenceEqual(["ctrl"]) == true, "dedup modifiers");
        Check(TrickCatalog.Validate("key.61", "hold", A("{\"kind\":\"openApp\",\"path\":\"C:\\\\nope\\\\x.exe\"}")) is null, "openApp needs a real .exe");
        Check(TrickCatalog.ACTIONS.Select(a => a.Kind).Distinct().Count() == TrickCatalog.ACTIONS.Length, "action kinds unique");
    }

    static void MomentTest()
    {
        bool Ok(string p) => p.StartsWith("/ok/");
        var b = new Moment("m-1", 8, ["ctrl"], "copied!", "/ok/a.wav", "/ok/b.gif");
        var keep = Moments.Validate(Json.Parse("{\"id\":\"m-1\",\"keyCode\":8,\"modifiers\":[\"ctrl\"],\"caption\":\" yo \",\"enabled\":false}"), [b], Ok);
        Check(keep is { SoundPath: "/ok/a.wav", ImagePath: "/ok/b.gif", Caption: "yo", Enabled: false }, "absent keeps files");
        var cleared = Moments.Validate(Json.Parse("{\"id\":\"m-1\",\"keyCode\":8,\"caption\":\"x\",\"soundPath\":\"\",\"imagePath\":null}"), [b], Ok);
        Check(cleared is { SoundPath: null, ImagePath: null }, "empty clears");
        Check(Moments.Validate(Json.Parse("{\"keyCode\":8,\"caption\":\"x\",\"imagePath\":\"C:\\\\Windows\\\\win.ini\"}"), [], Ok) is null, "foreign path");
        Check(Moments.Validate(Json.Parse($"{{\"keyCode\":8,\"caption\":\"{new string('a', 61)}\"}}"), [], Ok) is null, "caption cap");
        Check(Moments.Validate(Json.Parse("{\"keyCode\":300,\"caption\":\"x\"}"), [], Ok) is null, "key range");
        Check(Moments.Validate(Json.Parse("{\"id\":\"../x\",\"keyCode\":8,\"caption\":\"x\"}"), [], Ok) is null, "bad id");
        Check(Moments.Validate(Json.Parse("{\"keyCode\":8,\"caption\":\"x\",\"modifiers\":[\"shift\",\"ctrl\",\"ctrl\"]}"), [], Ok)?.Modifiers.SequenceEqual(["ctrl", "shift"]) == true, "mods normalised");
        Check(Moments.Matching(Moments.DEFAULTS, 8, ["ctrl"]).Select(m => m.Id).SequenceEqual(["default-copy"]), "Ctrl+C matches");
        Check(!Moments.Matching(Moments.DEFAULTS, 8, ["ctrl", "shift"]).Any() && !Moments.Matching(Moments.DEFAULTS, 8, []).Any(), "exact modifiers");
        var t = new MomentThrottle();
        Check(t.Allow("a", 0) && !t.Allow("a", 0.2) && t.Allow("b", 0.2) && t.Allow("a", 0.5), "throttle");
    }

    static void PackTest()
    {
        var plain = Packs.FromFiles("t", "keyboard", ["a.wav", "b.wav", "space.wav", "Enter.wav", "key-up.wav", "pop.wav", "backspace.mp3"]);
        Check(plain.Keyed["49"].File == "space.wav" && plain.Keyed["36"].File == "Enter.wav" && plain.Keyed.ContainsKey("51"), "named keys");
        Check(plain.Release.Select(s => s.File).SequenceEqual(["key-up.wav"]) && plain.Press.Select(s => s.File).SequenceEqual(["a.wav", "b.wav", "pop.wav"]), "pop is not 'up'");
        Check(Packs.SliceFor(plain, 49, true)?.File == "space.wav" && Packs.SliceFor(plain, 0, false)?.File == "key-up.wav", "lookup");
        var mouse = Packs.FromFiles("m", "mouse", ["left.wav", "right_click.wav", "wheel.wav", "release.wav"]);
        Check(Packs.SliceFor(mouse, MouseSound.Click(MouseButton.Right, true), 0)?.File == "right_click.wav", "mouse right");
        Check(Packs.SliceFor(mouse, MouseSound.Click(MouseButton.Back, true), 0)?.File == "left.wav", "side falls back to left");
        Check(Packs.SliceFor(mouse, MouseSound.Scroll, 1)?.File == "wheel.wav" && Packs.SliceFor(mouse, MouseSound.Click(MouseButton.Left, false), 0)?.File == "release.wav", "scroll + release");
        var mv = Packs.FromMechvibes(Json.Parse("{\"name\":\"MX\",\"key_define_type\":\"single\",\"sound\":\"s.wav\",\"defines\":{\"57\":[100,80],\"30\":[0,90],\"31\":null,\"28\":[200,0]}}"), "keyboard", "x");
        Check(mv is not null && mv.Keyed["49"].Start == 0.1 && mv.Press.Count == 2 && !mv.Keyed.ContainsKey("36"), "mechvibes sprite + nulls + zero length");
        var multi = Packs.FromMechvibes(Json.Parse("{\"key_define_type\":\"multi\",\"defines\":{\"14\":\"sub/bs.wav\",\"2\":\"a.wav\"}}"), "keyboard", "fb");
        Check(multi is { Name: "fb" } && multi.Keyed["51"].File == "bs.wav", "mechvibes multi strips folders");
        Check(Packs.FromMechvibes(Json.Parse("{\"defines\":{}}"), "keyboard", "x") is null, "empty config");
        var sound = new float[1000].Concat(Enumerable.Range(0, 100_000).Select(i => (float)Math.Sin(i / 9.0) * 0.2f)).ToArray();
        var c = Packs.Conditioned(sound);
        Check(c.Length <= (int)(Packs.MAX_SOUND_SECONDS * Synth.SAMPLE_RATE) && Math.Abs(c.Select(Math.Abs).Max() - Synth.OUTPUT_PEAK) < 0.01 && c[^1] == 0, "trim/cap/normalize/fade");
        Check(Packs.Conditioned(Enumerable.Repeat(0.0001f, 50).ToArray()).Length == 0, "silence is nothing");
        Check(Packs.Slugify("Cherry MX Black / ABS!") == "cherry-mx-black-abs" && Packs.IsValidSlug("cherry-mx") && !Packs.IsValidSlug("../x"), "slugs");
        Check(!Packs.IsSafeFileName("../evil.wav") && !Packs.IsSafeFileName("..\\evil.wav") && !Packs.IsSafeFileName(".hidden") && Packs.IsSafeFileName("a b.wav"), "file names");
        var round = JsonSerializer.Deserialize<PackManifest>(JsonSerializer.Serialize(plain));
        Check(round is not null && round.Files.SetEquals(plain.Files), "pack.json round-trips");
    }
}
