/* Ashes of Midgard: sound and music as data (polish cycle P1). Read by js/audio.js, which synthesises every sound at
   runtime with Web Audio: no audio files, no downloads, no accounts.

   SFX recipe: { dur, sr (render rate, default 32000), vol (0..1 playback gain; buffers are normalised), var (variants, default 1), vj (per-variant
   frequency spread), pv (random pitch spread per play), dist (tanh drive), duck (seconds the music dips), layers: [L] }
   Layer L, all times in seconds, all frequencies in Hz (a number, or a list swept exponentially over the layer):
     k: 'noise'   c: 'white' | 'pink' | 'brown'
        'osc'     w: 'sine' | 'tri' | 'saw' | 'sq', p: pitch, vib: [rate, semitones], jit: random pitch wander, fm: [ratio, index, decayPow]
        'voice'   a buzz through vowel formants, v: ['a', 'o', ...] morphed over the layer, p, jit, vib
        'modal'   struck partials, p: base, m: [[ratio, amp, decaySecs], ...]
        'pluck'   Karplus-Strong string, p, b: brightness 0..1, dk: seconds to -60 dB
        'crackle' random clicks, r: clicks per second
        'seq'     notes: [[t, p, gain], ...] each played with inst (a layer without t / p)
     t start, d length, a attack, e decay shape (the envelope falls as (1 - x)^e to 0 at the layer's end), g gain,
     f: filter or list of filters { t: 'lp' | 'hp' | 'bp', f, q, nv (true: not moved by vj) }, am: [rate, depth] tremolo,
     dr: tanh drive.
   Music track: { bpm, B (beats per bar), root (MIDI), scale, prog (scale degrees, cb bars each), verb, layers, combat }.
     Layer: { i: instrument, pat: 'pad' | 'drone' | 'arp' | 'mel' | 'bass' | 'ost' | 'perc' | 'toll', oct, v (gain), ... }.
   Ambient: { vol, verb, bed: [{ c, f, g, lfo: [cycles per loop, depth], ch (0 left / 1 right / both) }], ev: [{ s, every: [min, max], v: [min, max], pitch: [min, max] }] }.
   The ids are listed in design/polish-contract.md's audio hooks note and returned by AUDIO.ids(). */
const AUDIO_CONFIG = (() => {
  // ---- small builders (local to this closure) ----
  const sw = (f0, f1, d, q, g = 1) => [   // a whoosh: band-passed noise that swells and falls
    { k: 'noise', c: 'pink', d, a: d * 0.42, e: 2.2, f: { t: 'bp', f: [f0, f1], q }, g },
    { k: 'noise', c: 'white', t: d * 0.12, d: d * 0.8, a: d * 0.3, e: 3, f: { t: 'hp', f: [f1 * 1.4, f1 * 2.4], q: 0.7 }, g: g * 0.22 },
  ];
  const bell = (p, len = 1, g = 1) => ({ k: 'modal', p, d: len * 1.6, a: 0.002, g, m: [[1, 1, len], [2.0, 0.38, len * 0.7], [3.01, 0.16, len * 0.45], [4.24, 0.08, len * 0.3]] });
  const bells = (notes, step, len = 1, g = 1) => ({ k: 'seq', notes: notes.map((p, i) => [i * step, p, 1 - i * 0.06]), inst: Object.assign(bell(0, len, g), { p: undefined }) });
  const thump = (p0, p1, d, g = 1, t = 0) => ({ k: 'osc', w: 'sine', p: [p0, p1], t, d, a: 0.002, e: 2, g });
  const shimmer = (t, d, g = 0.15) => ({ k: 'noise', c: 'white', t, d, a: d * 0.3, e: 1.6, f: [{ t: 'hp', f: 6000, q: 0.7 }], am: [13, 0.5], g });
  const choir = (notes, t, d, g = 0.4, v = ['a', 'o']) => ({ k: 'seq', notes: notes.map(p => [0, p, 1]), t, inst: { k: 'voice', d, a: d * 0.25, e: 1.4, g, v, vib: [5, 0.12] } });
  const step = (layers, vol = 0.42) => ({ dur: 0.2, vol, var: 4, vj: 0.18, pv: 0.06, layers });
  const heel = g => thump(110, 60, 0.05, g);
  const bubbles = (t, n, g = 0.3) => ({ k: 'seq', t, notes: Array.from({ length: n }, (_, i) => [i * 0.055 + (i % 2) * 0.02, 380 + ((i * 197) % 520), 1 - i * 0.08]), inst: { k: 'osc', w: 'sine', p: undefined, d: 0.05, a: 0.002, e: 1.5, g, sweep: 2.1 } });
  const creak = (t, d, g = 0.8) => ({ k: 'osc', w: 'saw', p: [120, 175, 140], t, d, a: 0.05, e: 0.8, jit: 0.25, am: [32, 0.9], f: [{ t: 'bp', f: 900, q: 2.5 }], g });

  const sfx = {
    // ---- weapon swings (the hero's normal and heavy attacks; family from S.wtype) ----
    swing_sword: { dur: 0.42, vol: 0.5, var: 3, vj: 0.12, layers: [...sw(700, 2400, 0.24, 1.6), { k: 'modal', p: 2400, t: 0.08, d: 0.3, g: 0.07, m: [[1, 1, 0.22], [1.47, 0.6, 0.18]] }] },
    swing_dagger: { dur: 0.2, vol: 0.45, var: 3, vj: 0.15, layers: sw(1500, 3600, 0.14, 2) },
    swing_twohand: { dur: 0.55, vol: 0.62, var: 3, vj: 0.1, layers: [...sw(280, 1100, 0.44, 1.2), { k: 'noise', c: 'brown', d: 0.4, a: 0.18, e: 2, f: { t: 'lp', f: 320 }, g: 0.6 }] },
    swing_spear: { dur: 0.3, vol: 0.5, var: 3, vj: 0.12, layers: [{ k: 'noise', c: 'pink', d: 0.2, a: 0.05, e: 2.5, f: { t: 'bp', f: [500, 1900], q: 2.4 } }, { k: 'crackle', r: 90, d: 0.12, e: 2, f: { t: 'bp', f: 1200, q: 1 }, g: 0.25 }] },
    swing_mace: { dur: 0.45, vol: 0.55, var: 3, vj: 0.1, layers: [...sw(240, 900, 0.32, 1.4), { k: 'noise', c: 'brown', d: 0.28, a: 0.12, f: { t: 'lp', f: 400 }, g: 0.45 }] },
    swing_rod: { dur: 0.45, vol: 0.45, var: 2, vj: 0.1, layers: [...sw(900, 2000, 0.2, 1.4, 0.8), { k: 'osc', w: 'sine', p: [1800, 2600], vib: [9, 0.4], t: 0.05, d: 0.3, a: 0.05, g: 0.12 }, { k: 'modal', p: 2900, t: 0.1, d: 0.3, g: 0.08, m: [[1, 1, 0.25], [2.01, 0.4, 0.15]] }] },
    swing_staff: { dur: 0.42, vol: 0.5, var: 3, vj: 0.1, layers: [...sw(400, 1300, 0.3, 1), { k: 'osc', w: 'tri', p: [160, 130], t: 0.08, d: 0.2, a: 0.04, g: 0.12 }] },
    swing_book: { dur: 0.36, vol: 0.45, var: 2, vj: 0.12, layers: [{ k: 'seq', notes: [[0, 0, 1], [0.04, 0, 0.8], [0.085, 0, 0.6]], inst: { k: 'noise', c: 'pink', d: 0.035, a: 0.003, e: 2, f: { t: 'hp', f: 1400 } } }, thump(120, 70, 0.1, 0.6, 0.11), { k: 'osc', w: 'sine', p: [1400, 2100], t: 0.12, d: 0.2, a: 0.05, g: 0.1 }] },
    swing_bow: { dur: 0.42, vol: 0.5, var: 3, vj: 0.08, layers: [{ k: 'pluck', p: 110, d: 0.4, b: 0.8, dk: 0.25, g: 0.8 }, thump(190, 90, 0.1, 0.5), { k: 'noise', c: 'white', d: 0.02, a: 0.001, f: { t: 'hp', f: 3000 }, g: 0.5 }, ...sw(2000, 5200, 0.18, 1.8, 0.35).map(L => Object.assign(L, { t: (L.t || 0) + 0.04 }))] },
    swing_knuckle: { dur: 0.2, vol: 0.5, var: 3, vj: 0.15, layers: [...sw(600, 1600, 0.13, 1.5), { k: 'noise', c: 'pink', t: 0.02, d: 0.08, a: 0.01, f: { t: 'bp', f: 2600, q: 0.8 }, am: [60, 0.6], g: 0.25 }] },
    swing_lute: { dur: 0.75, vol: 0.45, var: 2, vj: 0.04, layers: [{ k: 'seq', notes: [[0, 196, 1], [0.018, 247, 0.9], [0.036, 294, 0.85], [0.054, 392, 0.8]], inst: { k: 'pluck', d: 0.7, b: 0.55, dk: 0.6, g: 0.5 } }, ...sw(500, 1200, 0.2, 1, 0.3)] },
    swing_whip: { dur: 0.36, vol: 0.55, var: 3, vj: 0.12, layers: [...sw(800, 3000, 0.2, 1.4, 0.7), { k: 'noise', c: 'white', t: 0.19, d: 0.035, a: 0.001, e: 4, f: { t: 'hp', f: 2200 }, g: 1.6 }, { k: 'crackle', r: 700, t: 0.19, d: 0.03, g: 0.6 }] },
    // ---- combat ----
    hit: { dur: 0.16, vol: 0.62, var: 4, vj: 0.15, pv: 0.06, dist: 1.6, layers: [thump(150, 55, 0.12, 1), { k: 'noise', c: 'pink', d: 0.09, a: 0.001, e: 3, f: { t: 'bp', f: [900, 400], q: 0.9 }, g: 0.9 }, { k: 'noise', c: 'white', d: 0.012, a: 0.0005, f: { t: 'hp', f: 3000 }, g: 0.5 }] },
    crit: { dur: 0.42, vol: 0.75, var: 3, vj: 0.1, dist: 2, layers: [thump(120, 40, 0.24, 1.2), { k: 'noise', c: 'brown', d: 0.2, a: 0.001, e: 2, f: { t: 'lp', f: 1300 }, g: 0.9 }, { k: 'noise', c: 'white', d: 0.06, a: 0.0005, e: 2, f: { t: 'bp', f: 2500, q: 1 }, g: 0.6 }, { k: 'modal', p: 1200, t: 0.004, d: 0.38, g: 0.35, m: [[1, 1, 0.3], [2.4, 0.6, 0.2], [3.9, 0.3, 0.12]] }] },
    block: { dur: 0.5, vol: 0.62, var: 3, vj: 0.08, layers: [{ k: 'modal', p: 380, d: 0.5, g: 0.8, m: [[1, 1, 0.35], [2.76, 0.6, 0.25], [5.4, 0.35, 0.15], [8.93, 0.2, 0.08]] }, { k: 'noise', c: 'white', d: 0.04, a: 0.0005, e: 2, f: { t: 'bp', f: 2000, q: 0.8 }, g: 0.7 }, thump(140, 80, 0.08, 0.6)] },
    parry: { dur: 0.85, vol: 0.62, var: 2, vj: 0.05, layers: [{ k: 'modal', p: 1250, d: 0.8, g: 0.8, m: [[1, 1, 0.6], [1.5, 0.5, 0.5], [2.4, 0.4, 0.4], [3.7, 0.2, 0.3]] }, { k: 'noise', c: 'white', d: 0.35, a: 0.002, e: 1.5, f: { t: 'bp', f: [6000, 3000], q: 1.5 }, g: 0.4 }, { k: 'osc', w: 'sine', p: [2500, 2400], d: 0.7, a: 0.01, g: 0.12 }] },
    guard: { dur: 0.14, vol: 0.3, var: 2, vj: 0.1, layers: [{ k: 'noise', c: 'pink', d: 0.1, a: 0.01, e: 2, f: { t: 'bp', f: 1600, q: 0.8 }, am: [70, 0.5] }, { k: 'modal', p: 900, d: 0.12, g: 0.25, m: [[1, 1, 0.06], [2.7, 0.4, 0.04]] }] },
    dodge: { dur: 0.32, vol: 0.45, var: 3, vj: 0.12, layers: [...sw(400, 1800, 0.26, 0.9), { k: 'noise', c: 'pink', d: 0.22, a: 0.04, f: { t: 'bp', f: 1100, q: 0.6 }, am: [38, 0.7], g: 0.35 }] },
    miss: { dur: 0.16, vol: 0.3, var: 2, vj: 0.15, layers: sw(1800, 900, 0.13, 1.4, 0.8) },
    jump: { dur: 0.22, vol: 0.35, var: 2, vj: 0.1, layers: [...sw(300, 900, 0.18, 0.8), thump(90, 70, 0.06, 0.4)] },
    land: { dur: 0.2, vol: 0.5, var: 3, vj: 0.1, layers: [thump(100, 45, 0.14, 1), { k: 'noise', c: 'brown', d: 0.12, a: 0.002, f: { t: 'lp', f: 500 }, g: 0.7 }, { k: 'noise', c: 'white', d: 0.06, a: 0.003, f: { t: 'hp', f: 2500 }, g: 0.18 }] },
    // ---- footsteps per surface (4 variants each) ----
    step_grass: step([{ k: 'noise', c: 'pink', d: 0.09, a: 0.006, e: 2.5, f: { t: 'bp', f: 2200, q: 0.8 } }, { k: 'crackle', r: 260, d: 0.07, f: { t: 'hp', f: 3500 }, g: 0.35 }, heel(0.3)]),
    step_stone: step([{ k: 'noise', c: 'white', d: 0.03, a: 0.001, e: 3, f: { t: 'bp', f: 3000, q: 1.6 }, g: 0.7 }, { k: 'modal', p: 900, d: 0.06, g: 0.4, m: [[1, 1, 0.03], [2.3, 0.6, 0.02]] }, heel(0.5)], 0.38),
    step_plank: step([{ k: 'modal', p: 210, d: 0.12, g: 0.9, m: [[1, 1, 0.07], [2.3, 0.5, 0.05], [3.9, 0.3, 0.03]] }, { k: 'noise', c: 'pink', d: 0.04, a: 0.002, f: { t: 'bp', f: 900, q: 1 }, g: 0.5 }, heel(0.4)], 0.4),
    step_snow: step([{ k: 'crackle', r: 700, d: 0.15, a: 0.025, e: 1.5, f: { t: 'bp', f: 2500, q: 0.7 }, g: 1 }, { k: 'noise', c: 'pink', d: 0.13, a: 0.02, f: { t: 'lp', f: 1500 }, g: 0.5 }, heel(0.25)]),
    step_water: step([{ k: 'noise', c: 'pink', d: 0.16, a: 0.004, e: 2, f: { t: 'bp', f: [1300, 600], q: 1 } }, bubbles(0.04, 2, 0.25), { k: 'noise', c: 'white', d: 0.08, a: 0.003, f: { t: 'hp', f: 3200 }, g: 0.3 }], 0.4),
    step_ash: step([{ k: 'noise', c: 'brown', d: 0.12, a: 0.008, f: { t: 'lp', f: 700 }, g: 1 }, { k: 'noise', c: 'white', d: 0.07, a: 0.01, f: { t: 'hp', f: 3500 }, g: 0.15 }, heel(0.4)], 0.4),
    step_sand: step([{ k: 'noise', c: 'pink', d: 0.12, a: 0.01, e: 2, f: { t: 'bp', f: 1500, q: 0.6 } }, { k: 'crackle', r: 320, d: 0.1, f: { t: 'bp', f: 4000, q: 0.8 }, g: 0.35 }, heel(0.35)]),
    // ---- items, progress ----
    potion: { dur: 1, vol: 0.5, layers: [bubbles(0, 4, 0.8), { k: 'noise', c: 'pink', t: 0.3, d: 0.1, a: 0.01, f: { t: 'lp', f: 420 }, g: 0.5 }, { k: 'modal', p: 1800, t: 0.34, d: 0.6, g: 0.3, m: [[1, 1, 0.5], [1.5, 0.6, 0.4], [2.0, 0.4, 0.3]] }] },
    heal: { dur: 1.3, vol: 0.45, layers: [bells([1318, 1568, 1976], 0.07, 0.6, 0.6), { k: 'osc', w: 'sine', p: 659, d: 0.9, a: 0.25, e: 1.2, vib: [5, 0.1], g: 0.25 }, shimmer(0.05, 0.9, 0.08)] },
    levelup: { sr: 22050, dur: 2.2, vol: 0.62, duck: 1.6, layers: [bells([587, 740, 880, 1175], 0.09, 1, 0.8), shimmer(0.1, 1.5, 0.12), choir([294, 440, 587], 0.15, 1.7, 0.3), thump(70, 50, 0.45, 0.5)] },
    joblevel: { dur: 1.4, vol: 0.55, duck: 1, layers: [bells([880, 1109, 1319], 0.08, 0.8, 0.8), shimmer(0.08, 0.9, 0.1)] },
    jobchange: { sr: 22050, dur: 2.8, vol: 0.7, duck: 2.6, layers: [thump(55, 38, 1.1, 1.2), { k: 'noise', c: 'brown', d: 0.5, a: 0.003, f: { t: 'lp', f: 220 }, g: 0.8 }, { k: 'seq', t: 0.05, notes: [[0, 147, 1], [0, 220, 0.9], [0, 294, 0.8], [0, 370, 0.6]], inst: { k: 'osc', w: 'saw', d: 1.9, a: 0.15, e: 1.3, f: { t: 'lp', f: [600, 1600, 900] }, g: 0.25 } }, bells([1175, 880, 740, 587, 1175], 0.12, 1.1, 0.5), shimmer(0.3, 2, 0.12)] },
    // ---- skills: chant (a cast bar starts) and one cast per element; impacts land with the VFX ----
    chant: { dur: 0.65, vol: 0.32, layers: [{ k: 'osc', w: 'sine', p: [330, 660], d: 0.55, a: 0.3, e: 1.5, vib: [6, 0.15] }, { k: 'noise', c: 'white', d: 0.55, a: 0.4, f: { t: 'bp', f: 2000, q: 4 }, g: 0.35 }] },
    cast_fire: { dur: 0.65, vol: 0.62, dist: 1.5, layers: [{ k: 'noise', c: 'brown', d: 0.55, a: 0.08, e: 1.5, f: { t: 'lp', f: [300, 1800] }, g: 1.2 }, { k: 'crackle', r: 40, d: 0.55, f: { t: 'bp', f: 3000, q: 0.8 }, g: 0.5 }, { k: 'osc', w: 'saw', p: [80, 140], d: 0.4, a: 0.05, f: { t: 'lp', f: 400 }, g: 0.3 }] },
    cast_water: { dur: 0.75, vol: 0.5, layers: [{ k: 'modal', p: 2100, d: 0.7, g: 0.7, m: [[1, 0.6, 0.5], [2.32, 0.4, 0.4], [3.1, 0.3, 0.3], [4.6, 0.2, 0.2]] }, { k: 'modal', p: 2800, t: 0.05, d: 0.6, g: 0.4, m: [[1, 0.6, 0.4], [2.32, 0.4, 0.3]] }, { k: 'noise', c: 'white', d: 0.45, a: 0.05, f: { t: 'hp', f: 5000 }, g: 0.3 }, { k: 'osc', w: 'sine', p: [1200, 2400], d: 0.3, a: 0.02, g: 0.15 }] },
    cast_wind: { dur: 0.48, vol: 0.55, dist: 2, layers: [{ k: 'osc', w: 'saw', p: 120, jit: 0.5, d: 0.38, a: 0.01, f: { t: 'lp', f: 3000 }, g: 0.5 }, { k: 'crackle', r: 220, d: 0.38, f: { t: 'hp', f: 2000 }, g: 0.9 }, { k: 'noise', c: 'white', d: 0.1, a: 0.002, f: { t: 'hp', f: 3000 }, g: 0.4 }] },
    cast_earth: { dur: 0.85, vol: 0.62, layers: [{ k: 'noise', c: 'brown', d: 0.75, a: 0.1, e: 1.5, f: { t: 'lp', f: [150, 420] }, g: 1.3 }, { k: 'crackle', r: 60, d: 0.55, f: { t: 'bp', f: 800, q: 1 }, g: 0.7 }, thump(52, 44, 0.6, 0.6)] },
    cast_holy: { sr: 22050, dur: 1.25, vol: 0.5, layers: [choir([440, 554, 659], 0, 1.05, 0.5), bells([1760, 1319], 0.1, 0.8, 0.4), shimmer(0.05, 1, 0.12)] },
    cast_shadow: { dur: 0.75, vol: 0.55, layers: [{ k: 'noise', c: 'pink', d: 0.55, a: 0.42, e: 4, f: { t: 'bp', f: [300, 900], q: 1.2 }, g: 1 }, { k: 'seq', notes: [[0, 55, 1], [0, 56.5, 1]], inst: { k: 'osc', w: 'saw', d: 0.65, a: 0.2, e: 1.5, f: { t: 'lp', f: 300 }, g: 0.35 } }, { k: 'noise', c: 'white', d: 0.6, a: 0.2, f: { t: 'bp', f: 1800, q: 3 }, am: [9, 0.7], g: 0.15 }] },
    cast_ghost: { dur: 1.05, vol: 0.45, layers: [{ k: 'osc', w: 'sine', p: [880, 660], vib: [6, 0.6], d: 0.95, a: 0.2, e: 1.3, g: 0.6 }, { k: 'osc', w: 'sine', p: [1320, 990], vib: [5.3, 0.6], d: 0.85, a: 0.25, g: 0.3 }, { k: 'noise', c: 'white', d: 0.85, a: 0.3, f: { t: 'bp', f: 3000, q: 6 }, g: 0.2 }] },
    cast_neutral: { dur: 0.5, vol: 0.45, layers: [{ k: 'osc', w: 'sine', p: [220, 880], d: 0.25, a: 0.02, g: 0.6 }, { k: 'noise', c: 'pink', d: 0.3, a: 0.05, f: { t: 'bp', f: [1500, 4000], q: 1.2 }, g: 0.4 }, { k: 'modal', p: 1400, t: 0.12, d: 0.35, g: 0.3, m: [[1, 1, 0.25], [2.0, 0.4, 0.15]] }] },
    impact_fire: { dur: 0.85, vol: 0.62, var: 2, vj: 0.1, dist: 2.5, layers: [{ k: 'noise', c: 'brown', d: 0.75, a: 0.004, e: 2, f: { t: 'lp', f: [2500, 300] }, g: 1.5 }, thump(70, 35, 0.4, 1), { k: 'crackle', r: 50, d: 0.65, f: { t: 'bp', f: 3000, q: 0.8 }, g: 0.35 }] },
    impact_ice: { dur: 0.55, vol: 0.52, var: 2, vj: 0.12, layers: [{ k: 'crackle', r: 900, d: 0.25, a: 0.001, e: 3, f: { t: 'hp', f: 4000 }, g: 1 }, { k: 'modal', p: 3200, d: 0.5, g: 0.5, m: [[1, 0.5, 0.25], [1.73, 0.4, 0.2], [2.6, 0.3, 0.15], [3.9, 0.2, 0.1]] }, { k: 'noise', c: 'white', d: 0.3, a: 0.002, f: { t: 'hp', f: 6000 }, g: 0.3 }] },
    impact_wind: { dur: 1.35, vol: 0.62, var: 2, vj: 0.1, dist: 2, layers: [{ k: 'crackle', r: 2000, d: 0.12, a: 0.001, e: 3, f: { t: 'hp', f: 1500 }, g: 1.5 }, { k: 'noise', c: 'brown', t: 0.02, d: 1.25, a: 0.01, e: 1.6, f: { t: 'lp', f: [900, 120] }, g: 1.4 }, thump(45, 40, 0.8, 0.6)] },
    impact_holy: { dur: 1.25, vol: 0.5, layers: [{ k: 'modal', p: 880, d: 1.2, g: 0.7, m: [[1, 1, 1], [2, 0.4, 0.7], [3, 0.3, 0.5], [4.1, 0.2, 0.4], [5.4, 0.1, 0.3]] }, shimmer(0.02, 0.9, 0.18), thump(110, 100, 0.4, 0.3)] },
    impact_shadow: { dur: 0.75, vol: 0.55, layers: [thump(60, 30, 0.5, 1), { k: 'noise', c: 'brown', d: 0.6, a: 0.05, f: { t: 'lp', f: 400 }, g: 0.9 }, { k: 'noise', c: 'pink', d: 0.5, a: 0.05, f: { t: 'bp', f: 500, q: 2 }, am: [12, 0.8], g: 0.3 }] },
    impact_poison: { dur: 0.75, vol: 0.45, layers: [{ k: 'noise', c: 'white', d: 0.6, a: 0.03, e: 1.5, f: { t: 'hp', f: 2500 }, g: 0.5 }, bubbles(0.02, 6, 0.4), { k: 'noise', c: 'pink', d: 0.5, a: 0.02, f: { t: 'bp', f: 600, q: 1 }, g: 0.3 }] },
    impact_water: { dur: 0.65, vol: 0.5, var: 2, vj: 0.1, layers: [{ k: 'noise', c: 'pink', d: 0.5, a: 0.005, e: 2, f: { t: 'bp', f: [1500, 500], q: 0.8 }, g: 1 }, { k: 'noise', c: 'white', d: 0.3, a: 0.004, f: { t: 'hp', f: 4000 }, g: 0.4 }, bubbles(0.1, 4, 0.3)] },
    // ---- monsters and the hero ----
    boss_roar: { dur: 1.9, vol: 0.78, duck: 1.6, dist: 3, layers: [{ k: 'voice', p: [95, 110, 70], jit: 0.25, v: ['a', 'o', 'u'], d: 1.75, a: 0.15, e: 1.2, g: 1.2 }, { k: 'osc', w: 'saw', p: 48, jit: 0.3, d: 1.6, a: 0.2, f: { t: 'lp', f: 400 }, g: 0.7 }, { k: 'noise', c: 'brown', d: 1.6, a: 0.2, f: { t: 'lp', f: 500 }, g: 0.6 }] },
    mob_hurt: { dur: 0.28, vol: 0.4, var: 3, vj: 0.25, dist: 1.5, layers: [{ k: 'voice', p: [260, 180], jit: 0.3, v: ['e', 'a'], d: 0.24, a: 0.01, e: 1.5 }, { k: 'noise', c: 'pink', d: 0.1, a: 0.002, f: { t: 'bp', f: 1200, q: 1 }, g: 0.3 }] },
    mob_death: { dur: 0.8, vol: 0.5, var: 3, vj: 0.2, layers: [{ k: 'voice', p: [220, 90], jit: 0.2, v: ['a', 'o', 'u'], d: 0.55, a: 0.02, e: 1.3, g: 0.8 }, thump(90, 40, 0.3, 0.8, 0.3), { k: 'noise', c: 'pink', t: 0.3, d: 0.42, a: 0.02, f: { t: 'lp', f: 1500 }, g: 0.5 }] },
    mob_swing: { dur: 0.28, vol: 0.32, var: 2, vj: 0.15, layers: sw(350, 1200, 0.24, 1.1) },
    slam: { dur: 0.95, vol: 0.72, dist: 2, layers: [thump(60, 30, 0.75, 1.4), { k: 'noise', c: 'brown', d: 0.75, a: 0.003, e: 2, f: { t: 'lp', f: [800, 150] }, g: 1.2 }, { k: 'crackle', r: 80, d: 0.4, f: { t: 'bp', f: 700, q: 1 }, g: 0.4 }] },
    hero_hurt: { dur: 0.2, vol: 0.55, var: 3, vj: 0.12, layers: [thump(130, 60, 0.1, 1), { k: 'noise', c: 'pink', d: 0.08, a: 0.002, f: { t: 'bp', f: 700, q: 1 }, g: 0.7 }, { k: 'noise', c: 'pink', d: 0.06, a: 0.004, f: { t: 'bp', f: 2500, q: 1 }, g: 0.25 }, { k: 'voice', p: [180, 140], v: ['u'], d: 0.13, a: 0.01, g: 0.3 }] },
    hero_death: { sr: 22050, dur: 3.1, vol: 0.7, duck: 3, layers: [{ k: 'modal', p: 98, d: 3, g: 1, m: [[1, 1, 2.6], [2.0, 0.6, 2], [2.76, 0.4, 1.5], [4.1, 0.25, 1], [5.4, 0.15, 0.7]] }, { k: 'osc', w: 'saw', p: [73, 65], d: 2.7, a: 0.3, e: 1.2, f: { t: 'lp', f: 400 }, g: 0.3 }, { k: 'voice', p: [147, 131], v: ['o', 'u'], d: 2.4, a: 0.4, e: 1.2, vib: [4.5, 0.15], g: 0.3 }] },
    // ---- interface (P5 calls these from the window and button code) ----
    ui_open: { dur: 0.18, vol: 0.35, layers: [{ k: 'noise', c: 'pink', d: 0.11, a: 0.03, f: { t: 'bp', f: [1500, 3000], q: 1 }, g: 0.5 }, { k: 'modal', p: 1050, t: 0.02, d: 0.15, g: 0.5, m: [[1, 1, 0.12], [2.6, 0.3, 0.06]] }] },
    ui_close: { dur: 0.16, vol: 0.32, layers: [{ k: 'noise', c: 'pink', d: 0.09, a: 0.02, f: { t: 'bp', f: [3000, 1200], q: 1 }, g: 0.5 }, { k: 'modal', p: 800, t: 0.03, d: 0.12, g: 0.5, m: [[1, 1, 0.08], [2.6, 0.3, 0.05]] }] },
    ui_click: { dur: 0.06, vol: 0.3, var: 2, vj: 0.05, layers: [{ k: 'modal', p: 1600, d: 0.06, g: 1, m: [[1, 1, 0.035], [2.4, 0.4, 0.02]] }, { k: 'noise', c: 'white', d: 0.01, a: 0.0005, f: { t: 'hp', f: 3000 }, g: 0.4 }] },
    ui_error: { dur: 0.26, vol: 0.35, layers: [{ k: 'seq', notes: [[0, 180, 1], [0.11, 160, 1]], inst: { k: 'osc', w: 'sq', d: 0.085, a: 0.004, e: 1, f: { t: 'lp', f: 900 }, g: 0.5 } }, { k: 'seq', notes: [[0, 90, 1], [0.11, 80, 1]], inst: { k: 'osc', w: 'sine', d: 0.09, a: 0.004, e: 1, g: 0.4 } }] },
    // ---- world ----
    warp: { dur: 1.35, vol: 0.5, layers: [{ k: 'noise', c: 'pink', d: 1.15, a: 0.5, e: 1.5, f: { t: 'bp', f: [400, 3000], q: 1.5 } }, { k: 'osc', w: 'sine', p: [300, 1200], vib: [7, 0.3], d: 1, a: 0.3, g: 0.3 }, bells([1760, 2093, 2349, 2637, 3136], 0.1, 0.5, 0.15), thump(80, 70, 1, 0.3)] },
    door: { dur: 0.9, vol: 0.5, var: 2, vj: 0.1, layers: [creak(0, 0.5), thump(90, 60, 0.22, 1, 0.55), { k: 'noise', c: 'pink', t: 0.55, d: 0.15, a: 0.002, f: { t: 'lp', f: 600 }, g: 0.6 }] },
    chest: { dur: 1.3, vol: 0.5, layers: [creak(0, 0.35, 0.6), thump(110, 70, 0.15, 0.8, 0.36), { k: 'modal', p: 240, t: 0.36, d: 0.2, g: 0.4, m: [[1, 1, 0.1], [2.3, 0.4, 0.06]] }, bells([1568, 2349, 3136], 0.07, 0.6, 0.35), shimmer(0.45, 0.8, 0.1)] },
    pickup: { dur: 0.3, vol: 0.38, var: 2, vj: 0.06, layers: [{ k: 'pluck', p: 880, d: 0.25, b: 0.7, dk: 0.2, g: 0.8 }, { k: 'osc', w: 'sine', p: [1320, 1760], d: 0.08, a: 0.003, g: 0.3 }] },
    coin: { dur: 0.42, vol: 0.38, var: 3, vj: 0.08, layers: [{ k: 'seq', notes: [[0, 2600, 1], [0.07, 3100, 0.8]], inst: { k: 'modal', d: 0.35, g: 0.8, m: [[1, 1, 0.25], [1.38, 0.7, 0.2], [2.1, 0.5, 0.15], [2.9, 0.3, 0.1]] } }] },
    rare: { dur: 1.3, vol: 0.5, layers: [bells([784, 1175, 1568, 1976], 0.06, 0.8, 0.7), shimmer(0.05, 1.1, 0.12)] },
    quest_new: { dur: 0.85, vol: 0.45, layers: [{ k: 'seq', notes: [[0, 294, 1], [0.18, 440, 1]], inst: { k: 'osc', w: 'saw', d: 0.4, a: 0.04, e: 1.5, f: { t: 'lp', f: 1400 }, g: 0.4 } }, bell(1760, 0.5, 0.25)] },
    quest_done: { sr: 22050, dur: 1.9, vol: 0.58, duck: 1.6, layers: [bells([587, 880, 740, 1175], 0.12, 1, 0.7), choir([294, 370, 440], 0.4, 1.3, 0.3), thump(70, 55, 0.3, 0.5), thump(70, 55, 0.3, 0.5, 0.4)] },
    waystone: { sr: 22050, dur: 2.4, vol: 0.58, duck: 2, layers: [{ k: 'modal', p: 196, d: 2.3, g: 1, m: [[1, 1, 2.2], [2, 0.5, 1.6], [3, 0.3, 1], [4.2, 0.2, 0.7]] }, { k: 'noise', c: 'brown', d: 1, a: 0.2, f: { t: 'lp', f: [300, 1400] }, g: 0.7 }, shimmer(0.2, 1.6, 0.1)] },
    victory: { dur: 1.6, vol: 0.55, duck: 1.4, layers: [{ k: 'seq', notes: [[0, 294, 0.8], [0.15, 440, 0.9], [0.3, 587, 1]], inst: { k: 'osc', w: 'saw', d: 0.9, a: 0.03, e: 1.4, f: { t: 'lp', f: [900, 2200, 1200] }, g: 0.35 } }, thump(65, 45, 0.6, 0.8), bell(1175, 0.8, 0.25)] },
    equip: { dur: 0.15, vol: 0.4, var: 3, vj: 0.12, layers: [{ k: 'noise', c: 'pink', d: 0.06, a: 0.003, f: { t: 'bp', f: 1800, q: 1 }, g: 0.7 }, { k: 'modal', p: 1400, d: 0.12, g: 0.4, m: [[1, 1, 0.08], [2.7, 0.6, 0.05]] }, { k: 'crackle', r: 200, d: 0.08, f: { t: 'bp', f: 3000, q: 1 }, g: 0.3 }] },
    // ---- ambient events (scheduled by the ambient beds) ----
    a_drip: { dur: 0.3, vol: 0.3, var: 4, vj: 0.4, layers: [{ k: 'osc', w: 'sine', p: [1400, 2300], d: 0.05, a: 0.001, e: 3 }, { k: 'modal', p: 1800, d: 0.25, g: 0.35, m: [[1, 1, 0.12]] }] },
    a_gull: { dur: 0.9, vol: 0.25, var: 2, vj: 0.15, layers: [{ k: 'seq', notes: [[0, 1300, 1], [0.32, 1200, 0.8], [0.58, 1100, 0.6]], inst: { k: 'voice', v: ['i', 'e'], d: 0.26, a: 0.03, e: 1.2, vib: [14, 1.2], sweep: 0.7, g: 0.7 } }] },
    a_crackle: { dur: 0.45, vol: 0.32, var: 3, layers: [{ k: 'crackle', r: 60, d: 0.4, f: { t: 'bp', f: 2500, q: 0.8 } }, { k: 'crackle', r: 15, d: 0.4, f: { t: 'bp', f: 900, q: 1 }, g: 0.6 }] },
    a_murmur: { dur: 0.8, vol: 0.3, var: 6, vj: 0.4, layers: [{ k: 'voice', p: [150, 175, 135], jit: 0.12, v: ['a', 'e', 'o', 'i', 'u'], d: 0.75, a: 0.05, e: 0.8, am: [5.5, 0.75], f: { t: 'lp', f: 1300, nv: true }, g: 1 }] },
    a_bird: { dur: 0.4, vol: 0.2, var: 3, vj: 0.3, layers: [{ k: 'seq', notes: [[0, 2800, 1], [0.1, 3400, 0.8], [0.19, 3000, 0.7]], inst: { k: 'osc', w: 'sine', d: 0.07, a: 0.004, e: 1.3, sweep: 1.4, g: 0.8 } }] },
    a_frog: { dur: 0.4, vol: 0.28, var: 2, vj: 0.2, layers: [{ k: 'voice', p: [130, 118], v: ['o', 'u'], d: 0.32, a: 0.01, e: 1, am: [26, 1], g: 1 }] },
    a_wisp: { sr: 22050, dur: 1.6, vol: 0.22, var: 3, vj: 0.3, layers: [{ k: 'osc', w: 'sine', p: [700, 1100, 800], vib: [5, 0.8], d: 1.45, a: 0.35, e: 1.2, g: 0.5 }, { k: 'noise', c: 'white', d: 1.45, a: 0.5, f: { t: 'bp', f: 2500, q: 8 }, g: 0.35 }] },
    a_creak: { dur: 0.7, vol: 0.2, var: 2, vj: 0.2, layers: [creak(0, 0.6, 1)] },
    a_chime: { sr: 22050, dur: 1.8, vol: 0.18, var: 3, vj: 0.25, layers: [bells([2093, 2637, 3136], 0.13, 1, 0.6)] },
    a_hammer: { dur: 0.6, vol: 0.25, var: 2, vj: 0.06, layers: [{ k: 'modal', p: 1100, d: 0.55, g: 1, m: [[1, 1, 0.4], [2.4, 0.5, 0.3], [3.6, 0.35, 0.2], [5.1, 0.2, 0.15]] }, thump(160, 90, 0.06, 0.5)] },
    a_gust: { sr: 16000, dur: 3, vol: 0.32, var: 2, vj: 0.2, layers: [{ k: 'noise', c: 'pink', d: 2.9, a: 1.1, e: 1.3, f: { t: 'bp', f: [450, 950, 400], q: 1.2 } }, { k: 'noise', c: 'white', d: 2.6, a: 1.2, e: 1.5, f: { t: 'bp', f: [1800, 2600, 1600], q: 4 }, g: 0.15 }] },
    a_wave: { sr: 16000, dur: 4, vol: 0.3, var: 2, vj: 0.15, layers: [{ k: 'noise', c: 'pink', d: 3.9, a: 1.3, e: 1.5, f: { t: 'lp', f: [500, 1800, 600] } }, { k: 'noise', c: 'white', t: 0.8, d: 3, a: 1, e: 1.6, f: { t: 'hp', f: 2500 }, g: 0.3 }] },
    a_bubble: { dur: 0.3, vol: 0.25, var: 3, vj: 0.3, layers: [bubbles(0, 2, 0.8), { k: 'noise', c: 'brown', d: 0.1, a: 0.01, f: { t: 'lp', f: 400 }, g: 0.4 }] },
    // ---- instrument hits for the music (played through the music bus) ----
    i_frame: { dur: 0.4, vol: 1, var: 3, vj: 0.03, layers: [thump(95, 68, 0.35, 1), { k: 'noise', c: 'pink', d: 0.08, a: 0.001, f: { t: 'bp', f: 420, q: 0.8 }, g: 0.45 }, { k: 'noise', c: 'white', d: 0.02, a: 0.0005, f: { t: 'bp', f: 2200, q: 1 }, g: 0.15 }] },
    i_taiko: { sr: 22050, dur: 1.2, vol: 1, var: 2, vj: 0.03, layers: [{ k: 'osc', w: 'sine', p: [60, 42], d: 1.15, a: 0.002, e: 1.6, g: 1.3 }, { k: 'noise', c: 'brown', d: 0.3, a: 0.001, f: { t: 'lp', f: 300 }, g: 0.7 }, { k: 'noise', c: 'pink', d: 0.015, a: 0.0005, f: { t: 'bp', f: 1200, q: 1 }, g: 0.3 }] },
    i_shaker: { dur: 0.11, vol: 1, var: 3, layers: [{ k: 'noise', c: 'white', d: 0.1, a: 0.015, e: 2, f: { t: 'hp', f: 5000 } }] },
    i_anvil: { dur: 0.7, vol: 1, var: 2, vj: 0.02, layers: [{ k: 'modal', p: 1480, d: 0.65, g: 1, m: [[1, 1, 0.5], [2.4, 0.5, 0.35], [3.6, 0.35, 0.25], [5.1, 0.2, 0.18]] }, thump(180, 100, 0.05, 0.5)] },
    i_bell: { sr: 22050, dur: 3.6, vol: 1, layers: [{ k: 'modal', p: 440, d: 3.5, g: 1, m: [[0.5, 0.5, 3.2], [1, 1, 2.8], [1.19, 0.35, 2], [1.5, 0.3, 1.8], [2.0, 0.25, 1.4], [2.74, 0.12, 0.9]] }] },
    i_chime: { dur: 2, vol: 1, layers: [{ k: 'modal', p: 880, d: 1.9, g: 1, m: [[1, 1, 1.6], [2.76, 0.25, 0.9], [5.4, 0.1, 0.4]] }] },
  };

  // Plucked instruments (rendered per root note by audio.js: p is filled in).
  const plucks = {
    lyre: { dur: 1.7, layers: [{ k: 'pluck', d: 1.65, b: 0.4, dk: 1.5, f: { t: 'lp', f: 3200, nv: true } }] },
    harp: { dur: 2.2, layers: [{ k: 'pluck', d: 2.15, b: 0.5, dk: 2, f: { t: 'lp', f: 4200, nv: true } }] },
    bass: { dur: 1.3, layers: [{ k: 'pluck', d: 1.25, b: 0.25, dk: 1, f: { t: 'lp', f: 900, nv: true } }] },
  };

  // Map an old core.js Sfx method to an id, with per-context overrides (the wrapped function that is running).
  const alias = {
    hit: 'hit', crit: 'crit', miss: 'miss', swing: '@swing', bow: 'swing_bow', hurt: 'hero_hurt', kill: 'mob_death',
    cast: 'chant', fire: 'impact_fire', zap: 'impact_wind', heal: 'heal', drink: 'potion', pickup: 'pickup', coin: 'coin',
    rare: 'rare', equip: 'equip', level: 'levelup', warp: 'warp', slam: 'slam', boss: 'boss_roar', victory: 'victory',
    death: 'hero_death', click: 'ui_click',
  };
  const ctx = {
    strike: { crit: 'parry', equip: 'block' },          // mobStrike: a parry (Sfx.crit) or a block (Sfx.equip)
    dodge: { swing: 'dodge' },                          // actDodge
    exp: { level: null },                               // gainExp plays levelup / joblevel itself
    job: { victory: 'jobchange' },                      // jobChange
    skill: { cast: null },                              // execSkill plays cast_<element> itself
    obj: { level: 'waystone' },                         // useObj: a Waystone kindled
    chest: { rare: 'chest' },                           // chestOpen
    quest: { level: 'quest_done' },                     // questComplete
    qnew: { rare: 'quest_new' },                        // questAccept
  };
  const swingFamily = { fist: 'knuckle', katar: 'dagger', axe: 'mace' };   // S.wtype -> swing_<family>
  // GFX.onFx flipbook ids -> the element impact they carry
  const flips = { fire_burst: 'impact_fire', ice_shatter: 'impact_ice', lightning_strike: 'impact_wind', lightning_impact: 'impact_wind', holy_column: 'impact_holy', shadow_smoke: 'impact_shadow', poison_cloud: 'impact_poison', water_splash: 'impact_water' };
  const elemImpact = { fire: 'impact_fire', water: 'impact_ice', wind: 'impact_wind', holy: 'impact_holy', shadow: 'impact_shadow', ghost: 'impact_shadow', poison: 'impact_poison', earth: 'slam' };
  // look.floor -> footstep surface (used only when GFX.onFootstep is missing)
  const floors = { grass: 'grass', flag: 'stone', rock: 'stone', carved: 'stone', cloud: 'stone', basalt: 'stone', snow: 'snow', mud: 'water', ash: 'ash', dirt: 'plank', plank: 'plank', sand: 'sand' };

  // ---- music ----
  const music = {
    title: { bpm: 60, B: 4, root: 50, scale: 'aeolian', prog: [0, 5, 3, 4], cb: 2, verb: 0.55, layers: [
      { i: 'choir', pat: 'pad', oct: 0, v: 0.1, vowel: 'o' }, { i: 'drone', pat: 'drone', oct: -1, v: 0.1, bars: 8 },
      { i: 'harp', pat: 'arp', oct: 1, rate: 2, dens: 0.55, v: 0.2, style: 'updown' }, { i: 'flute', pat: 'mel', oct: 2, v: 0.13, p: 0.9, durs: [1, 1, 2, 0.5, 0.5, 1.5] },
      { i: 'taiko', pat: 'perc', hits: 'X.......', every: 2, v: 0.32 }, { i: 'bell', pat: 'toll', bars: 8, oct: 0, v: 0.09 }] },
    town: { bpm: 96, B: 3, root: 55, scale: 'dorian', prog: [0, 6, 3, 0, 0, 6, 4, 4], cb: 1, verb: 0.3, layers: [
      { i: 'pad', pat: 'pad', oct: 0, v: 0.05, bars: 2 }, { i: 'lyre', pat: 'arp', oct: 1, rate: 2, dens: 0.8, v: 0.2, style: 'up' },
      { i: 'fiddle', pat: 'mel', oct: 1, v: 0.1, p: 0.8, durs: [0.5, 0.5, 1, 1, 0.5, 1.5] }, { i: 'frame', pat: 'perc', hits: 'X.o.x.', v: 0.3 },
      { i: 'bass', pat: 'bass', oct: -1, v: 0.24 }, { i: 'shaker', pat: 'perc', hits: '..o..o', v: 0.08 }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X..x..', v: 0.3 }, { i: 'frame', pat: 'perc', hits: 'x?x?x?', v: 0.18 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.14 }] },
    fields: { bpm: 78, B: 4, root: 57, scale: 'aeolian', prog: [0, 5, 6, 4], cb: 2, verb: 0.4, layers: [
      { i: 'pad', pat: 'pad', oct: 0, v: 0.07 }, { i: 'harp', pat: 'arp', oct: 1, rate: 2, dens: 0.7, v: 0.19, style: 'updown' },
      { i: 'flute', pat: 'mel', oct: 1, v: 0.13, p: 0.85, durs: [1, 0.5, 0.5, 1, 2, 1.5, 0.5] }, { i: 'frame', pat: 'perc', hits: 'X...o.x.', v: 0.2 },
      { i: 'bass', pat: 'bass', oct: -1, v: 0.2 }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X...x...X.x.x...', v: 0.32 }, { i: 'frame', pat: 'perc', hits: '..x...x...x..xx.', v: 0.18 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.14 }] },
    wood: { bpm: 64, B: 4, root: 52, scale: 'dorian', prog: [0, 3, 0, 6], cb: 2, verb: 0.5, layers: [
      { i: 'drone', pat: 'drone', oct: -1, v: 0.09, bars: 8 }, { i: 'choir', pat: 'pad', oct: 0, v: 0.06, vowel: 'u' },
      { i: 'harp', pat: 'arp', oct: 1, rate: 1, dens: 0.5, v: 0.2, style: 'rand' }, { i: 'flute', pat: 'mel', oct: 1, v: 0.12, p: 0.7, durs: [2, 1, 1, 1.5, 0.5, 2] }],
      combat: [{ i: 'frame', pat: 'perc', hits: 'X.x.o.x.X.x.o.xx', v: 0.22 }, { i: 'taiko', pat: 'perc', hits: 'X.......X.....x.', v: 0.3 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.12 }] },
    keep: { bpm: 58, B: 4, root: 48, scale: 'phrygian', prog: [0, 1, 0, 6], cb: 2, verb: 0.6, layers: [
      { i: 'choir', pat: 'pad', oct: 0, v: 0.09, vowel: 'a' }, { i: 'horn', pat: 'pad', oct: -1, v: 0.05, bars: 2 },
      { i: 'drone', pat: 'drone', oct: -1, v: 0.08, bars: 8 }, { i: 'bell', pat: 'toll', bars: 4, oct: -1, v: 0.1 },
      { i: 'fiddle', pat: 'mel', oct: 1, v: 0.09, p: 0.6, durs: [1.5, 0.5, 1, 1, 2, 2] }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X...X...X.x.X...', v: 0.34 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.14 }] },
    coast: { bpm: 70, B: 4, root: 54, scale: 'aeolian', prog: [0, 5, 2, 6], cb: 2, verb: 0.55, layers: [
      { i: 'pad', pat: 'pad', oct: 0, v: 0.08 }, { i: 'harp', pat: 'arp', oct: 1, rate: 2, dens: 0.6, v: 0.18, style: 'updown' },
      { i: 'fiddle', pat: 'mel', oct: 1, v: 0.1, p: 0.75, durs: [2, 1, 1, 1, 1, 2] }, { i: 'chime', pat: 'toll', bars: 4, oct: 1, v: 0.06 },
      { i: 'frame', pat: 'perc', hits: 'X.......o.......', v: 0.18 }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X...x...X...x.x.', v: 0.3 }, { i: 'frame', pat: 'perc', hits: '..x...x...x...xx', v: 0.18 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.13 }] },
    swamp: { bpm: 56, B: 4, root: 47, scale: 'phrygian', prog: [0, 1, 0, 4], cb: 2, verb: 0.5, layers: [
      { i: 'drone', pat: 'drone', oct: 0, v: 0.1, bars: 8 }, { i: 'pad', pat: 'pad', oct: 0, v: 0.05, detune: 18 },
      { i: 'bass', pat: 'arp', oct: 0, rate: 1, dens: 0.35, v: 0.2, style: 'rand' }, { i: 'flute', pat: 'mel', oct: 1, v: 0.08, p: 0.4, durs: [2, 2, 1, 1, 2] },
      { i: 'frame', pat: 'perc', hits: '..o...o.', v: 0.14 }],
      combat: [{ i: 'frame', pat: 'perc', hits: 'X.o.x.o.X.o.x.ox', v: 0.22 }, { i: 'taiko', pat: 'perc', hits: 'X.......x.......', v: 0.3 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.12 }] },
    mines: { bpm: 92, B: 4, root: 50, scale: 'harmonic', prog: [0, 0, 5, 4], cb: 1, verb: 0.45, layers: [
      { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.17 }, { i: 'anvil', pat: 'perc', hits: 'X...x...X...x.x.', v: 0.08 },
      { i: 'horn', pat: 'pad', oct: -1, v: 0.05, bars: 2 }, { i: 'frame', pat: 'perc', hits: 'x.o.x.o.', v: 0.18 },
      { i: 'fiddle', pat: 'mel', oct: 1, v: 0.09, p: 0.5, durs: [1, 0.5, 0.5, 1, 1] }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X..xX..xX..xX.xx', v: 0.3 }, { i: 'shaker', pat: 'perc', hits: 'oooooooooooooooo', v: 0.06 }] },
    bifrost: { bpm: 72, B: 4, root: 57, scale: 'lydian', prog: [0, 1, 0, 4], cb: 2, verb: 0.65, layers: [
      { i: 'choir', pat: 'pad', oct: 0, v: 0.09, vowel: 'a' }, { i: 'chime', pat: 'arp', oct: 1, rate: 2, dens: 0.55, v: 0.07, style: 'updown' },
      { i: 'harp', pat: 'arp', oct: 0, rate: 1, dens: 0.6, v: 0.16, style: 'up' }, { i: 'flute', pat: 'mel', oct: 1, v: 0.13, p: 0.8, durs: [1, 1, 2, 1, 1, 2] }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X...x...X...x.x.', v: 0.3 }, { i: 'frame', pat: 'perc', hits: '..x...x...x...x.', v: 0.18 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.12 }] },
    throne: { bpm: 80, B: 4, root: 49, scale: 'phrygian', prog: [0, 1, 6, 0], cb: 2, verb: 0.55, layers: [
      { i: 'horn', pat: 'pad', oct: -1, v: 0.07 }, { i: 'choir', pat: 'pad', oct: 0, v: 0.07, vowel: 'o' },
      { i: 'taiko', pat: 'perc', hits: 'X.......x...o...', v: 0.3 }, { i: 'drone', pat: 'drone', oct: -1, v: 0.08, bars: 8 },
      { i: 'fiddle', pat: 'mel', oct: 1, v: 0.1, p: 0.7, durs: [1, 1, 0.5, 0.5, 1, 2] }],
      combat: [{ i: 'frame', pat: 'perc', hits: 'x?x?x?x?x?x?x?x?', v: 0.16 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.14 }] },
    helheim: { bpm: 52, B: 4, root: 46, scale: 'phrygian', prog: [0, 1, 0, 6], cb: 4, verb: 0.7, layers: [
      { i: 'choir', pat: 'pad', oct: 0, v: 0.09, vowel: 'u' }, { i: 'drone', pat: 'drone', oct: -1, v: 0.1, bars: 8 },
      { i: 'bell', pat: 'toll', bars: 4, oct: -1, v: 0.09 }, { i: 'flute', pat: 'mel', oct: 1, v: 0.07, p: 0.35, durs: [2, 2, 1, 3] }],
      combat: [{ i: 'taiko', pat: 'perc', hits: 'X.......X...x...', v: 0.32 }, { i: 'frame', pat: 'perc', hits: '..o...o...o...ox', v: 0.16 }, { i: 'bass', pat: 'ost', oct: -1, rate: 2, v: 0.12 }] },
    caves: { bpm: 54, B: 4, root: 40, scale: 'aeolian', prog: [0, 5, 0, 3], cb: 4, verb: 0.75, layers: [
      { i: 'drone', pat: 'drone', oct: 0, v: 0.1, bars: 8 }, { i: 'harp', pat: 'arp', oct: 2, rate: 1, dens: 0.3, v: 0.13, style: 'rand' },
      { i: 'pad', pat: 'pad', oct: 1, v: 0.04, vowel: 'u' }],
      combat: [{ i: 'frame', pat: 'perc', hits: 'X.x.o.x.X.x.o.xx', v: 0.2 }, { i: 'taiko', pat: 'perc', hits: 'X.......X.......', v: 0.3 }, { i: 'bass', pat: 'ost', oct: 0, rate: 2, v: 0.12 }] },
    interiors: { bpm: 76, B: 3, root: 55, scale: 'mixolydian', prog: [0, 6, 3, 0], cb: 1, verb: 0.2, layers: [
      { i: 'lyre', pat: 'arp', oct: 0, rate: 2, dens: 0.75, v: 0.18, style: 'up' }, { i: 'flute', pat: 'mel', oct: 1, v: 0.09, p: 0.6, durs: [1, 0.5, 0.5, 1.5, 1.5] },
      { i: 'bass', pat: 'bass', oct: -1, v: 0.16 }, { i: 'pad', pat: 'pad', oct: 0, v: 0.04, bars: 2 }] },
    boss: { bpm: 128, B: 4, root: 50, scale: 'phrygian', prog: [0, 1, 0, 6], cb: 1, verb: 0.4, layers: [
      { i: 'taiko', pat: 'perc', hits: 'X...x.x.X...x.xx', v: 0.34 }, { i: 'frame', pat: 'perc', hits: '?x?x?x?x?x?x?x?x', v: 0.13 },
      { i: 'bass', pat: 'ost', oct: -1, rate: 4, v: 0.14 }, { i: 'horn', pat: 'pad', oct: -1, v: 0.08 },
      { i: 'choir', pat: 'pad', oct: 0, v: 0.07, vowel: 'a' }, { i: 'fiddle', pat: 'mel', oct: 1, v: 0.1, p: 0.95, durs: [0.5, 0.5, 1, 0.5, 0.5, 1] }],
      combat: [{ i: 'shaker', pat: 'perc', hits: 'oooooooooooooooo', v: 0.06 }] },
  };

  // ---- ambient beds (10 s seamless loops) and their scattered events ----
  const ambient = {
    town: { vol: 0.5, bed: [{ c: 'pink', f: { t: 'lp', f: 500 }, g: 0.5, lfo: [2, 0.3] }], ev: [{ s: 'a_murmur', every: [0.4, 1.6], v: [0.25, 0.6], pitch: [0.7, 1.4] }, { s: 'a_hammer', every: [6, 14], v: [0.2, 0.4] }, { s: 'a_bird', every: [8, 20], v: [0.25, 0.5] }] },
    harbor: { vol: 0.5, bed: [{ c: 'pink', f: { t: 'lp', f: 900 }, g: 0.6, lfo: [2, 0.7] }, { c: 'white', f: { t: 'hp', f: 3000 }, g: 0.08, lfo: [2, 0.6] }], ev: [{ s: 'a_murmur', every: [0.8, 2.6], v: [0.2, 0.45], pitch: [0.7, 1.4] }, { s: 'a_gull', every: [7, 16], v: [0.3, 0.6] }, { s: 'a_creak', every: [6, 12], v: [0.3, 0.5] }] },
    wind: { vol: 0.55, bed: [{ c: 'pink', f: { t: 'bp', f: 380, q: 0.7 }, g: 1, lfo: [3, 0.5] }, { c: 'white', f: { t: 'bp', f: 1400, q: 3 }, g: 0.12, lfo: [2, 0.8] }], ev: [{ s: 'a_gust', every: [5, 11], v: [0.4, 0.8] }, { s: 'a_bird', every: [10, 24], v: [0.15, 0.3] }] },
    forest: { vol: 0.5, bed: [{ c: 'pink', f: { t: 'lp', f: 1100 }, g: 0.5, lfo: [3, 0.4] }, { c: 'white', f: { t: 'hp', f: 4000 }, g: 0.05, lfo: [5, 0.7] }], ev: [{ s: 'a_bird', every: [2.5, 7], v: [0.3, 0.7], pitch: [0.8, 1.25] }, { s: 'a_creak', every: [8, 18], v: [0.2, 0.4] }, { s: 'a_gust', every: [10, 20], v: [0.2, 0.4] }] },
    sea: { vol: 0.6, bed: [{ c: 'pink', f: { t: 'lp', f: 900 }, g: 1, lfo: [2, 0.8] }, { c: 'white', f: { t: 'hp', f: 3000 }, g: 0.12, lfo: [2, 0.7] }], ev: [{ s: 'a_wave', every: [5, 9], v: [0.4, 0.8] }, { s: 'a_gull', every: [8, 18], v: [0.3, 0.6] }] },
    swamp: { vol: 0.5, bed: [{ c: 'brown', f: { t: 'lp', f: 350 }, g: 0.8, lfo: [1, 0.3] }, { c: 'white', f: { t: 'bp', f: 4200, q: 6 }, g: 0.04, lfo: [7, 0.8] }], ev: [{ s: 'a_frog', every: [1.5, 5], v: [0.3, 0.7], pitch: [0.8, 1.3] }, { s: 'a_bubble', every: [2, 6], v: [0.3, 0.6] }] },
    drips: { vol: 0.5, verb: 0.55, bed: [{ c: 'brown', f: { t: 'lp', f: 220 }, g: 0.6, lfo: [1, 0.2] }, { c: 'pink', f: { t: 'bp', f: 800, q: 0.5 }, g: 0.08 }], ev: [{ s: 'a_drip', every: [0.6, 2.4], v: [0.3, 0.8], pitch: [0.7, 1.5] }] },
    fire: { vol: 0.5, bed: [{ c: 'brown', f: { t: 'lp', f: 260 }, g: 0.7, lfo: [3, 0.25] }, { c: 'pink', f: { t: 'bp', f: 1200, q: 0.8 }, g: 0.12, lfo: [5, 0.5] }], ev: [{ s: 'a_crackle', every: [0.15, 0.8], v: [0.2, 0.6] }] },
    wisps: { vol: 0.5, verb: 0.5, bed: [{ c: 'pink', f: { t: 'bp', f: 600, q: 1 }, g: 0.5, lfo: [1, 0.7] }, { c: 'brown', f: { t: 'lp', f: 160 }, g: 0.5 }], ev: [{ s: 'a_wisp', every: [3, 8], v: [0.3, 0.7], pitch: [0.7, 1.3] }, { s: 'a_gust', every: [9, 18], v: [0.2, 0.4] }] },
    sky: { vol: 0.5, verb: 0.5, bed: [{ c: 'pink', f: { t: 'bp', f: 520, q: 0.7 }, g: 0.7, lfo: [2, 0.6] }, { c: 'white', f: { t: 'bp', f: 2500, q: 0.6 }, g: 0.06, lfo: [3, 0.6] }], ev: [{ s: 'a_chime', every: [4, 10], v: [0.3, 0.7], pitch: [0.8, 1.2] }, { s: 'a_gust', every: [6, 12], v: [0.3, 0.6] }] },
    forge: { vol: 0.5, bed: [{ c: 'brown', f: { t: 'lp', f: 260 }, g: 0.7, lfo: [3, 0.25] }, { c: 'pink', f: { t: 'bp', f: 1200, q: 0.8 }, g: 0.1, lfo: [5, 0.5] }], ev: [{ s: 'a_hammer', every: [1.4, 4], v: [0.3, 0.7], pitch: [0.92, 1.08] }, { s: 'a_crackle', every: [0.3, 1.2], v: [0.2, 0.5] }] },
  };

  // ---- which music and ambience each map plays: exact id, then interiors / caves / the Deep, then the longest id prefix ----
  const maps = {
    emberhold: ['town', 'town'], skaldhaven: ['town', 'harbor'], ashen_fields: ['fields', 'wind'], withered_wood: ['wood', 'forest'],
    gloamheim: ['keep', 'wind'], throne: ['throne', 'fire'], rimeshore: ['coast', 'sea'], mirewell: ['swamp', 'swamp'],
    nidavellir: ['mines', 'forge'], bifrost: ['bifrost', 'sky'], helheim: ['helheim', 'wisps'], helheim_arena: ['helheim', 'fire'],
    gloamheim_crypt: ['caves', 'drips'], nidavellir_forgehall: ['interiors', 'forge'], helheim_tent: ['interiors', 'wisps'],
    gloamheim_library: ['interiors', null], emberhold_smithy: ['interiors', 'forge'], emberhold_row_a: ['interiors', 'forge'],
  };
  const kinds = { interior: ['interiors', 'fire'], cave: ['caves', 'drips'], deep: ['caves', 'wisps'], fallback: ['fields', 'wind'] };
  const verb = { caves: 0.3, interiors: 0.1, keep: 0.18, mines: 0.22, helheim: 0.2, title: 0.15, fallback: 0.06 };   // SFX reverb send by music region

  return { sfx, plucks, alias, ctx, swingFamily, flips, elemImpact, floors, music, ambient, maps, kinds, verb, titleTrack: 'title', bossTrack: 'boss' };
})();
