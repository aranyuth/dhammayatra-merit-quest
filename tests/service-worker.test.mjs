/** service worker: อะไรเก็บได้ อะไรห้ามแตะ (การทดสอบสองรุ่นในเบราว์เซอร์จริงอยู่ใน docs/v3/SERVICE_WORKER.md) */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

function load(name, { pages = {}, kept = {} } = {}) {
  const source = fs
    .readFileSync(new URL(`../src/sw/${name}.js`, import.meta.url), 'utf-8')
    .replace('__VERSION__', 'v2').replace('__FILES__', '["/assets/a-12345678.js","/assets/b-12345678.js"]').replace('__FIRST__', '["/assets/a-12345678.js"]').replace('__ADMIN__', '["/assets/b-12345678.js"]');
  const on = {};
  const stores = new Map(Object.entries(kept).map(([n, v]) => [n, new Map(Object.entries(v))]));
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
    open: async (n) => {
      if (!stores.has(n)) stores.set(n, new Map());
      const map = stores.get(n);
      return { match: async (k) => map.get(k)?.clone(), put: async (k, v) => void map.set(k, v) };
    },
  };
  const asked = [];
  const calls = [];
  const fetch = async (r) => {
    const path = typeof r === 'string' ? r : new URL(r.url).pathname;
    asked.push(path);
    if (!(path in pages)) throw new TypeError('offline');
    return new Response(pages[path], { headers: { 'content-type': pages[path].startsWith('<') ? 'text/html' : 'text/javascript' } });
  };
  const self = { addEventListener: (k, f) => (on[k] = f), location: { origin: 'https://x.test' }, skipWaiting: () => calls.push('skip'), registration: { unregister: () => calls.push('unregister') } };
  vm.runInNewContext(source, { self, caches, fetch, URL, Response, setTimeout, clearTimeout, Promise, Set, Error });
  const run = async (kind, data) => {
    let done;
    on[kind]({ data, waitUntil: (p) => (done = p) });
    await done;
  };
  const get = async (url, mode = 'cors', method = 'GET') => {
    let answer;
    on.fetch({ request: { url: new URL(url, 'https://x.test').href, mode, method }, respondWith: (p) => (answer = p) });
    return answer ? (await answer).text() : 'untouched';
  };
  return { run, get, asked, calls, stores };
}
const PAGE = '<html>/assets/a-12345678.js';

test('Worker: files of this build from the cache, pages from the network, the rest untouched', async () => {
  const w = load('worker', { pages: { '/': PAGE, '/assets/a-12345678.js': 'a', '/assets/b-12345678.js': '<html>gone' }, kept: { 'dhammayatra-app-v1': {}, other: {} } });
  await w.run('install');
  await w.run('activate');
  assert.deepEqual([...w.stores.keys()], ['other', 'dhammayatra-app-v2']);
  w.asked.length = 0;
  assert.equal(await w.get('/assets/a-12345678.js'), 'a');
  assert.deepEqual(w.asked, []);
  await w.get('/assets/b-12345678.js'); // ไฟล์หาย เซิร์ฟเวอร์ตอบหน้าเว็บ: ไม่เก็บ
  assert.equal(await w.get('/', 'navigate'), PAGE);
  for (const url of ['/api/state?volunteerId=x', '/api/admin/me', '/assets/bear.webp', 'https://fonts.gstatic.com/a.woff2']) assert.equal(await w.get(url), 'untouched');
  assert.equal(await w.get('/api/admin/export', 'navigate'), 'untouched');
  assert.equal(await w.get('/', 'navigate', 'POST'), 'untouched');
  assert.deepEqual([...w.stores.get('dhammayatra-app-v2').keys()].sort(), ['/', '/assets/a-12345678.js']);
  assert.ok(!w.calls.includes('skip'));
});

test('Worker: offline page comes from the cache, and a half deployed site is not installed', async () => {
  const offline = load('worker', { kept: { 'dhammayatra-app-v2': { '/': new Response(PAGE) } } });
  assert.equal(await offline.get('/?tab=map', 'navigate'), PAGE);
  await assert.rejects(load('worker', { pages: { '/': '<html>/assets/other.js', '/assets/a-12345678.js': 'a' } }).run('install'));
  await assert.rejects(load('worker', { pages: { '/': PAGE, '/assets/a-12345678.js': '<html>' } }).run('install'));
});

test('Worker: the organiser page is kept only where it was opened, and again with the next version', async () => {
  const pages = { '/': PAGE, '/assets/a-12345678.js': 'a', '/assets/b-12345678.js': 'b' };
  const player = load('worker', { pages, kept: { 'dhammayatra-app-v1': { '/': new Response(PAGE) } } });
  await player.run('install');
  assert.ok(!player.asked.includes('/assets/b-12345678.js'));
  await player.run('message', 'something else');
  assert.ok(!player.asked.includes('/assets/b-12345678.js'));
  await player.run('message', 'keep-admin');
  await player.run('message', 'keep-admin');
  assert.equal(player.asked.filter((x) => x === '/assets/b-12345678.js').length, 1);
  assert.equal(await player.get('/assets/b-12345678.js'), 'b');

  const next = load('worker', { pages, kept: { 'dhammayatra-app-v1': { '/_admin': new Response('') } } });
  await next.run('install');
  await next.run('activate');
  assert.deepEqual([...next.stores.get('dhammayatra-app-v2').keys()].sort(), ['/', '/_admin', '/assets/a-12345678.js', '/assets/b-12345678.js']);
  // ไฟล์ของหน้านั้นหาย: แอปยังติดตั้งได้
  const broken = load('worker', { pages: { ...pages, '/assets/b-12345678.js': '<html>' }, kept: { 'dhammayatra-app-v1': { '/_admin': new Response('') } } });
  await broken.run('install');
  assert.ok(!broken.stores.get('dhammayatra-app-v2').has('/assets/b-12345678.js'));
});

test('Switch-off worker: takes over at once, removes the app caches only, and itself', async () => {
  const w = load('off', { kept: { 'dhammayatra-app-v1': {}, 'dhammayatra-app-v2': {}, other: {} } });
  await w.run('install');
  await w.run('activate');
  assert.deepEqual([w.calls, [...w.stores.keys()]], [['skip', 'unregister'], ['other']]);
});
