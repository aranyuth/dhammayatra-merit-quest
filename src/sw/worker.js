/**
 * Service worker ของทั้งแอป: เปิดเร็วขึ้นและเปิดได้แม้เน็ตหลุด วิธีใช้และวิธีปิดอยู่ใน docs/v3/SERVICE_WORKER.md
 * - ไฟล์ JS/CSS ที่ชื่อมี hash ของรุ่นนี้: จาก cache ก่อน
 * - หน้าเว็บ: จากเครือข่ายก่อนเสมอ ต่อไม่ได้จึงใช้หน้าที่เก็บไว้พร้อมรุ่นนี้ (เข้าคู่กับไฟล์ที่เก็บ)
 * - ที่เหลือทั้งหมด (รวม /api รูป และเว็บอื่น) ไม่แตะ จึงไม่มีข้อมูลของใครใน cache
 * ค่า __...__ ใส่ตอน build (vite.config.ts)
 */
const CACHE = 'dhammayatra-app-__VERSION__';
const FILES = new Set(__FILES__);
/** ไฟล์ที่หน้าแรกต้องใช้ */
const FIRST = __FIRST__;
/** ไฟล์ของหน้าผู้จัดงาน เก็บเฉพาะเครื่องที่เคยเปิดหน้านั้น (จำด้วย ADMIN_MARK) */
const ADMIN = __ADMIN__;
const ADMIN_MARK = '/_admin';
const PAGE_WAIT_MS = 8000;

/** ไฟล์ที่หายไปแล้ว Cloudflare ตอบเป็นหน้าเว็บ (200) ต้องไม่เก็บแทนไฟล์จริง */
const isFile = (res) => res.ok && !(res.headers.get('content-type') || '').includes('text/html');

async function keep(cache, path) {
  const res = await fetch(path);
  if (!isFile(res)) throw new Error('file missing');
  await cache.put(path, res);
}

/** พลาดบางไฟล์ไม่เป็นไร ไฟล์นั้นยังเก็บเมื่อถูกเรียกใช้ หรือครั้งหน้าที่เปิดหน้าผู้จัดงาน */
async function keepAdmin() {
  const cache = await caches.open(CACHE);
  await cache.put(ADMIN_MARK, new Response(''));
  await Promise.all(ADMIN.map(async (path) => (await cache.match(path)) || keep(cache, path).catch(() => undefined)));
}

async function wasAdmin() {
  for (const name of await caches.keys()) {
    if (name.startsWith('dhammayatra-app-') && (await (await caches.open(name)).match(ADMIN_MARK))) return true;
  }
  return false;
}

async function keepFirst() {
  const cache = await caches.open(CACHE);
  const page = await fetch('/', { cache: 'no-store' });
  const html = await page.clone().text();
  // มีการ deploy แทรกพอดี: หน้าไม่เข้าคู่กับไฟล์รุ่นนี้ ไม่ติดตั้ง
  if (!page.ok || !html.includes(FIRST[0])) throw new Error('page of another build');
  await Promise.all(FIRST.map((path) => keep(cache, path)));
  await cache.put('/', page);
  if (await wasAdmin()) await keepAdmin().catch(() => undefined);
}

self.addEventListener('install', (event) => event.waitUntil(keepFirst()));
self.addEventListener('message', (event) => {
  if (event.data === 'keep-admin') event.waitUntil(keepAdmin().catch(() => undefined));
});

// ไม่เรียก skipWaiting: หน้ารุ่นเก่าที่ยังเปิดอยู่ใช้ไฟล์ของตัวเองได้จนปิด รุ่นใหม่มาถึงจากหน้าเว็บที่อ่านจากเครือข่าย
self.addEventListener('activate', (event) =>
  event.waitUntil(caches.keys().then((names) => Promise.all(names.filter((n) => n.startsWith('dhammayatra-app-') && n !== CACHE).map((n) => caches.delete(n))))),
);

async function file(request, path) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(path);
  if (kept) return kept;
  const res = await fetch(request);
  if (isFile(res)) await cache.put(path, res.clone()).catch(() => undefined);
  return res;
}

async function page(request) {
  const kept = async () => (await caches.open(CACHE)).match('/');
  let timer;
  const slow = new Promise((done) => {
    timer = setTimeout(() => kept().then((res) => res && done(res)), PAGE_WAIT_MS);
  });
  try {
    return await Promise.race([fetch(request), slow]);
  } catch (err) {
    const res = await kept();
    if (res) return res;
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    if (!/\.\w+$/.test(url.pathname)) event.respondWith(page(request));
  } else if (FILES.has(url.pathname)) {
    event.respondWith(file(request, url.pathname));
  }
});
