// Locked scorer for the Ashes of Midgard ratchet loop. See SPEC.md. Do not edit after bootstrap (check.sh verifies CHECKSUMS).
// Usage: node score.mjs --repo <game-dir> [--runs N]  -> one JSON object on stdout (median of N runs for numeric fields).
// Chrome: CHROME_PATH, then CHROME_BIN, then /usr/bin/google-chrome and other common paths, else Playwright Chromium.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
function defaultRepo() {
  const beside = path.join(HERE, '..', 'repo');
  return fs.existsSync(path.join(beside, 'index.html')) ? beside : '';
}
const REPO = path.resolve(arg('--repo', defaultRepo()));
const RUNS = +arg('--runs', 1);
function resolveChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROME_BIN,
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/opt/google/chrome/chrome',
  ].filter(Boolean);
  for (const c of candidates) { try { if (fs.existsSync(c)) return c; } catch (e) { /* skip */ } }
  return null; // let Playwright use its own Chromium, if installed
}
const CHROME = resolveChrome();
const SEED = 1337;
const DEBUG = !!process.env.SCORE_DEBUG;
const STEP_CAP = 4000, TOTAL_TIMEOUT_MS = 240000;
const TOUR = ['emberhold_tavern', 'emberhold', 'emberhold_smithy', 'emberhold', 'ashen_fields', 'withered_wood', 'ashen_fields', 'emberhold'];

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg' };
function serve(root) {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
    const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream');
    fs.createReadStream(f).pipe(r);
  });
  return new Promise(res => srv.listen(0, '127.0.0.1', () => res(srv)));
}

async function once(browser, port) {
  const out = { load_ok: false, quest_progress: 0, maps_reached: 0, exits_taken: 0, console_errors: 0, steps_to_first_exit: null, stuck_legs: 0, notes: [] };
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 } });
  const pg = await ctx.newPage();
  await pg.addInitScript(seed => { let a = seed >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }, SEED);
  const errs = [];
  pg.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 160)); });
  pg.on('pageerror', e => errs.push('PAGEERR ' + e.message.slice(0, 160)));
  const t0 = Date.now();
  try {
    await pg.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load', timeout: 60000 });
    await pg.waitForSelector('#bNew', { state: 'visible', timeout: 60000 });
    await pg.click('#bNew');
    await pg.waitForTimeout(400);
    await pg.click('#story').catch(() => {});
    await pg.waitForFunction(() => typeof started !== 'undefined' && started && map && P, null, { timeout: 30000 });
    out.load_ok = true;
  } catch (e) { out.notes.push('load: ' + e.message.split('\n')[0]); }

  if (out.load_ok) {
    await pg.waitForTimeout(1500);
    const visited = new Set(); let moves = 0, firstExit = null;
    visited.add(await pg.evaluate(() => map.id));
    // Breadth-first route over unlocked warps, from map data only (no teleporting).
    const route = (from, to) => pg.evaluate(([from, to]) => {
      const prev = { [from]: null }, q = [from];
      while (q.length) {
        const m = q.shift(); if (m === to) break;
        for (const w of genMap(m).warps) { if (warpLocked(w) || prev[w.to] !== undefined) continue; prev[w.to] = { m, x: w.x, y: w.y }; q.push(w.to); }
      }
      if (prev[to] === undefined) return null;
      const hops = []; let c = to; while (prev[c]) { hops.unshift({ from: prev[c].m, to: c, x: prev[c].x, y: prev[c].y }); c = prev[c].m; }
      return hops;
    }, [from, to]);
    // Deterministic stepping: call the game's own update(dt) in a loop (rendering is skipped), re-issuing moveTo whenever the hero idles.
    let ticks = 0;
    const walkHop = async hop => {
      const r = await pg.evaluate(([h, cap]) => {
        let n = 0, mv = 0;
        while (n < cap) {
          if (map.id === h.to) return { ok: true, n, mv };
          if (map.id !== h.from) return { ok: false, n, mv };
          if (!P.path && !TRAVEL.lock && !P.dead) { mv++; moveTo(h.x + 0.5, h.y + 0.5); }
          update(1 / 30); n++;
        }
        return { ok: map.id === h.to, n, mv };
      }, [hop, STEP_CAP]);
      if (firstExit === null && r.ok) firstExit = ticks + r.n;
      ticks += r.n; moves += r.mv;
      if (DEBUG) console.error('hop', JSON.stringify(hop), JSON.stringify(r));
      return r.ok;
    };
    for (const dest of TOUR) {
      if (Date.now() - t0 > TOTAL_TIMEOUT_MS) { out.notes.push('total timeout'); break; }
      const cur = await pg.evaluate(() => map.id);
      if (cur === dest) continue;
      const hops = await route(cur, dest);
      if (!hops) { out.stuck_legs++; out.notes.push(`no route ${cur}->${dest}`); continue; }
      let ok = true;
      for (const h of hops) {
        const done = await walkHop(h);
        if (!done) { ok = false; out.stuck_legs++; out.notes.push(`stuck ${h.from}->${h.to}`); break; }
        out.exits_taken++; visited.add(h.to);
        await pg.waitForTimeout(600);
      }
      if (!ok) break;
    }
    // Quest phase 1: go to the Ember Maiden Sigrun in Emberhold and speak with her, clicking through the dialog's primary buttons.
    try {
      const cur = await pg.evaluate(() => map.id);
      if (cur !== 'emberhold') { const hops = await route(cur, 'emberhold'); for (const h of hops || []) if (!(await walkHop(h))) break; }
      const reached = await pg.evaluate(cap => {
        const n = map.npcs.find(x => x.id === 'sigrun'); if (!n) return 'no-npc';
        P.goal = { kind: 'npc', ref: n }; P.path = null;
        for (let i = 0; i < cap; i++) { update(1 / 30); if (!P.goal) return 'arrived'; }
        return 'timeout';
      }, 1500);
      if (reached !== 'arrived') out.notes.push('sigrun: ' + reached);
      for (let i = 0; i < 30; i++) {
        await pg.waitForTimeout(60);
        const clicked = await pg.evaluate(() => {
          if ($('dialog').hidden) return false;
          const b = document.querySelector('#dopts .btn.prim') || document.querySelector('#dopts [data-dlg]:not(.dup):not(.bye)') || document.querySelector('#dopts .btn');
          if (!b) return false; b.click(); return true;
        });
        if (!clicked && i > 3) break;
      }
      await pg.evaluate(() => { for (let i = 0; i < 30; i++) update(1 / 30); questRefresh(); });
    } catch (e) { out.notes.push('quest-phase: ' + e.message.split('\n')[0]); }
    out.maps_reached = visited.size; out.steps_to_first_exit = firstExit;
    // Quest progress: completed quests + objective fraction of active ones, capped at 10.
    out.quest_progress = await pg.evaluate(() => {
      let n = Object.keys(P.quests.done).length;
      for (const id of Object.keys(P.quests.active)) { const a = P.quests.active[id]; if (a.d && a.d.length) n += a.d.filter(Boolean).length / a.d.length; }
      return Math.min(10, Math.round(n * 100) / 100);
    });
  }
  out.console_errors = errs.length; if (errs.length) out.notes.push(...errs.slice(0, 3));
  out.wall_s = Math.round((Date.now() - t0) / 100) / 10;
  await ctx.close();
  return out;
}

// Composite (0-100): quest 40 + maps 25 (cap 5) + exits 20 + speed 10 + clean 5; load_ok=false -> 0.
function composite(r) {
  if (!r.load_ok) return 0;
  const quest = 40 * Math.min(r.quest_progress, 10) / 10;
  const maps = 25 * Math.min(r.maps_reached, 5) / 5;
  const exits = 20 * Math.min(r.exits_taken, 8) / 8;
  const speed = r.steps_to_first_exit == null ? 0 : 10 * Math.max(0, Math.min(1, (3000 - r.steps_to_first_exit) / 2700));
  const clean = 5 * Math.max(0, 1 - r.console_errors / 5);
  return Math.round((quest + maps + exits + speed + clean) * 100) / 100;
}

const srv = await serve(REPO); const port = srv.address().port;
if (!REPO || !fs.existsSync(path.join(REPO, 'index.html'))) {
  console.error('score.mjs: game repo not found' + (REPO ? ' at ' + REPO : '') + '. Pass --repo <dir>.');
  process.exit(2);
}
const launchOpts = { headless: true, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
if (CHROME) launchOpts.executablePath = CHROME;
const browser = await chromium.launch(launchOpts);

const results = [];
try { for (let i = 0; i < RUNS; i++) results.push(await once(browser, port)); } finally { await browser.close(); srv.close(); }
const med = k => { const v = results.map(r => r[k]).filter(x => x !== null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const final = { load_ok: results.every(r => r.load_ok), quest_progress: med('quest_progress'), maps_reached: med('maps_reached'), exits_taken: med('exits_taken'), console_errors: med('console_errors'), steps_to_first_exit: med('steps_to_first_exit'), stuck_legs: med('stuck_legs'), runs: results.length, notes: results.flatMap(r => r.notes).slice(0, 6), wall_s: med('wall_s') };
final.score = composite(final);
console.log(JSON.stringify(final));
