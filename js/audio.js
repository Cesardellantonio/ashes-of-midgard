/* Ashes of Midgard: the audio layer (polish cycle P1, design/polish-contract.md "Audio hooks").
   Everything is synthesised here from the recipes in js/audio-config.js: no files, no network, no accounts.

   AUDIO.play(id, { x, y, vol, pitch })   one-shot SFX; x / y (world tiles) attenuate and pan it around the hero
   AUDIO.music(track | null | 'auto')     force a track (crossfades); 'auto' hands it back to the map director
   AUDIO.ambient(id | null | 'auto')      same for the ambient bed
   AUDIO.settings                         { master, music, sfx, ambient, muted }; assigning a key applies and saves it
   AUDIO.setSetting(k, v)                 the same, as a call (saved in localStorage 'aom-audio')
   AUDIO.ids()                            { sfx, music, ambient } id lists

   Rules: nothing is created or queued before the first trusted user gesture (pointer, key or touch). The context is
   suspended while the page is hidden. SFX share a pool of 24 voice chains (gain + panner); a source is one-shot by
   spec, so only the cheap BufferSource is new per play; the oldest voice is stolen (with a 6 ms fade) when all are
   busy, and an id played again within 30 ms is dropped. SFX buffers are rendered lazily (and pre-rendered in idle
   slices after unlock), music is sequenced live with a lookahead scheduler, ambient beds are 10 s seamless loops.

   The director (every 250 ms) picks the track and bed from the map (AUDIO_CONFIG.maps / kinds), the title theme
   before the game starts, the boss track while a boss bar is up, and fades the track's combat layer in while
   monsters chase the hero. Game hooks: the old core.js Sfx methods are routed here (with per-context ids, so a parry
   is not a crit), and finishHit, mobStrike, killMob, gainExp, jobChange, execSkill, useObj, chestOpen, questComplete,
   questAccept, postMove, actDodge and actBlock are wrapped by name, guarded with typeof (ui.js plays the ui_* sounds
   itself in openWin / closeWin / Sfx.click / warnings).
   GFX.onFx (element impacts on the VFX frame, monster swings on their impact frame) and GFX.onFootstep (surface
   footsteps) are used when present; without them, magicHit and a stride counter stand in. */
const AUDIO = (() => {
  'use strict';
  const CFG = typeof AUDIO_CONFIG !== 'undefined' ? AUDIO_CONFIG : { sfx: {}, plucks: {}, music: {}, ambient: {}, alias: {}, ctx: {}, maps: {}, kinds: {}, verb: {} };
  const KEY = 'aom-audio', DEF = { master: 0.8, music: 0.5, sfx: 0.8, ambient: 0.6, muted: false };
  const SR = 32000, BED_SR = 16000, BED_LEN = 10, VOICES = 24, DEDUPE = 0.03;
  const W = typeof window !== 'undefined' ? window : globalThis;

  /* ---------------- settings ---------------- */
  const vals = Object.assign({}, DEF);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const o = JSON.parse(raw); for (const k in DEF) if (o && typeof o[k] === typeof DEF[k]) vals[k] = o[k]; }
    else if (localStorage.getItem('aom-sound') === 'off') vals.muted = true;   // the old 'm' toggle
  } catch (e) { /* storage blocked: defaults */ }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(vals)); } catch (e) { /* */ } }
  function setSetting(k, v) {
    if (!(k in DEF)) return false;
    v = typeof DEF[k] === 'boolean' ? !!v : Math.max(0, Math.min(1, +v || 0));
    vals[k] = v; save(); applyGains(); return true;
  }
  const settings = {};
  for (const k in DEF) Object.defineProperty(settings, k, { enumerable: true, get: () => vals[k], set: v => setSetting(k, v) });

  /* ---------------- small helpers ---------------- */
  function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function hashS(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const rr = (a, b) => a + Math.random() * (b - a);
  // a value, or a list swept exponentially over k in 0..1 in equal segments
  function sweep(v, k) {
    if (typeof v === 'number') return v; if (!v || !v.length) return 0; if (v.length === 1) return v[0];
    const n = v.length - 1, s = Math.min(n - 1, Math.floor(k * n)), u = k * n - s, a = v[s], b = v[s + 1];
    return a > 0 && b > 0 ? a * Math.pow(b / a, u) : a + (b - a) * u;
  }
  function bq(sr) { return { sr, b0: 1, b1: 0, b2: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 }; }
  function bqSet(s, t, f, q) {
    f = clamp(f, 20, s.sr * 0.45); q = q || 0.707;
    const w = 2 * Math.PI * f / s.sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    let b0, b1, b2;
    if (t === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else if (t === 'bp') { b0 = al; b1 = 0; b2 = -al; } else { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; }
    s.b0 = b0 / a0; s.b1 = b1 / a0; s.b2 = b2 / a0; s.a1 = -2 * cs / a0; s.a2 = (1 - al) / a0;
  }
  function bqRun(s, x) { const y = s.b0 * x + s.b1 * s.x1 + s.b2 * s.x2 - s.a1 * s.y1 - s.a2 * s.y2; s.x2 = s.x1; s.x1 = x; s.y2 = s.y1; s.y1 = y; return y; }
  function blep(t, dt) { if (t < dt) { t /= dt; return t + t - t * t - 1; } if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; } return 0; }
  function wave(w, p, dt) {
    if (w === 'sine') return Math.sin(2 * Math.PI * p);
    if (w === 'tri') return 1 - 4 * Math.abs(p - 0.5);
    if (w === 'sq') { let q = p < 0.5 ? 1 : -1; q += blep(p, dt); q -= blep((p + 0.5) % 1, dt); return q; }
    return 2 * p - 1 - blep(p, dt);   // saw
  }
  const VOW = { a: [[730, 1], [1090, 0.5], [2440, 0.25]], e: [[530, 1], [1840, 0.45], [2480, 0.25]], i: [[300, 1], [2290, 0.35], [3010, 0.2]], o: [[570, 1], [840, 0.5], [2410, 0.15]], u: [[320, 1], [870, 0.35], [2240, 0.1]] };
  // a noise colour source with its own state
  function noiseSrc(c, R) {
    if (c === 'pink') { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0; return () => { const w = R() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; const s = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362; b6 = w * 0.115926; return s * 0.11; }; }
    if (c === 'brown') { let b = 0; return () => { b = (b + 0.02 * (R() * 2 - 1)) / 1.02; return b * 3.5; }; }
    return () => R() * 2 - 1;
  }

  /* ---------------- the offline synth: recipe -> Float32Array ---------------- */
  function expand(L, out) {
    if (L.k !== 'seq') { out.push(L); return out; }
    const I = L.inst || {};
    for (const [t, p, g] of L.notes || []) {
      const q = Object.assign({}, I, { t: (L.t || 0) + t, g: (I.g === undefined ? 1 : I.g) * (g === undefined ? 1 : g) });
      if (p !== undefined) q.p = I.sweep ? [p, p * I.sweep] : p;
      out.push(q);
    }
    return out;
  }
  function layer(L, out, sr, R, vf) {
    const n = out.length, t0 = L.t || 0, i0 = Math.floor(t0 * sr); if (i0 >= n) return;
    const d = L.d || (n / sr - t0), len = Math.min(n - i0, Math.floor(d * sr)); if (len <= 4) return;
    const k = L.k, a = L.a === undefined ? 0.004 : L.a, e = L.e === undefined ? (k === 'modal' || k === 'pluck' ? 0.25 : 2) : L.e, g = L.g === undefined ? 1 : L.g;
    const fl = L.f ? (Array.isArray(L.f) ? L.f : [L.f]).map(f => ({ f, s: bq(sr) })) : [];
    const nz = k === 'noise' ? noiseSrc(L.c, R) : null;
    let ph = R(), ph2 = 0, jit = 0, jt = 0, jT = 0, crk = 0;
    const crD = Math.exp(-1 / (0.0007 * sr));
    let modes = null, ks = null, ksi = 0, ksg = 1, fv = null, vw = null;
    if (k === 'modal') modes = (L.m || [[1, 1, 0.5]]).map(m => ({ w: 2 * Math.PI * sweep(L.p, 0) * vf * m[0] / sr, amp: m[1], dec: Math.exp(-1 / (Math.max(0.005, m[2]) * sr)), ph: R() * 6.283 }));
    if (k === 'pluck') {
      const f = sweep(L.p, 0) * vf, N = Math.max(2, Math.round(sr / f)), bri = L.b === undefined ? 0.5 : L.b; ks = new Float32Array(N); let lp = 0;
      for (let i = 0; i < N * 2; i++) { const w = R() * 2 - 1; lp += (w - lp) * (0.12 + 0.88 * bri); ks[i % N] = lp; }
      let mean = 0; for (let i = 0; i < N; i++) mean += ks[i]; mean /= N; for (let i = 0; i < N; i++) ks[i] -= mean;
      ksg = Math.pow(0.001, 1 / (f * (L.dk || d)));
    }
    if (k === 'voice') { vw = (L.v || ['a']).map(x => VOW[x] || VOW.a); fv = [bq(sr), bq(sr), bq(sr)]; }
    const am = L.am, dr = L.dr, osc = k === 'osc' || k === 'voice', wv = k === 'voice' ? 'saw' : (L.w || 'sine'), cr = (L.r || 50) / sr;
    if (modes) for (const m of modes) { m.c = Math.cos(m.ph); m.s = Math.sin(m.ph); m.cw = Math.cos(m.w); m.sw = Math.sin(m.w); }
    const envAt = i => { const x = i / sr; return x < a ? x / a : Math.pow(Math.max(0, 1 - (x - a) / Math.max(1e-4, d - a)), e); };
    // block-rate control (16 samples): filters, formants, pitch, tremolo and the envelope (interpolated per sample)
    for (let b0 = 0; b0 < len; b0 += 16) {
      const b1 = Math.min(len, b0 + 16), x = b0 / sr, kk = b0 / len;
      for (const F of fl) bqSet(F.s, F.f.t, sweep(F.f.f, kk) * (F.f.nv ? 1 : vf), F.f.q);
      if (fv) { const pos = kk * (vw.length - 1), j = Math.min(vw.length - 2, Math.floor(pos)), u = vw.length > 1 ? pos - j : 0, A = vw[Math.max(0, j)], B = vw[Math.min(vw.length - 1, j + 1)]; for (let m = 0; m < 3; m++) { const fr = A[m][0] + (B[m][0] - A[m][0]) * u; bqSet(fv[m], 'bp', fr * (0.85 + 0.15 * vf), fr / (60 + m * 30)); fv[m].amp = A[m][1] + (B[m][1] - A[m][1]) * u; } }
      let f = 0, fmI = 0;
      if (osc) {
        f = sweep(L.p, kk) * vf;
        if (L.vib) f *= Math.pow(2, L.vib[1] / 12 * Math.sin(2 * Math.PI * L.vib[0] * x));
        if (L.jit) { if (x >= jT) { jT = x + 0.01 + R() * 0.03; jt = (R() * 2 - 1) * L.jit; } jit += (jt - jit) * 0.05; f *= 1 + jit; }
        if (L.fm) fmI = L.fm[1] * Math.pow(1 - kk, L.fm[2] || 1) / (2 * Math.PI);
      }
      const amv = am ? 1 - am[1] * 0.5 * (1 + Math.sin(2 * Math.PI * am[0] * x)) : 1;
      const e0 = envAt(b0) * g * amv, de = (envAt(b1) * g * amv - e0) / (b1 - b0), df = f / sr;
      if (modes && b0 > 0 && (b0 & 1023) === 0) { let mx = 0; for (const m of modes) mx = Math.max(mx, m.amp); if (mx < 1e-5) break; }
      for (let i = b0; i < b1; i++) {
        let s = 0;
        if (nz) s = nz();
        else if (osc) {
          ph += df; ph -= Math.floor(ph);
          let p = ph;
          if (fmI) { ph2 += df * L.fm[0]; ph2 -= Math.floor(ph2); p += fmI * Math.sin(2 * Math.PI * ph2); p -= Math.floor(p); }
          s = wave(wv, p, df);
          if (fv) { const v = s + (R() * 2 - 1) * 0.08; s = (bqRun(fv[0], v) * fv[0].amp + bqRun(fv[1], v) * fv[1].amp + bqRun(fv[2], v) * fv[2].amp) * 3; }
        } else if (modes) { for (let q = 0; q < modes.length; q++) { const m = modes[q], ns = m.s * m.cw + m.c * m.sw; m.c = m.c * m.cw - m.s * m.sw; m.s = ns; s += m.amp * ns; m.amp *= m.dec; } }
        else if (ks) { const N = ks.length, j = ksi + 1 === N ? 0 : ksi + 1; ks[ksi] = ksg * 0.5 * (ks[ksi] + ks[j]); s = ks[ksi]; ksi = j; }
        else if (k === 'crackle') { if (R() < cr) crk = (0.3 + R() * 0.7) * (R() < 0.5 ? -1 : 1); s = crk; crk *= crD; }
        for (let q = 0; q < fl.length; q++) s = bqRun(fl[q].s, s);
        if (dr) s = Math.tanh(s * dr);
        out[i0 + i] += s * (e0 + de * (i - b0));
      }
    }
  }
  function synth(rec, sr, seed, pitchHz) {
    const R = rng(seed), vf = 1 + (R() - 0.5) * (rec.vj || 0);
    let dur = rec.dur || 0; const Ls = [];
    for (const L of rec.layers || []) expand(L, Ls);
    if (!dur) for (const L of Ls) dur = Math.max(dur, (L.t || 0) + (L.d || 0.3));
    const out = new Float32Array(Math.max(8, Math.ceil(dur * sr)));
    for (const L of Ls) layer(pitchHz && L.p === undefined ? Object.assign({}, L, { p: pitchHz }) : L, out, sr, R, vf);
    let pk = 0;
    if (rec.dist) { const td = Math.tanh(rec.dist); let m = 0; for (let i = 0; i < out.length; i++) m = Math.max(m, Math.abs(out[i])); const sc = m > 0 ? 1 / m : 1; for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * sc * rec.dist) / td; }
    { const r = 1 - 2 * Math.PI * 20 / sr; let x1 = 0, y1 = 0; for (let i = 0; i < out.length; i++) { const y = out[i] - x1 + r * y1; x1 = out[i]; out[i] = y1 = y; } }   // DC blocker (brown noise, thumps)
    const fo = Math.min(out.length, Math.floor(0.004 * sr)); for (let i = 0; i < fo; i++) out[out.length - 1 - i] *= i / fo;
    for (let i = 0; i < out.length; i++) pk = Math.max(pk, Math.abs(out[i]));
    if (pk > 0) { const sc = 0.9 / pk; for (let i = 0; i < out.length; i++) out[i] *= sc; }
    return out;
  }
  // A seamless stereo noise bed: the source is a periodic white array, every filter is warmed up on the loop's tail
  // first (so its state at sample 0 continues sample n-1), and the LFOs run whole cycles per loop. The right channel is
  // the left one turned half a loop round, which keeps it seamless and decorrelated at half the cost.
  function* bedGen(spec, sr, secs, seed) {   // yields every ~16k samples so a bed builds across idle slices
    const n = sr * secs, warm = Math.floor(sr * 0.6), mono = new Float32Array(n), R = rng(seed), white = new Float32Array(n);
    for (const B of spec.bed || []) {
      for (let i = 0; i < n; i++) white[i] = R() * 2 - 1;
      let w = 0; const col = noiseSrc(B.c, () => (white[w] + 1) / 2);
      const fl = (B.f ? (Array.isArray(B.f) ? B.f : [B.f]) : []).map(f => { const s = bq(sr); bqSet(s, f.t, f.f, f.q); return s; });
      const run = i => { w = i; let s = col(); for (let q = 0; q < fl.length; q++) s = bqRun(fl[q], s); return s; };
      for (let i = n - warm; i < n; i++) run(i);
      const g = B.g === undefined ? 1 : B.g, lf = B.lfo, lph = R() * 6.283, lw = lf ? 2 * Math.PI * lf[0] / n : 0;
      for (let i = 0; i < n; i++) { let s = run(i) * g; if (lf) s *= 1 - lf[1] * 0.5 * (1 + Math.cos(lw * i + lph)); mono[i] += s; if ((i & 16383) === 16383) yield; }
      yield;
    }
    let mean = 0; for (let i = 0; i < n; i++) mean += mono[i]; mean /= n; for (let i = 0; i < n; i++) mono[i] -= mean;
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(mono[i]));
    const sc = pk > 0 ? 0.8 / pk : 1, h = n >> 1, Lc = new Float32Array(n), Rc = new Float32Array(n);
    for (let i = 0; i < n; i++) { Lc[i] = mono[i] * sc; Rc[i] = mono[(i + h) % n] * sc; }
    return [Lc, Rc];
  }
  function bedData(spec, sr = BED_SR, secs = BED_LEN, seed = 7) { const g = bedGen(spec, sr, secs, seed); let r; do r = g.next(); while (!r.done); return r.value; }

  /* ---------------- context, buses, voices ---------------- */
  let ac = null, unlocked = false, G = null, tickT = null, hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  const bufs = new Map(), lastAt = new Map(), voices = [], warn = new Set();
  const LOG = [], COUNTS = {};
  function mkBuffer(ctx, data, sr) {
    const chs = Array.isArray(data) ? data : [data];
    let b; try { b = new AudioBuffer({ length: chs[0].length, sampleRate: sr, numberOfChannels: chs.length }); } catch (e) { b = ctx.createBuffer(chs.length, chs[0].length, sr); }
    for (let i = 0; i < chs.length; i++) { if (b.copyToChannel) b.copyToChannel(chs[i], i); else b.getChannelData(i).set(chs[i]); }
    return b;
  }
  function getBuf(id, variant) {
    const rec = CFG.sfx[id]; if (!rec) return null;
    const v = variant === undefined ? Math.floor(Math.random() * (rec.var || 1)) : variant, key = id + '#' + v;
    let b = bufs.get(key);
    if (!b) { const sr = rec.sr || SR; b = mkBuffer(ac, synth(rec, sr, hashS(key)), sr); bufs.set(key, b); }
    return b;
  }
  function pluckBuf(ctx, inst, midi) {   // one buffer every 3 semitones; playbackRate covers the rest
    const root = Math.round(midi / 3) * 3, key = 'p:' + inst + ':' + root;
    let b = bufs.get(key);
    if (!b) { const rec = CFG.plucks[inst] || CFG.plucks.lyre; b = mkBuffer(ctx, synth(rec, SR, hashS(key), mtof(root)), SR); bufs.set(key, b); }
    return { b, rate: Math.pow(2, (midi - root) / 12) };
  }
  function impulse(ctx, secs, decay) {
    const sr = ctx.sampleRate, n = Math.floor(sr * secs), R = rng(99), L = new Float32Array(n), Rt = new Float32Array(n);
    let l1 = 0, l2 = 0;
    for (let i = 0; i < n; i++) { const t = i / n, env = Math.pow(1 - t, decay), k = 0.55 - 0.42 * t; l1 += ((R() * 2 - 1) - l1) * k; l2 += ((R() * 2 - 1) - l2) * k; L[i] = l1 * env; Rt[i] = l2 * env; }
    return mkBuffer(ctx, [L, Rt], sr);
  }
  // The shared graph: buses -> master -> limiter -> out; one convolver fed by per-bus sends.
  function graph(ctx) {
    const g = n => { const x = ctx.createGain(); x.gain.value = n; return x; };
    const o = { master: g(1), music: g(1), duck: g(1), sfx: g(1), amb: g(1), verb: ctx.createConvolver(), verbOut: g(0.9), mSend: g(0.4), sSend: g(0.06), aSend: g(0.3) };
    const lim = ctx.createDynamicsCompressor();
    try { lim.threshold.value = -8; lim.knee.value = 6; lim.ratio.value = 8; lim.attack.value = 0.003; lim.release.value = 0.25; } catch (e) { /* */ }
    o.verb.buffer = impulse(ctx, 2.6, 3.2);
    o.music.connect(o.duck); o.duck.connect(o.master); o.sfx.connect(o.master); o.amb.connect(o.master);
    o.mSend.connect(o.verb); o.sSend.connect(o.verb); o.aSend.connect(o.verb); o.verb.connect(o.verbOut); o.verbOut.connect(o.master);
    o.master.connect(lim); lim.connect(ctx.destination); o.lim = lim;
    return o;
  }
  function applyGains() {
    if (!G) return; const t = ac.currentTime, m = vals.muted ? 0 : vals.master;
    G.master.gain.setTargetAtTime(m, t, 0.05); G.music.gain.setTargetAtTime(vals.music * (dirState.dead ? 0.45 : 1), t, 0.1);
    G.sfx.gain.setTargetAtTime(vals.sfx, t, 0.05); G.amb.gain.setTargetAtTime(vals.ambient, t, 0.1);
  }
  function makeVoices() {
    for (let i = 0; i < VOICES; i++) {
      const g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
      if (p) { g.connect(p); p.connect(G.sfx); p.connect(G.sSend); } else { g.connect(G.sfx); g.connect(G.sSend); }
      voices.push({ g, p, src: null, end: 0, id: null });
    }
  }
  function listener() { try { return typeof leadHero === 'function' ? leadHero() : (typeof P !== 'undefined' ? P : null); } catch (e) { return null; } }

  /* ---------------- play ---------------- */
  function play(id, o) {
    o = o || {};
    if (!unlocked || !ac || vals.muted || hidden || !vals.sfx || !vals.master) return false;
    const rec = CFG.sfx[id];
    if (!rec) { if (!warn.has(id)) { warn.add(id); console.warn('[audio] unknown sound', id); } return false; }
    const now = ac.currentTime, last = lastAt.get(id);
    if (last !== undefined && now - last < DEDUPE && now >= last) return false;
    let vol = (rec.vol === undefined ? 0.6 : rec.vol) * (o.vol === undefined ? 1 : o.vol), pan = o.pan || 0;
    if (o.x !== undefined && o.y !== undefined) {
      const L = listener();
      if (L && typeof L.x === 'number') {
        const dx = o.x - L.x, dy = o.y - L.y, d = Math.sqrt(dx * dx + dy * dy);
        if (d > 26) return false;
        vol *= 1 / (1 + Math.max(0, d - 2) * Math.max(0, d - 2) / 36);
        const yaw = typeof cam !== 'undefined' && cam && typeof cam.yaw === 'number' ? cam.yaw : 0;
        pan = clamp((dx * Math.cos(yaw) - dy * Math.sin(yaw)) / 9, -0.8, 0.8);
      }
    }
    if (vol < 0.01) return false;
    lastAt.set(id, now);
    const buf = getBuf(id); if (!buf) return false;
    const rate = clamp((o.pitch || 1) * (1 + (Math.random() * 2 - 1) * (rec.pv === undefined ? 0.03 : rec.pv)), 0.25, 4);
    let v = null, t = now;
    for (const x of voices) if (x.end <= now) { v = x; break; }
    if (!v) {   // steal the voice that ends first, with a short fade
      v = voices[0]; for (const x of voices) if (x.end < v.end) v = x;
      t = now + 0.006;
      try { v.g.gain.cancelScheduledValues(now); v.g.gain.setValueAtTime(v.g.gain.value, now); v.g.gain.linearRampToValueAtTime(0, t); if (v.src) v.src.stop(t); } catch (e) { /* */ }
      COUNTS._stolen = (COUNTS._stolen || 0) + 1;
    }
    const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    try { v.g.gain.cancelScheduledValues(t); } catch (e) { /* */ }
    v.g.gain.setValueAtTime(vol, t); if (v.p) v.p.pan.setValueAtTime(pan, t);
    src.connect(v.g); src.start(t);
    v.src = src; v.end = t + buf.duration / rate; v.id = id;
    if (rec.duck && G) duck(rec.duck);
    COUNTS[id] = (COUNTS[id] || 0) + 1;
    LOG.push({ id, vol: +vol.toFixed(3), pan: +pan.toFixed(2), rate: +rate.toFixed(3), t: +now.toFixed(3) }); if (LOG.length > 200) LOG.shift();
    return true;
  }
  function duck(secs) {
    const t = ac.currentTime, p = G.duck.gain;
    try { p.cancelScheduledValues(t); p.setValueAtTime(p.value, t); p.linearRampToValueAtTime(0.5, t + 0.08); p.setValueAtTime(0.5, t + secs * 0.6); p.linearRampToValueAtTime(1, t + secs * 0.6 + 0.9); } catch (e) { /* */ }
  }

  /* ---------------- music: a generative, seeded sequencer per track ---------------- */
  const SCALES = { aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], ionian: [0, 2, 4, 5, 7, 9, 11], lydian: [0, 2, 4, 6, 7, 9, 11], harmonic: [0, 2, 3, 5, 7, 8, 11] };
  const PERC = { frame: 'i_frame', taiko: 'i_taiko', shaker: 'i_shaker', anvil: 'i_anvil', bell: 'i_bell', chime: 'i_chime' };
  function deg2midi(T, deg, oct) { const sc = T.sc, n = sc.length, o = Math.floor(deg / n), j = ((deg % n) + n) % n; return T.cfg.root + (oct || 0) * 12 + o * 12 + sc[j]; }
  function env(p, t, peak, att, dur, rel) {
    p.setValueAtTime(0, t); p.linearRampToValueAtTime(peak, t + att);
    if (dur > att) p.setValueAtTime(peak, t + dur); p.linearRampToValueAtTime(0, t + Math.max(dur, att) + rel);
  }
  // Native-node instruments: each note builds a few nodes that stop themselves.
  function note(T, inst, t, midi, dur, vel, dest, L) {
    if (!PERC[inst]) { const top = L.top || (L.pat === 'mel' ? 83 : 88); while (midi > top) midi -= 12; }   // fold high notes down: no whistling
    const ctx = T.ctx, f = mtof(midi), v = vel * (L.v || 0.1);
    if (PERC[inst]) { const rec = CFG.sfx[PERC[inst]]; const key = PERC[inst] + '#' + Math.floor(Math.random() * (rec.var || 1)); let b = bufs.get(key); if (!b) { const sr = rec.sr || SR; b = mkBuffer(ctx, synth(rec, sr, hashS(key)), sr); bufs.set(key, b); } const s = ctx.createBufferSource(); s.buffer = b; if (inst === 'bell' || inst === 'chime') s.playbackRate.value = f / (inst === 'bell' ? 440 : 880); const g = ctx.createGain(); g.gain.value = v; s.connect(g); g.connect(dest); s.start(t); return; }
    if (CFG.plucks[inst]) { const { b, rate } = pluckBuf(ctx, inst, midi); const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = ctx.createGain(); g.gain.value = v; s.connect(g); g.connect(dest); s.start(t); s.stop(t + Math.min(b.duration / rate, dur + 1.6)); return; }
    const g = ctx.createGain(), end = t + dur, nodes = [];
    const osc = (type, fr, det) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; if (det) o.detune.value = det; nodes.push(o); return o; };
    const lfo = (rate, depth, target, delay) => { const o = osc('sine', rate), lg = ctx.createGain(); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(depth, t + (delay || 0.01)); o.connect(lg); lg.connect(target); };
    let rel = 0.25;
    if (inst === 'pad' || inst === 'drone') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(f * (inst === 'drone' ? 2.5 : 3.2), 200, 2200); lp.Q.value = 0.6;
      const dt = L.detune || 8; osc('sawtooth', f, -dt).connect(lp); osc('sawtooth', f, dt).connect(lp);
      if (inst === 'drone') { osc('sawtooth', f * 1.5, 3).connect(lp); lfo(0.07, f * 0.8, lp.frequency, 2); }
      lp.connect(g); rel = 2.2; env(g.gain, t, v * 0.5, Math.min(1.5, dur * 0.4), dur, rel);
    } else if (inst === 'choir') {
      const src = osc('sawtooth', f); lfo(5, f * 0.005, src.frequency, 0.4);
      const vw = VOW[L.vowel || 'a'];
      for (let m = 0; m < 2; m++) { const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = vw[m][0]; bp.Q.value = 5 + m * 3; const fg = ctx.createGain(); fg.gain.value = vw[m][1] * 2.2; src.connect(bp); bp.connect(fg); fg.connect(g); }
      rel = 1.6; env(g.gain, t, v, Math.min(1.2, dur * 0.4), dur, rel);
    } else if (inst === 'flute') {
      const a = osc('sine', f), b = osc('triangle', f * 2), bg = ctx.createGain(); bg.gain.value = 0.12; a.connect(g); b.connect(bg); bg.connect(g);
      lfo(5.2, f * 0.012, a.frequency, Math.min(0.5, dur * 0.6)); rel = 0.18; env(g.gain, t, v, 0.06, dur, rel);
    } else if (inst === 'fiddle') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(f * 5, 900, 4000); lp.Q.value = 0.9;
      const a = osc('sawtooth', f); a.connect(lp); lp.connect(g); lfo(5.6, f * 0.01, a.frequency, Math.min(0.35, dur * 0.5));
      rel = 0.2; env(g.gain, t, v * 0.6, 0.09, dur, rel);
    } else if (inst === 'horn') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.2;
      lp.frequency.setValueAtTime(f * 1.2, t); lp.frequency.linearRampToValueAtTime(f * 4.5, t + 0.25); lp.frequency.linearRampToValueAtTime(f * 2.8, t + 0.8);
      osc('sawtooth', f, -4).connect(lp); osc('sawtooth', f, 5).connect(lp); lp.connect(g);
      rel = 0.9; env(g.gain, t, v * 0.6, Math.min(0.35, dur * 0.3), dur, rel);
    } else return;
    g.connect(dest);
    for (const o of nodes) { o.start(t); o.stop(end + rel + 0.05); }
  }
  function Track(ctx, id, cfg, bus, send) {
    const T = { ctx, id, cfg, sc: SCALES[cfg.scale] || SCALES.aeolian, R: rng(hashS(id)), beat: 0, t: 0, stopped: false };
    T.spb = 60 / cfg.bpm; T.B = cfg.B || 4;
    T.out = ctx.createGain(); T.out.gain.value = 0; T.out.connect(bus);
    T.wet = ctx.createGain(); T.wet.gain.value = cfg.verb === undefined ? 0.4 : cfg.verb; T.out.connect(T.wet); T.wet.connect(send);
    T.comb = ctx.createGain(); T.comb.gain.value = 0; T.comb.connect(T.out);
    T.layers = (cfg.layers || []).map(L => ({ L, dest: T.out, on: true, idx: 0 })).concat((cfg.combat || []).map(L => ({ L, dest: T.comb, on: true, idx: 0, combat: true })));
    // The melody's identity: one seeded motif per track (a rhythm and a scale-degree walk over two bars).
    T.motif = layerMotif => {
      const R = T.R, durs = layerMotif.durs || [1, 1, 2], total = T.B * 2, notes = []; let at = 0, deg = [0, 2, 4][Math.floor(R() * 3)];
      while (at < total - 0.01) { let d = durs[Math.floor(R() * durs.length)]; if (at + d > total) d = total - at; notes.push([at, deg, d]); at += d; deg += [-2, -1, -1, 1, 1, 2, 0, 3, -3][Math.floor(R() * 9)]; deg = clamp(deg, -2, 7); }
      const lastN = notes[notes.length - 1]; lastN[1] = Math.round(lastN[1] / 2) * 2; if (lastN[1] % 4 === 2 && R() < 0.5) lastN[1] -= 2;
      return notes;
    };
    for (const S of T.layers) if (S.L.pat === 'mel') { S.A = T.motif(S.L); S.B = T.motif(S.L); }
    return T;
  }
  // queue the plucked notes a track can reach (one buffer per 3 semitones) for the idle pre-render, first in line
  function warmTrack(T) {
    if (!preQ) return; const jobs = [];
    for (const S of T.layers) { const L = S.L; if (!CFG.plucks[L.i]) continue; const top = L.top || (L.pat === 'mel' ? 83 : 88); for (let d = -3; d <= 16; d += 3) { let m = deg2midi(T, d, L.oct || 0); while (m > top) m -= 12; jobs.push(() => pluckBuf(T.ctx, L.i, m)); } }
    preQ.unshift(...jobs); if (jobs.length) idle(preRender);
  }
  function chordAt(T, bar) { const p = T.cfg.prog || [0], cb = T.cfg.cb || 1; return p[Math.floor(bar / cb) % p.length]; }
  function schedBeat(T, t) {
    const B = T.B, bi = T.beat % B, bar = Math.floor(T.beat / B), c = chordAt(T, bar), spb = T.spb, R = Math.random;
    const tones = [c, c + 2, c + 4];
    if (bi === 0 && bar % 8 === 0 && bar > 0) for (const S of T.layers) S.on = S.combat || S.L.pat === 'mel' || S.L.pat === 'drone' || R() < 0.85;   // sections breathe
    for (const S of T.layers) {
      const L = S.L; if (!S.on) continue;
      const pat = L.pat, oct = L.oct || 0;
      if (pat === 'pad') {
        const bars = L.bars || T.cfg.cb || 1;
        if (bi === 0 && bar % bars === 0) for (const d of tones) note(T, L.i, t, deg2midi(T, d, oct), bars * B * spb, 1, S.dest, L);
      } else if (pat === 'drone') {
        const bars = L.bars || 8;
        if (bi === 0 && bar % bars === 0) note(T, L.i, t, deg2midi(T, 0, oct), bars * B * spb, 1, S.dest, L);
      } else if (pat === 'toll') {
        if (bi === 0 && bar % (L.bars || 4) === 0) note(T, L.i, t, deg2midi(T, c, oct), 3, 1, S.dest, L);
      } else if (pat === 'bass') {
        if (bi === 0) note(T, L.i, t, deg2midi(T, c, oct), B * spb * 0.9, 1, S.dest, L);
        else if (bi === Math.floor(B / 2) + (B === 3 ? 1 : 0) && R() < 0.5) note(T, L.i, t, deg2midi(T, c + 4, oct), spb, 0.7, S.dest, L);
      } else if (pat === 'arp' || pat === 'ost') {
        const rate = L.rate || 2;
        for (let k = 0; k < rate; k++) {
          if (pat === 'arp' && R() > (L.dens === undefined ? 0.7 : L.dens)) continue;
          let d;
          if (pat === 'ost') d = [c, c, c + 7, c, c + 4, c, c + 7, c + 4][(S.idx++) % 8];
          else if (L.style === 'rand') d = tones[Math.floor(R() * 3)] + (R() < 0.3 ? 7 : 0);
          else { const seq = L.style === 'updown' ? [0, 1, 2, 3, 2, 1] : [0, 1, 2, 3]; const j = seq[(S.idx++) % seq.length]; d = j === 3 ? c + 7 : tones[j]; }
          note(T, L.i, t + k * spb / rate + rr(-0.006, 0.006), deg2midi(T, d, oct), spb / rate * 1.6, pat === 'ost' ? (k % 2 ? 0.75 : 1) : rr(0.75, 1), S.dest, L);
        }
      } else if (pat === 'perc') {
        if (L.every && bar % L.every !== 0) continue;
        const h = L.hits || 'x...', n = h.length, per = n / B;
        for (let k = 0; k < per; k++) {
          const ch = h[Math.floor(bi * per + k)]; let vel = ch === 'X' ? 1 : ch === 'x' ? 0.7 : ch === 'o' ? 0.4 : ch === '?' && R() < 0.35 ? 0.3 : 0;
          if (vel) note(T, L.i, t + k * spb / per + rr(-0.004, 0.004), 60, 0.5, vel * rr(0.85, 1), S.dest, L);
        }
      } else if (pat === 'mel') {
        if (bi !== 0 || bar % 2 !== 0) continue;
        const slot = (bar / 2) % 4; if (slot === 1 || R() > (L.p === undefined ? 0.8 : L.p)) continue;
        const M = slot === 3 ? S.B : S.A;
        M.forEach(([at, d, du], j) => {
          let dd = d; if (slot === 2 && j >= M.length - 2) dd += R() < 0.5 ? 1 : -1;
          const cAt = chordAt(T, bar + Math.floor(at / B));
          note(T, L.i, t + at * spb + rr(-0.008, 0.008), deg2midi(T, cAt + dd, oct), du * spb * 0.92, rr(0.8, 1), S.dest, L);
        });
      }
    }
  }
  function trackSched(T, until) { while (T.t < until && !T.stopped) { schedBeat(T, T.t); T.t += T.spb; T.beat++; } }

  /* ---------------- ambient beds ---------------- */
  function Bed(id, spec) {
    const b = bedBuf(id);
    const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
    const out = ac.createGain(); out.gain.value = 0; const wet = ac.createGain(); wet.gain.value = spec.verb || 0.15;
    src.connect(out); out.connect(G.amb); out.connect(wet); wet.connect(G.aSend);
    src.start(ac.currentTime + 0.02, Math.random() * BED_LEN);
    const next = (spec.ev || []).map(e => ac.currentTime + rr(e.every[0], e.every[1]));
    return { id, spec, src, out, wet, next, live: 0 };
  }
  function bedTick(A) {
    const now = ac.currentTime;
    (A.spec.ev || []).forEach((e, i) => {
      if (now < A.next[i]) return;
      A.next[i] = now + rr(e.every[0], e.every[1]);
      if (A.live >= 6) return;
      const rec = CFG.sfx[e.s]; if (!rec) return;
      const b = getBuf(e.s), s = ac.createBufferSource(); s.buffer = b; s.playbackRate.value = e.pitch ? rr(e.pitch[0], e.pitch[1]) : rr(0.95, 1.05);
      const g = ac.createGain(); g.gain.value = (rec.vol || 0.3) * (e.v ? rr(e.v[0], e.v[1]) : 0.5) * 2;   // A.out carries the bed's level
      let tail = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = rr(-0.75, 0.75); g.connect(p); tail = p; }
      s.connect(g); tail.connect(A.out);
      A.live++; s.onended = () => { A.live--; try { tail.disconnect(); } catch (er) { /* */ } };
      s.start(now + 0.01);
    });
  }

  /* ---------------- director: map -> track / bed, boss, combat, death ---------------- */
  const dirState = { track: null, bed: null, manualTrack: undefined, manualBed: undefined, combat: 0, lastChase: -99, dead: false, region: null };
  let curTrack = null, oldTracks = [], curBed = null, oldBeds = [];
  function region(mm) {
    const m = mm || (typeof map !== 'undefined' ? map : null); if (!m || !m.id) return { music: null, amb: null, key: null };
    const id = m.id, d = m.d || {}; let r = CFG.maps[id];
    if (!r && d.interior) r = CFG.kinds.interior;
    if (!r && (d.cave || /_cave_/.test(id))) r = CFG.kinds.cave;
    if (!r && (d.deep || /_deep_/.test(id))) r = CFG.kinds.deep;
    if (!r) { let best = ''; for (const k in CFG.maps) if (id.startsWith(k) && k.length > best.length) best = k; r = best ? CFG.maps[best] : CFG.kinds.fallback; }
    return { music: r[0], amb: r[1], key: r[0] };
  }
  function setMusic(id) {
    if (!G) return; if (id && !CFG.music[id]) id = null;
    if ((curTrack ? curTrack.id : null) === id) return;
    const now = ac.currentTime;
    if (curTrack) { const T = curTrack; T.out.gain.cancelScheduledValues(now); T.out.gain.setValueAtTime(T.out.gain.value, now); T.out.gain.linearRampToValueAtTime(0, now + 2.5); T.stopAt = now + 2.6; oldTracks.push(T); }
    curTrack = null;
    if (id) {
      const T = Track(ac, id, CFG.music[id], G.music, G.mSend); T.t = now + 0.1;
      T.out.gain.setValueAtTime(0, now); T.out.gain.linearRampToValueAtTime(1, now + 2.5); curTrack = T;
      warmTrack(T);
    }
    dirState.track = id;
  }
  // Beds are built off the hot path (an idle slice, ~50 ms) and fade in once ready; the last three stay cached.
  function setBed(id) {
    if (!G) return; if (id && !CFG.ambient[id]) id = null;
    if (dirState.bed === id) return;
    dirState.bed = id;
    const now = ac.currentTime;
    if (curBed) { const A = curBed; A.out.gain.cancelScheduledValues(now); A.out.gain.setValueAtTime(A.out.gain.value, now); A.out.gain.linearRampToValueAtTime(0, now + 2); A.stopAt = now + 2.1; oldBeds.push(A); }
    curBed = null;
    if (!id) return;
    const go = () => { if (dirState.bed !== id || curBed || !G) return; const A = Bed(id, CFG.ambient[id]), t = ac.currentTime; A.out.gain.setValueAtTime(0, t); A.out.gain.linearRampToValueAtTime(A.spec.vol || 0.5, t + 2.5); curBed = A; };
    if (bufs.has('bed:' + id)) { go(); return; }
    const gen = bedGen(CFG.ambient[id], BED_SR, BED_LEN, hashS(id));
    const step = dl => {
      if (!ac) return; const t0 = performance.now(); let r;
      do r = gen.next(); while (!r.done && (dl && dl.timeRemaining ? dl.timeRemaining() > 4 : performance.now() - t0 < 4));
      if (!r.done) { idle(step); return; }
      if (!bufs.has('bed:' + id)) bedBuf(id, r.value); go();
    };
    idle(step);
  }
  const bedKeys = [];
  function bedBuf(id, data) {
    const key = 'bed:' + id; let b = bufs.get(key);
    if (!b) {
      b = mkBuffer(ac, data || bedData(CFG.ambient[id], BED_SR, BED_LEN, hashS(id)), BED_SR); bufs.set(key, b); bedKeys.push(key);
      for (let i = 0; i < bedKeys.length && bedKeys.length > 3;) { const k = bedKeys[i]; if (k === key || (curBed && 'bed:' + curBed.id === k) || oldBeds.some(A => 'bed:' + A.id === k)) i++; else { bedKeys.splice(i, 1); bufs.delete(k); } }
    }
    return b;
  }
  function idle(fn) { if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 800 }); else setTimeout(fn, 30); }
  function preRender(dl) {
    if (!preQ || !preQ.length || !ac) return;
    const t0 = performance.now();
    do { try { preQ.shift()(); } catch (e) { /* a warm-up job is optional */ } } while (preQ.length && (dl && dl.timeRemaining ? dl.timeRemaining() > 8 : performance.now() - t0 < 4));
    if (preQ.length) idle(preRender);
  }
  function director() {
    const st = typeof started !== 'undefined' && started, me = listener();
    let track = CFG.titleTrack || 'title', bed = null, verbKey = 'title';
    if (st) {
      const r = region(); track = r.music; bed = r.amb; verbKey = r.key;
      const bs = typeof bossShown !== 'undefined' ? bossShown : null;
      let chase = 0, boss = !!(bs && !bs.dead);
      if (me && typeof mobs !== 'undefined') for (const m of mobs) {
        if (m.dead || m.state !== 'chase') continue;
        const dx = m.x - me.x, dy = m.y - me.y; if (dx * dx + dy * dy > 256) continue;
        chase++; if (m.d && m.d.boss) boss = true;
      }
      if (boss) track = CFG.bossTrack || 'boss';
      const now = ac.currentTime; if (chase) dirState.lastChase = now;
      const want = chase ? Math.min(1, 0.55 + 0.15 * chase) : now - dirState.lastChase < 4 ? dirState.combat : 0;
      if (curTrack && want !== dirState.combat) { const p = curTrack.comb.gain; p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(want, now + (want > dirState.combat ? 1.2 : 3.5)); }
      else if (curTrack && curTrack.comb.gain.value === 0 && want > 0) curTrack.comb.gain.setValueAtTime(want, now);
      dirState.combat = want;
      const dead = !!(me && me.dead); if (dead !== dirState.dead) { dirState.dead = dead; applyGains(); }
    }
    if (dirState.manualTrack !== undefined) track = dirState.manualTrack;
    if (dirState.manualBed !== undefined) bed = dirState.manualBed;
    const prevTrack = curTrack; setMusic(track); if (curTrack && curTrack !== prevTrack && dirState.combat > 0) curTrack.comb.gain.setValueAtTime(dirState.combat, ac.currentTime);
    setBed(bed);
    if (verbKey !== dirState.region) { dirState.region = verbKey; const v = CFG.verb[verbKey] !== undefined ? CFG.verb[verbKey] : CFG.verb.fallback || 0.06; G.sSend.gain.setTargetAtTime(v, ac.currentTime, 0.3); }
  }

  /* ---------------- the clock: scheduler, director, stand-in footsteps, jumps, idle pre-render ---------------- */
  let lastDir = 0, stepAcc = 0, stepX = null, stepY = null, lastJump = null, lastLand = null, preQ = null;
  function tick() {
    if (!ac || hidden || ac.state !== 'running') return;
    const now = ac.currentTime;
    try {
      if (now - lastDir > 0.25 || now < lastDir) { lastDir = now; director(); }
      const quiet = vals.muted || !vals.master;
      if (curTrack && (quiet || !vals.music)) { curTrack.t = Math.max(curTrack.t, now); }   // silent: schedule nothing, keep the clock
      else if (curTrack) { if (curTrack.t < now) { const skip = Math.ceil((now - curTrack.t) / curTrack.spb); curTrack.t += skip * curTrack.spb; curTrack.beat += skip; } trackSched(curTrack, now + 0.35); }
      for (let i = oldTracks.length - 1; i >= 0; i--) { const T = oldTracks[i]; if (now >= T.stopAt) { T.stopped = true; try { T.out.disconnect(); T.wet.disconnect(); } catch (e) { /* */ } oldTracks.splice(i, 1); } else trackSched(T, Math.min(T.stopAt, now + 0.35)); }
      if (curBed && !quiet && vals.ambient) bedTick(curBed);
      for (let i = oldBeds.length - 1; i >= 0; i--) { const A = oldBeds[i]; if (now >= A.stopAt) { try { A.src.stop(); A.out.disconnect(); } catch (e) { /* */ } oldBeds.splice(i, 1); } }
      heroTick();
    } catch (e) { if (!warn.has('tick')) { warn.add('tick'); console.warn('[audio] tick', e); } }
  }
  function heroTick() {
    const h = listener(); if (!h || typeof started === 'undefined' || !started) return;
    if (h.jumpAt !== lastJump) { if (lastJump !== null && h.jumpAt) play('jump', { x: h.x, y: h.y }); lastJump = h.jumpAt; }
    if (h.jumpLandAt !== lastLand) { if (lastLand !== null && h.jumpLandAt) play('land', { x: h.x, y: h.y }); lastLand = h.jumpLandAt; }
    if (hasStepHook) return;
    if (stepX === null || h.dead || h.jump || (typeof map !== 'undefined' && stepMap !== map)) { stepX = h.x; stepY = h.y; stepAcc = 0; stepMap = typeof map !== 'undefined' ? map : null; return; }
    const d = Math.hypot(h.x - stepX, h.y - stepY); stepX = h.x; stepY = h.y;
    if (d > 2) { stepAcc = 0; return; }   // a warp or a dash, not a walk
    stepAcc += d; const stride = h.mounted ? 1.25 : 0.85;
    if (stepAcc >= stride) { stepAcc -= stride; footstep(standInSurface(h), h, h.mounted); }
  }
  let stepMap = null, hasStepHook = false;
  function standInSurface(h) {
    const m = typeof map !== 'undefined' ? map : null; if (!m) return 'grass';
    try { if (m.t && typeof T !== 'undefined' && T.WATER !== undefined && m.t[Math.floor(h.y) * m.w + Math.floor(h.x)] === T.WATER) return 'water'; } catch (e) { /* */ }
    return CFG.floors[m.d && m.d.look && m.d.look.floor] || 'grass';
  }
  function footstep(surface, who, mounted) {
    const id = 'step_' + (CFG.sfx['step_' + surface] ? surface : 'grass'), me = listener();
    play(id, { x: who.x, y: who.y, vol: (who === me ? 1 : 0.5) * (mounted ? 1.25 : 1), pitch: mounted ? 0.8 : 1 });
  }

  /* ---------------- unlock (first trusted gesture), visibility ---------------- */
  function activeGesture(e) {
    if (e && e.isTrusted === false) return false;
    if (!e && typeof navigator !== 'undefined' && navigator.userActivation) return navigator.userActivation.isActive;
    return true;
  }
  function unlock(e) {
    if (e !== true && !activeGesture(e)) return false;
    if (ac) { if (ac.state === 'suspended' && !hidden) ac.resume().catch(() => {}); return true; }
    const AC = W.AudioContext || W.webkitAudioContext; if (!AC) return false;
    try { ac = new AC({ latencyHint: 'interactive' }); } catch (er) { try { ac = new AC(); } catch (er2) { ac = null; return false; } }
    G = graph(ac); makeVoices(); applyGains(); unlocked = true;
    if (ac.state === 'suspended' && ac.resume) ac.resume().catch(() => {});
    installHooks(true);
    // pre-render every SFX in idle slices, the combat set first (a first play renders on demand, ~1-5 ms)
    const first = ['hit', 'crit', 'swing_sword', 'hero_hurt', 'mob_hurt', 'mob_death', 'ui_click', 'ui_open', 'ui_close', 'step_grass', 'step_stone', 'block', 'parry', 'dodge', 'pickup', 'coin', 'i_frame', 'i_taiko'];
    preQ = []; for (const id of first.concat(Object.keys(CFG.sfx).filter(k => first.indexOf(k) < 0))) { const r = CFG.sfx[id]; for (let v = 0; v < (r.var || 1); v++) preQ.push(() => getBuf(id, v)); }
    idle(preRender);
    tickT = setInterval(tick, 50); tick();
    return true;
  }
  if (typeof document !== 'undefined') {
    const gesture = e => { if (unlock(e) && ac && ac.state === 'running') for (const k of ['pointerdown', 'keydown', 'touchend']) document.removeEventListener(k, gesture, true); };
    for (const k of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(k, gesture, true);
    document.addEventListener('visibilitychange', () => {
      hidden = document.visibilityState === 'hidden';
      if (!ac) return;
      if (hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {});
    });
  }

  /* ---------------- game hooks ---------------- */
  const CTX = [];   // the stack of wrapped game functions running now: { k, x, y, pitch, door }
  function route(name) {
    let id, pos = null;
    for (let i = CTX.length - 1; i >= 0; i--) { const c = CTX[i]; if (!pos && c.x !== undefined) pos = c; const m = CFG.ctx[c.k]; if (id === undefined && m && Object.prototype.hasOwnProperty.call(m, name)) id = m[name]; }
    if (id === undefined) id = CFG.alias[name];
    if (name === 'warp' && CTX.length && CTX[CTX.length - 1].door) id = 'door';
    if (!id) return;
    if (id === '@swing') { const w = typeof S !== 'undefined' && S ? S.wtype || 'fist' : 'fist'; id = 'swing_' + ((CFG.swingFamily || {})[w] || w); if (!CFG.sfx[id]) id = 'swing_sword'; }
    const o = {};
    if (pos) { o.x = pos.x; o.y = pos.y; if (pos.pitch && id.startsWith('mob_')) o.pitch = pos.pitch; }
    else { const me = listener(); if (typeof P !== 'undefined' && P && me && P !== me) { o.x = P.x; o.y = P.y; } }   // a companion's own action
    play(id, o);
  }
  function wrap(name, make) {
    const f = W[name]; if (typeof f !== 'function' || f.__aud) return false;
    const w = make(f); w.__aud = true; w.__orig = f;
    try { W[name] = w; } catch (e) { return false; }
    return W[name] === w;
  }
  const inCtx = (c, f, self, args) => { CTX.push(c); try { return f.apply(self, args); } finally { CTX.pop(); } };
  const sizePitch = m => { const s = (m && m.d && (m.d.size || (m.d.look && m.d.look.scale))) || 1; return clamp(1.25 - 0.32 * (s - 1), 0.55, 1.4) * (m && m.d && m.d.boss ? 0.7 : 1); };
  let lastCast = -9;
  const HOOKS = {
    finishHit: f => function (m, dmg) { const r = inCtx({ k: 'hit', x: m && m.x, y: m && m.y }, f, this, arguments); if (m && !m.dead && dmg > 0 && Math.random() < 0.35) play('mob_hurt', { x: m.x, y: m.y, pitch: sizePitch(m), vol: 0.9 }); return r; },
    physHit: f => function (m) { return inCtx({ k: 'hit', x: m && m.x, y: m && m.y }, f, this, arguments); },
    magicHit: f => function (m, mul, el) { const r = inCtx({ k: 'hit', x: m && m.x, y: m && m.y }, f, this, arguments); if (!fxHook && m && CFG.elemImpact[el]) play(CFG.elemImpact[el], { x: m.x, y: m.y, vol: 0.8 }); return r; },
    mobStrike: f => function () { const me = listener(); return inCtx({ k: 'strike', x: me && me.x, y: me && me.y }, f, this, arguments); },
    killMob: f => function (m) { return inCtx({ k: 'kill', x: m && m.x, y: m && m.y, pitch: sizePitch(m) }, f, this, arguments); },
    gainExp: f => function () {
      const h = typeof P !== 'undefined' ? P : null, l0 = h && h.lvl, j0 = h && h.jlvl;
      const r = inCtx({ k: 'exp' }, f, this, arguments);
      if (h) { const o = h !== listener() ? { x: h.x, y: h.y } : {}; if (h.lvl > l0) play('levelup', o); else if (h.jlvl > j0) play('joblevel', o); }
      return r;
    },
    jobChange: f => function () { return inCtx({ k: 'job' }, f, this, arguments); },
    execSkill: f => function (pd) {
      const h = typeof P !== 'undefined' ? P : null, id = pd && pd.id, c0 = h && h.cd ? h.cd[id] : undefined;
      const r = inCtx({ k: 'skill' }, f, this, arguments);
      if (h && h.cd && id && h.cd[id] !== c0) {
        const sk = typeof SKILLS !== 'undefined' ? SKILLS[id] : null, el = (sk && sk.el) || 'neutral';
        lastCast = ac ? ac.currentTime : 0;
        const o = h !== listener() ? { x: h.x, y: h.y } : {};
        play('cast_' + (CFG.sfx['cast_' + el] ? el : 'neutral'), o);
      }
      return r;
    },
    useObj: f => function () { return inCtx({ k: 'obj' }, f, this, arguments); },
    chestOpen: f => function () { return inCtx({ k: 'chest' }, f, this, arguments); },
    questComplete: f => function () { return inCtx({ k: 'quest' }, f, this, arguments); },
    questAccept: f => function () { return inCtx({ k: 'qnew' }, f, this, arguments); },
    postMove: f => function () {
      let door = false;
      try {
        if (typeof map !== 'undefined' && map && P) { const tx = Math.floor(P.x), ty = Math.floor(P.y), D = typeof MAPDEFS !== 'undefined' ? MAPDEFS : {}; for (const wp of map.warps || []) if (wp.x === tx && wp.y === ty) { door = !!wp.door && !!((D[wp.to] && D[wp.to].interior) || (map.d && map.d.interior)); break; } }
      } catch (e) { /* */ }
      return inCtx({ k: 'move', door }, f, this, arguments);
    },
    actDodge: f => function () { return inCtx({ k: 'dodge' }, f, this, arguments); },
    actBlock: f => function (on) { const was = typeof P !== 'undefined' && P && P.blocking; const r = f.apply(this, arguments); if (on && P && P.blocking && !was) play('guard'); return r; },
  };
  const installed = [];
  let fxHook = false, sfxRouted = false;
  function installHooks(live) {
    for (const name in HOOKS) if (installed.indexOf(name) < 0 && wrap(name, HOOKS[name])) installed.push(name);
    if (!sfxRouted && typeof Sfx !== 'undefined' && Sfx) {
      sfxRouted = true;
      for (const name of Object.keys(Sfx)) {
        if (typeof Sfx[name] !== 'function' || name === 'unlock' || name === 'click') continue;   // click: ui.js routes it to AUDIO 'ui_click' itself
        if (name === 'tone' || name === 'noise') { Sfx[name] = () => {}; continue; }
        Sfx[name] = function () { route(name); };
      }
      Sfx.unlock = () => unlock();
      try { Object.defineProperty(Sfx, 'on', { configurable: true, enumerable: true, get: () => !vals.muted, set: v => setSetting('muted', !v) }); } catch (e) { /* */ }
    }
    if (!live) return;   // GFX hooks only once sound can play: with no listener the renderer evaluates nothing
    if (!fxHook && typeof GFX !== 'undefined' && GFX && typeof GFX.onFx === 'function') {
      fxHook = true;
      GFX.onFx(ev => {
        if (!ev) return;
        if (ev.src === 'flip') {
          const id = CFG.flips[ev.kind]; if (!id) return;
          if ((ev.kind === 'shadow_smoke' || ev.kind === 'poison_cloud') && !ev.who && ac && ac.currentTime - lastCast > 2.5) return;   // zone smoke re-spawns on its own
          play(id, { x: ev.x, y: ev.y, vol: 0.85 });
        } else if (ev.src === 'cue' && ev.kind === 'impact' && ev.who && ev.who.kind === 'mob') play('mob_swing', { x: ev.x, y: ev.y, pitch: sizePitch(ev.who) });
      });
    }
    if (!hasStepHook && typeof GFX !== 'undefined' && GFX && typeof GFX.onFootstep === 'function') {
      hasStepHook = true;
      GFX.onFootstep(ev => { if (ev && ev.who && !ev.who.jump) footstep(ev.surface || 'grass', ev.who, ev.mounted); });
    }
  }
  installHooks();   // wraps and routes at load (cheap: play() returns at once until the first gesture)

  /* ---------------- tools for tests and the waveform checks ---------------- */
  function renderSfx(id, variant) { const rec = CFG.sfx[id]; return rec ? synth(rec, rec.sr || SR, hashS(id + '#' + (variant || 0))) : null; }
  function renderMusic(track, secs, combat) {   // -> Promise<AudioBuffer> (44.1 kHz stereo), through the same graph
    const OAC = W.OfflineAudioContext || W.webkitOfflineAudioContext; if (!OAC || !CFG.music[track]) return Promise.resolve(null);
    const oc = new OAC(2, Math.ceil(secs * 44100), 44100), g = graph(oc);
    g.music.gain.value = vals.music; g.master.gain.value = vals.master;
    const T = Track(oc, track, CFG.music[track], g.music, g.mSend); T.out.gain.value = 1; T.comb.gain.value = combat ? 1 : 0; T.t = 0.05;
    trackSched(T, secs);
    return oc.startRendering();
  }
  function ids() { return { sfx: Object.keys(CFG.sfx).filter(k => !/^(a|i)_/.test(k)), music: Object.keys(CFG.music), ambient: Object.keys(CFG.ambient) }; }

  return {
    play, settings, setSetting, unlock: () => unlock(true), ids,
    music(t) { dirState.manualTrack = t === 'auto' ? undefined : t; if (G) director(); },
    ambient(a) { dirState.manualBed = a === 'auto' ? undefined : a; if (G) director(); },
    get ready() { return unlocked && !!ac && ac.state === 'running'; },
    get track() { return dirState.track; }, get bed() { return dirState.bed; }, get combat() { return dirState.combat; },
    get ctx() { return ac; },
    debug: { log: LOG, counts: COUNTS, installed, hooks: () => ({ fx: fxHook, step: hasStepHook, sfx: sfxRouted }), voices: () => voices.filter(v => ac && v.end > ac.currentTime).length, tick, director, region },
    renderSfx, renderMusic, bedData: id => CFG.ambient[id] ? bedData(CFG.ambient[id], BED_SR, BED_LEN, hashS(id)) : null, SR, BED_SR,
  };
})();
