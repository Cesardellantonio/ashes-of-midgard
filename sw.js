/* Ashes of Midgard service worker: offline play and fast reloads for the published site (site/, GitHub Pages).
   build-site.sh copies this file into site/ and stamps BUILD; it also writes site/js/version.js (AOM_VERSION and the
   precache list, read here at install through importScripts) and site/asset-manifest.json (a content digest per asset).

   Caches:
   - aom-code-<hash>-<build>: index.html, js/* (index.html loads them as js/<file>.js?v=<build>), version.js, the
     manifests. One per published build; older ones are deleted on activate.
   - aom-assets: sprites, models, ui, vfx, audio and icons, keyed by path + content digest, so an unchanged file
     survives a publish and a changed one is fetched again. Entries that no longer match the manifest are pruned.
   Strategies:
   - navigations, index.html, js/version.js and JSON (sprite / model indexes, manifests): network first (revalidated,
     never the HTTP cache's stale copy), falling back to the cache offline;
   - js/*: cache first within this build's cache. A publish changes every ?v=, so a new index.html never gets an old
     script, even while the previous worker is still in control;
   - assets/**: cache first by digest; files missing from the manifest go to the network.
   Without a version (the source tree on localhost) the worker caches nothing and lets every request through. */
'use strict';
const BUILD = 'f1d6287-43f4500016';   // stamped by build-site.sh
let V = null;
try { importScripts('js/version.js'); V = self.AOM_VERSION || null; } catch (e) { V = null; }
const TAG = V && V.hash ? V.hash + '-' + (V.build || BUILD) : BUILD;
const DEV = TAG === 'dev';
const CODE = 'aom-code-' + TAG, ASSETS = 'aom-assets';
const BASE = new URL('./', self.location.href).pathname;   // the site root (the worker's scope)
const ASSET_RE = /^assets\/(sprites|sprites-proto|models|ui|vfx|audio|icons)\//;
const CORE = ['index.html', 'manifest.webmanifest', 'asset-manifest.json', 'js/version.js'];

const rel = url => decodeURIComponent(url.pathname.slice(BASE.length));
const abs = p => new URL(p, self.location.href).href;
const cacheable = r => r && r.status === 200 && (r.type === 'basic' || r.type === 'default');

let manifestP = null;   // {path: digest}; reloaded from the code cache after the worker is restarted
function manifest() {
  if (!manifestP) manifestP = caches.open(CODE).then(c => c.match(abs('asset-manifest.json'))).then(r => (r ? r.json() : {})).then(j => j.files || j).catch(() => ({}));
  return manifestP;
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    if (!DEV) {
      const c = await caches.open(CODE);
      const list = [...new Set(CORE.concat(self.AOM_PRECACHE || []))];
      await Promise.all(list.map(async p => {
        const r = await fetch(new Request(abs(p), { cache: 'reload' }));
        if (!r.ok) throw new Error('precache ' + p + ': ' + r.status);
        await c.put(abs(p), r);
      }));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if ((k.startsWith('aom-code-') && k !== CODE) || (DEV && k.startsWith('aom-'))) await caches.delete(k);
    if (!DEV) {   // prune assets whose digest is no longer the published one
      manifestP = null; const m = await manifest(), c = await caches.open(ASSETS);
      for (const req of await c.keys()) { const u = new URL(req.url); if (m[rel(u)] !== u.searchParams.get('h')) await c.delete(req); }
    }
    await self.clients.claim();
  })());
});

async function networkFirst(req, key) {
  const c = await caches.open(CODE);
  try {
    const r = await fetch(req.mode === 'navigate' ? new Request(key, { cache: 'no-cache', credentials: 'same-origin' }) : new Request(req, { cache: 'no-cache' }));
    if (cacheable(r)) await c.put(key, r.clone());
    return r;
  } catch (err) {
    const hit = await c.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function codeFirst(req) {
  const c = await caches.open(CODE), hit = await c.match(req.url);
  if (hit) return hit;
  const r = await fetch(new URL(req.url).search ? req : new Request(req, { cache: 'no-cache' }));
  if (cacheable(r)) await c.put(req.url, r.clone());
  return r;
}

async function assetFirst(req, p) {
  const h = (await manifest())[p];
  if (!h) return networkFirst(req, req.url);
  const key = abs(p) + '?h=' + h, c = await caches.open(ASSETS), hit = await c.match(key);
  if (hit) return hit;
  const r = await fetch(new Request(req, { cache: 'no-cache' }));
  if (cacheable(r)) await c.put(key, r.clone());
  return r;
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (DEV || req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const p = rel(url);
  if (req.mode === 'navigate' || p === '' || p === 'index.html') return e.respondWith(networkFirst(req, abs('index.html')));
  // JSON: the indexes (assets/**/index*.json) and everything outside assets/ go network first; a per-sheet
  // assets/sprites/<id>.json is cached by digest like its PNG
  const json = /\.(json|webmanifest)$/.test(p), index = /(^|\/)index[^/]*\.json$/.test(p);
  if (p === 'js/version.js' || (json && (index || !ASSET_RE.test(p)))) return e.respondWith(networkFirst(req, req.url));
  if (p.startsWith('js/')) return e.respondWith(codeFirst(req));
  if (ASSET_RE.test(p)) return e.respondWith(assetFirst(req, p));
  e.respondWith(networkFirst(req, req.url));
});
